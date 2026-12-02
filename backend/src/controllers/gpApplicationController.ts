import { Request, Response } from 'express';
import { supabase } from '../config/supabase.js';
import { sendEmail } from '../services/emailService.js';
import { getMagicLinkEmailTemplate } from '../views/emails/magicLinkEmail.js';
import { UAParser } from 'ua-parser-js';
import {
  generateMagicToken,
  hashMagicToken,
  isValidMagicTokenFormat,
  isMagicLinkExpired,
  buildMagicLink,
  safeEqual,
} from '../services/magicLinkService.js';
import { emailMemberLink } from './gpFirmUserController.js';
import { setGpSessionCookie, clearGpSession, revokeGpSessionFromRequest, assertGpSessionConfigured, GP_SESSION_TTL_SECONDS, GpSessionRequest } from '../middleware/gpSessionMiddleware.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// Only whitelisted fields are ever returned to clients (never token hashes, internal flags or access logs).
const toPublicApplication = (app: any, member?: { email: string } | null) => {
  const eventRelation = Array.isArray(app.events) ? app.events[0] : app.events;
  return {
    id: app.id,
    _id: app.id,
    firstName: app.first_name,
    lastName: app.last_name,
    first_name: app.first_name,
    last_name: app.last_name,
    email: app.email,
    company: app.company,
    event: app.event_id,
    event_id: app.event_id,
    event_name: eventRelation?.name || null,
    event_end_date: eventRelation?.application_end_date || null,
    is_deadline_passed: isApplicationDeadlinePassed(app),
    status: app.status,
    created_at: app.created_at,
    updated_at: app.updated_at,
    // Who is signed in: the application owner or a firm user (collaborator).
    viewerRole: member ? 'collaborator' : 'owner',
    viewerEmail: member ? member.email : app.email,
  };
};

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const GENERIC_VERIFY_ERROR = 'This application link is invalid. Request a new link from the GP Portal.';
const expiredLink = (res: Response) => res.status(410).json({
  success: false,
  code: 'MAGIC_LINK_EXPIRED',
  message: 'This sign-in link has expired. Request another email link to continue your application.',
});

// Magic links are single-use: once redeemed, the same link cannot open another session.
const linkAlreadyUsed = (res: Response) => res.status(410).json({
  success: false,
  code: 'MAGIC_LINK_USED',
  message: 'This sign-in link has already been used. Request another email link to continue your application.',
});

const formatDeadline = (dateStr?: string | null): string => {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    });
  } catch {
    return '';
  }
};

export const hasOpenApplicationDeadline = (deadline: string | null | undefined, now = Date.now()) => {
  if (!deadline) return false;
  const closesAt = new Date(deadline);
  // The application window includes the entire deadline day in UTC.
  return closesAt.setUTCHours(23, 59, 59, 999) >= now;
};

export const isApplicationDeadlinePassed = (application: any, now = Date.now()): boolean => {
  const eventRelation = Array.isArray(application?.events) ? application.events[0] : application?.events;
  const deadline = eventRelation?.application_end_date;
  if (!deadline) return false;
  return !hasOpenApplicationDeadline(deadline, now);
};

const getSelectedGpIntakeEvent = async () => {
  const { data, error } = await supabase
    .from('events')
    .select('id, name, is_active, application_end_date')
    .eq('is_selected', true)
    .maybeSingle();

  // Existing deployments can keep their current intake rule until the selection migration runs.
  if (error?.code === '42703') {
    const { data: activeEvents, error: lookupError } = await supabase
      .from('events')
      .select('id, name, is_active, application_end_date')
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false });

    if (lookupError) throw lookupError;
    const now = Date.now();
    return activeEvents.find(event => hasOpenApplicationDeadline(event.application_end_date, now)) ?? null;
  }
  if (error) throw error;
  return data;
};

const ACCESS_LINK_REQUESTED_MESSAGE =
  'If this email is authorized, an application access link has been sent. Check your inbox and spam folder.';

const STORED_LINK_FIELDS = 'id, email, first_name, created_at, magic_token_hash, magic_token_consumed_at, events:event_id(name, application_end_date)';

const findExistingGpApplication = async (email: string, eventId?: string) => {
  const query = supabase
    .from('gp_applications')
    .select(STORED_LINK_FIELDS)
    .eq('email', email)
    .is('deleted_at', null);

  if (eventId) query.eq('event_id', eventId);

  const { data, error } = await query
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw error;
  return data;
};

type StoredLinkApplication = NonNullable<Awaited<ReturnType<typeof findExistingGpApplication>>>;

const emailStoredApplicationLink = async (application: StoredLinkApplication, res: Response) => {
  // Every request issues a brand new token with a fresh 10-minute validity. The previous link (used, unused or
  // expired) stops working. magic_session_key is left untouched: requesting a new link must not end sessions
  // that are already open, and the session never depends on the link's expiry.
  // Only the hash is stored, so the link can only be emailed by the request that rotated it.
  const { token, hash } = generateMagicToken();
  const link = buildMagicLink(token);
  // The update only matches the hash we read, so of several concurrent requests exactly one rotates and sends.
  const update = supabase.from('gp_applications')
    .update({ magic_token_hash: hash, magic_token_consumed_at: null })
    .eq('id', application.id).eq('email', application.email).is('deleted_at', null);
  const { data: updated, error } = await (application.magic_token_hash
    ? update.eq('magic_token_hash', application.magic_token_hash)
    : update.is('magic_token_hash', null)
  ).select('id').maybeSingle();
  if (error) throw error;

  if (!updated) {
    // Another request rotated the link first and is emailing it. Do not send a second email with a dead link.
    return res.status(200).json({
      success: true,
      message: 'Your sign-in link was just sent. Check your inbox and spam folder.',
      applicationId: application.id,
    });
  }

  const event = Array.isArray(application.events) ? application.events[0] : application.events;
  const { subject, text, html } = getMagicLinkEmailTemplate(
    application.first_name,
    event?.name || 'the event',
    link,
    formatDeadline(event?.application_end_date),
  );
  const result = await sendEmail(application.email, subject, text, html);
  if (!result.success) {
    return res.status(502).json({ success: false, message: 'The email could not be sent. Please try again.' });
  }

  return res.status(200).json({
    success: true,
    message: 'Your sign-in link was sent. Check your inbox and spam folder.',
    applicationId: application.id,
  });
};

const resendStoredApplicationLink = async (email: string, applicationId: unknown, res: Response) => {
  if (applicationId !== undefined && (typeof applicationId !== 'string' || !UUID_REGEX.test(applicationId))) {
    return res.status(400).json({ success: false, message: 'Invalid application reference.' });
  }

  const query = supabase
    .from('gp_applications')
    .select(STORED_LINK_FIELDS)
    .eq('email', email)
    .is('deleted_at', null);

  if (applicationId) query.eq('id', applicationId);

  // Older confirmation tabs lack a reference. Resend only if the email identifies one application.
  const { data: applications, error } = await query.limit(2);
  if (error) throw error;

  if (!applications.length) {
    return res.status(404).json({
      success: false,
      code: 'APPLICATION_NOT_FOUND',
      message: 'No matching application was found. Check the email address and try again.',
    });
  }

  if (applications.length > 1) {
    return res.status(409).json({
      success: false,
      code: 'STORED_LINK_UNAVAILABLE',
      message: 'More than one application uses this email address. Return to the GP Portal and select Continue existing application.',
    });
  }

  return emailStoredApplicationLink(applications[0], res);
};

// Public GP Portal endpoint for starting, continuing, or resending application access.
export const requestGpAccessLink = async (req: Request, res: Response) => {
  try {
    const { mode, firstName, lastName, email, company, applicationId } = req.body || {};

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (typeof email !== 'string' || !emailRegex.test(email.trim())) {
      return res.status(400).json({ success: false, message: 'Enter a valid email address.' });
    }

    const normalizedEmail = email.toLowerCase().trim();

    if (mode === 'resend') {
      return await resendStoredApplicationLink(normalizedEmail, applicationId, res);
    }

    if (mode === 'return') {
      const currentEvent = await getSelectedGpIntakeEvent();
      const currentApplication = currentEvent ? await findExistingGpApplication(normalizedEmail, currentEvent.id) : null;
      const existingApp = currentApplication ?? await findExistingGpApplication(normalizedEmail);

      if (!existingApp) {
        // The email may belong to a firm user (collaborator) of an application.
        const { data: member, error: memberError } = await supabase
          .from('gp_firm_members')
          .select('id, email, magic_token_hash, application_id, gp_applications!inner(id, first_name, last_name, company, deleted_at, events:event_id(name))')
          .eq('email', normalizedEmail)
          .is('removed_at', null)
          .is('gp_applications.deleted_at', null)
          .order('added_at', { ascending: false })
          .limit(1)
          .maybeSingle();
        if (memberError) throw memberError;

        if (member) {
          const memberApplication: any = Array.isArray(member.gp_applications) ? member.gp_applications[0] : member.gp_applications;
          if (!(await emailMemberLink(memberApplication, member))) {
            return res.status(502).json({ success: false, message: 'The email could not be sent. Please try again.' });
          }
          return res.status(200).json({
            success: true,
            message: 'Your sign-in link was sent. Check your inbox and spam folder.',
            applicationId: member.application_id,
          });
        }

        return res.status(404).json({
          success: false,
          code: 'APPLICATION_NOT_FOUND',
          message: 'No application is linked to this email address. Check the address or select New application.',
        });
      }
      return await emailStoredApplicationLink(existingApp, res);
    }

    const first = typeof firstName === 'string' ? firstName.trim() : '';
    const last = typeof lastName === 'string' ? lastName.trim() : '';
    const firm = typeof company === 'string' ? company.trim() : '';
    if (first.length < 2 || first.length > 50) {
      return res.status(400).json({ success: false, message: 'First name must be between 2 and 50 characters.' });
    }
    if (last.length < 2 || last.length > 50) {
      return res.status(400).json({ success: false, message: 'Last name must be between 2 and 50 characters.' });
    }
    if (firm.length < 2 || firm.length > 100) {
      return res.status(400).json({ success: false, message: 'Firm name must be between 2 and 100 characters.' });
    }
    if (firm.includes('@') || !/[a-zA-Z]/.test(firm)) {
      return res.status(400).json({ success: false, message: 'Enter the firm name, not an email address or only numbers.' });
    }

    const currentEvent = await getSelectedGpIntakeEvent();
    if (!currentEvent?.is_active || !hasOpenApplicationDeadline(currentEvent.application_end_date)) {
      return res.status(409).json({
        success: false,
        message: 'Applications are not open right now. Please contact the RAISE team.',
      });
    }

    if (await findExistingGpApplication(normalizedEmail, currentEvent.id)) {
      return res.status(409).json({
        success: false,
        code: 'APPLICATION_ALREADY_EXISTS',
        message: 'No second application was created. Select Continue existing application to request a secure access link.',
      });
    }

    const { token: magic_token, hash: magic_token_hash } = generateMagicToken();
    const magic_link = buildMagicLink(magic_token);
    const deadline = formatDeadline(currentEvent.application_end_date);

    try {
      const { subject, text, html } = getMagicLinkEmailTemplate(first, currentEvent.name, magic_link, deadline);
      const emailResult = await sendEmail(normalizedEmail, subject, text, html);
      if (!emailResult.success) {
        throw new Error(emailResult.error || 'Failed to send email');
      }
    } catch (emailError) {
      console.error('Email sending failed for a self-registered application:', emailError);
      return res.status(502).json({ success: false, message: 'The email could not be sent. Please try again.' });
    }

    const { data: application, error: insertError } = await supabase.from('gp_applications').insert({
      first_name: first,
      last_name: last,
      email: normalizedEmail,
      company: firm,
      event_id: currentEvent.id,
      status: 'successful',
      magic_token_hash,
    }).select('id').single();

    if (insertError) {
      console.error('Error inserting self-registered GP application:', insertError);
      return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
    }

    return res.status(201).json({ success: true, message: ACCESS_LINK_REQUESTED_MESSAGE, applicationId: application.id });
  } catch (error: any) {
    console.error('Error requesting GP access link:', error);
    return res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
};

// Redeem a firm user (collaborator) token. Works like the owner flow: the token authenticates itself,
// the hash lookup covers its expiry, and a successful redemption opens a session bound to this member.
// The first time a link is used, the invited person must confirm the email address the invitation was sent to.
const INVITATION_UNAVAILABLE = {
  success: false,
  code: 'INVITATION_UNAVAILABLE',
  message: 'This invitation cannot be used. Ask the firm owner for a new invitation.',
};

// Last-resort compensation if the session cookie cannot be created after the redemption transaction committed:
// revoke the new session and give the link back. Every result is checked and a failure is logged loudly.
const undoRedemption = async (table: 'gp_applications' | 'gp_firm_members', rowId: string, tokenHash: string, sessionId: string) => {
  const { error: revokeError } = await supabase.from('gp_sessions').update({ revoked_at: new Date().toISOString() }).eq('id', sessionId);
  if (revokeError) console.error('CRITICAL: could not revoke an orphaned GP session:', sessionId, revokeError.message);
  const { error: restoreError } = await supabase.from(table).update({ magic_token_consumed_at: null }).eq('id', rowId).eq('magic_token_hash', tokenHash);
  if (restoreError) console.error('CRITICAL: could not restore a consumed magic link:', table, rowId, restoreError.message);
};

// With `peek` set, the token is only inspected: nothing is consumed, counted, locked or logged, and no session is issued.
const redeemFirmUserToken = async (res: Response, token: string, email: string | undefined, peek: boolean) => {
  const { data: member, error: memberError } = await supabase
    .from('gp_firm_members')
    .select('*')
    .eq('magic_token_hash', hashMagicToken(token))
    .maybeSingle();

  if (memberError) {
    console.error('Error fetching firm user by magic token:', memberError);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
  if (!member) {
    return res.status(403).json({ success: false, message: GENERIC_VERIFY_ERROR });
  }
  // A removed or revoked firm user keeps the row, so the link can say the invitation is no longer valid.
  if (member.removed_at) {
    return res.status(403).json(INVITATION_UNAVAILABLE);
  }

  const { data: application, error: applicationError } = await supabase
    .from('gp_applications')
    .select('*, events:event_id(name)')
    .eq('id', member.application_id)
    .is('deleted_at', null)
    .maybeSingle();

  if (applicationError) {
    console.error('Error fetching application for firm user:', applicationError);
    return res.status(500).json({ success: false, message: 'Server error' });
  }
  if (!application) {
    return res.status(403).json(INVITATION_UNAVAILABLE);
  }

  if (isMagicLinkExpired(token, member.added_at)) return expiredLink(res);

  if (member.magic_token_consumed_at) return linkAlreadyUsed(res);

  if (member.magic_link_locked_until && new Date(member.magic_link_locked_until) > new Date()) {
    return res.status(429).json({ success: false, code: 'INVITATION_LOCKED', message: 'Too many failed attempts. Please try again later.' });
  }

  const eventRelation = Array.isArray(application.events) ? application.events[0] : application.events;

  // First use of the link: the invited person must confirm the email address first.
  if (!member.magic_link_accessed) {
    if (email === undefined || peek) {
      return res.status(200).json({
        success: true,
        kind: 'member',
        requiresEmail: true,
        data: { firmName: application.company, eventName: eventRelation?.name || null },
      });
    }

    if (!safeEqual(String(member.email).toLowerCase(), email.toLowerCase().trim())) {
      const failedAttempts = Number(member.magic_link_failed_attempts || 0) + 1;
      const lockedUntil = failedAttempts >= MAX_FAILED_ATTEMPTS
        ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString()
        : null;
      const { error: attemptError } = await supabase
        .from('gp_firm_members')
        .update({ magic_link_failed_attempts: failedAttempts, magic_link_locked_until: lockedUntil })
        .eq('id', member.id);
      if (attemptError) console.error('Error recording failed invitation attempt:', attemptError.message);

      if (lockedUntil) {
        return res.status(429).json({ success: false, code: 'INVITATION_LOCKED', message: 'Too many failed attempts. Please try again later.' });
      }
      return res.status(403).json({
        success: false,
        code: 'INVITATION_EMAIL_MISMATCH',
        message: 'This invitation does not match this email address.',
      });
    }
  }

  if (peek) {
    return res.status(200).json({
      success: true,
      kind: 'member',
      requiresEmail: false,
      data: { firmName: application.company, eventName: eventRelation?.name || null },
    });
  }

  // The session must be signable before the link is spent, so a configuration error never burns a valid link.
  assertGpSessionConfigured();

  // Consuming the link and creating the session happen in ONE database transaction (see
  // 202612020001_atomic_redeem_gp_session.sql). If the session cannot be created, the link is not consumed either,
  // and when requests race only one of them gets a result.
  const { data: redeemed, error: redeemError } = await supabase.rpc('redeem_gp_firm_member_magic_link', {
    p_member_id: member.id,
    p_token_hash: hashMagicToken(token),
    p_session_ttl_seconds: GP_SESSION_TTL_SECONDS,
  });
  if (redeemError) {
    console.error('Error redeeming firm user magic link:', redeemError);
    return res.status(500).json({ success: false, message: 'Unable to open your session. Please try again.' });
  }
  if (!redeemed) return linkAlreadyUsed(res);
  const trackedMember = redeemed.member;
  const sessionId = redeemed.session_id;
  if (!trackedMember || !sessionId) {
    console.error('Unexpected result from redeem_gp_firm_member_magic_link');
    return res.status(500).json({ success: false, message: 'Unable to open your session. Please try again.' });
  }

  try {
    setGpSessionCookie(res, sessionId, application, trackedMember);
  } catch (cookieError) {
    // The transaction committed but the cookie could not be created (not expected: the secret was checked above).
    // Undo it so the person can retry the same link within its validity.
    console.error('Error signing firm user session cookie:', cookieError);
    await undoRedemption('gp_firm_members', member.id, hashMagicToken(token), sessionId);
    return res.status(500).json({ success: false, message: 'Unable to open your session. Please try again.' });
  }

  return res.status(200).json({
    success: true,
    message: 'Application loaded successfully.',
    returning: Number(trackedMember.magic_link_access_count) > 1,
    data: toPublicApplication(application, member),
  });
};

// Redeem the emailed token for a GP session. Older clients can still submit the registered email.
// The link is single-use: it is consumed atomically on success and never by a failed verification.
// With `peek` the token is only inspected (POST /view/:token/status), so mail scanners and link previews that open
// the page cannot use it up. The page asks the person to confirm before the redeeming request is sent.
const redeemMagicToken = async (req: Request, res: Response, peek: boolean) => {
  try {
    const { token } = req.params;
    const email = req.body?.email;

    if (!isValidMagicTokenFormat(token) || (email !== undefined && (typeof email !== 'string' || !email.trim()))) {
      return res.status(403).json({ success: false, message: GENERIC_VERIFY_ERROR });
    }

    const { data: application, error: fetchError } = await supabase
      .from('gp_applications')
      .select('*, events:event_id(name)')
      .eq('magic_token_hash', hashMagicToken(token))
      .is('deleted_at', null)
      .maybeSingle();

    if (fetchError) {
      console.error('Error fetching application by magic token:', fetchError);
      return res.status(500).json({ success: false, message: 'Server error' });
    }

    if (!application) {
      // Not an owner token. It may belong to a firm user (collaborator).
      return await redeemFirmUserToken(res, token, typeof email === 'string' ? email : undefined, peek);
    }

    if (isMagicLinkExpired(token, application.created_at)) return expiredLink(res);

    if (application.magic_token_consumed_at) return linkAlreadyUsed(res);

    // Honor existing lockouts from earlier attempts to verify the registered email.
    if (application.magic_link_locked_until && new Date(application.magic_link_locked_until) > new Date()) {
      return res.status(429).json({
        success: false,
        message: 'Too many failed attempts. Please try again later.',
      });
    }

    if (peek) {
      return res.status(200).json({ success: true, kind: 'owner' });
    }

    if (typeof email === 'string' && !safeEqual(String(application.email).toLowerCase(), email.toLowerCase().trim())) {
      const { data: lockedUntil, error: failureError } = await supabase.rpc('record_gp_application_magic_link_failure', {
        application_id: application.id,
        max_attempts: MAX_FAILED_ATTEMPTS,
        lock_minutes: LOCK_MINUTES,
      });
      if (failureError) console.error('Error recording failed magic link attempt:', failureError.message);

      if (lockedUntil && new Date(lockedUntil) > new Date()) {
        return res.status(429).json({
          success: false,
          message: 'Too many failed attempts. Please try again later.',
        });
      }
      return res.status(403).json({ success: false, message: GENERIC_VERIFY_ERROR });
    }

    // The session must be signable before the link is spent, so a configuration error never burns a valid link.
    assertGpSessionConfigured();

    // Consuming the link and creating the session happen in ONE database transaction (see
    // 202612020001_atomic_redeem_gp_session.sql). If the session cannot be created, the link is not consumed either,
    // and when requests race exactly one of them gets a result; the others are told the link was already used.
    const { data: redeemed, error: redeemError } = await supabase.rpc('redeem_gp_application_magic_link', {
      p_application_id: application.id,
      p_token_hash: hashMagicToken(token),
      p_session_ttl_seconds: GP_SESSION_TTL_SECONDS,
    });

    if (redeemError) {
      console.error('Error redeeming GP application magic link:', redeemError);
      return res.status(500).json({ success: false, message: 'Unable to open your session. Please try again.' });
    }
    if (!redeemed) return linkAlreadyUsed(res);

    const loadedApplication = redeemed.application;
    const sessionId = redeemed.session_id;
    if (!loadedApplication || !sessionId) {
      console.error('Unexpected result from redeem_gp_application_magic_link');
      return res.status(500).json({ success: false, message: 'Unable to open your session. Please try again.' });
    }

    try {
      setGpSessionCookie(res, sessionId, loadedApplication);
    } catch (cookieError) {
      // The transaction committed but the cookie could not be created (not expected: the secret was checked above).
      // Undo it so the person can retry the same link within its validity.
      console.error('Error signing GP session cookie:', cookieError);
      await undoRedemption('gp_applications', application.id, hashMagicToken(token), sessionId);
      return res.status(500).json({ success: false, message: 'Unable to open your session. Please try again.' });
    }

    // Capture access log
    try {
      const userAgentString = req.headers['user-agent'] || '';
      const parser = new UAParser(userAgentString);
      const browser = parser.getBrowser();
      const os = parser.getOS();
      const device = parser.getDevice();

      const forwardedIps = req.headers['x-forwarded-for'] as string;
      const realIp = forwardedIps ? forwardedIps.split(',')[0].trim() : req.ip || req.socket?.remoteAddress || '';

      const logEntry = {
        ip_address: realIp,
        browser: browser.name ? `${browser.name} ${browser.version || ''}`.trim() : '',
        os: os.name ? `${os.name} ${os.version || ''}`.trim() : '',
        device: device.type || device.vendor || device.model ? `${device.vendor || ''} ${device.model || ''} ${device.type || ''}`.trim() : '',
        accessed_at: new Date().toISOString(),
      };

      const accessLogs = Array.isArray(application.access_logs) ? application.access_logs : [];
      accessLogs.push(logEntry);

      // The access log is informational: a failure is reported but must not block a legitimate sign-in.
      const { error: logUpdateError } = await supabase
        .from('gp_applications')
        .update({ access_logs: accessLogs })
        .eq('id', application.id);
      if (logUpdateError) console.error('Error saving access log:', logUpdateError.message);
    } catch (logError) {
      console.error('Error saving access log:', logError);
    }

    res.status(200).json({
      success: true,
      message: 'Application loaded successfully.',
      returning: Number(loadedApplication.magic_link_access_count) > 1,
      data: toPublicApplication({ ...loadedApplication, events: application.events }),
    });
  } catch (error: any) {
    console.error('Error fetching application by magic token:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

export const getGpApplicationByMagicToken = (req: Request, res: Response) => redeemMagicToken(req, res, false);

// Non-consuming check used by the sign-in page before the person confirms.
export const inspectGpMagicToken = (req: Request, res: Response) => redeemMagicToken(req, res, true);

// Session endpoints (protected by requireGpSession)
export const getGpSession = async (req: GpSessionRequest, res: Response) => {
  res.status(200).json({ success: true, data: toPublicApplication(req.gpApplication, req.gpMember) });
};

// Checks that the current session belongs to the application that the given magic token points to.
export const checkGpSessionForToken = async (req: GpSessionRequest, res: Response) => {
  const token = req.body?.token;
  // A firm user session is bound to the member's own link, an owner session to the application's link.
  const sessionHash = String(req.gpMember ? req.gpMember.magic_token_hash : req.gpApplication.magic_token_hash);
  if (!isValidMagicTokenFormat(token) || !safeEqual(hashMagicToken(token), sessionHash)) {
    return res.status(403).json({ success: false, message: 'Session does not match this link.' });
  }
  // The link's own expiry is deliberately not checked here: this only confirms that the existing session belongs
  // to this link. A valid session keeps working after the 10-minute link has expired.
  res.status(200).json({ success: true, data: toPublicApplication(req.gpApplication, req.gpMember) });
};

// Explicit logout: the server-side session is revoked first, so a copied cookie is useless afterwards.
export const logoutGpSession = async (req: Request, res: Response) => {
  try {
    await revokeGpSessionFromRequest(req);
  } catch (error: any) {
    // Keep the cookie cleared in the browser, but do not claim the session was revoked.
    console.error('Error revoking GP session:', error?.message);
    clearGpSession(res);
    return res.status(500).json({ success: false, message: 'Signed out locally, but the session could not be revoked. Please try again.' });
  }
  clearGpSession(res);
  res.status(200).json({ success: true, message: 'Signed out' });
};

// ---------------------------------------------------------------------------------------------
// Application submission (GP-14 Submission Confirmation)
// ---------------------------------------------------------------------------------------------

const toPublicSubmission = (row: any) => ({
  submitted: Boolean(row?.submitted_at),
  reference: row?.submission_reference ?? null,
  submittedAt: row?.submitted_at ?? null,
  optedIn: row?.lp_opted_in ?? null,
  // Qualification and LP publication are decided by the RAISE team later.
  qualification: row?.qualification_status ?? 'not_decided',
  publication: row?.lp_publication_status ?? 'not_published',
});

// The signed-in applicant (owner or firm user) reads the submission status of the application.
export const getGpSubmission = async (req: GpSessionRequest, res: Response) => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ success: true, data: toPublicSubmission(req.gpApplication) });
};
