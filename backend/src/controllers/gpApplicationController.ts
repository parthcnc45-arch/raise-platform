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
  canResendMagicLink,
  magicLinkRemainingMs,
  buildMagicLink,
  safeEqual,
} from '../services/magicLinkService.js';
import { emailMemberLink } from './gpFirmUserController.js';
import { issueGpSession, clearGpSession, GpSessionRequest } from '../middleware/gpSessionMiddleware.js';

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

export const createGpApplication = async (req: Request, res: Response) => {
  try {
    const { firstName, lastName, email, company, event } = req.body;

    if (!firstName || firstName.length < 2 || firstName.length > 50) {
      return res.status(400).json({ success: false, message: 'First name must be between 2 and 50 characters' });
    }
    if (!lastName || lastName.length < 2 || lastName.length > 50) {
      return res.status(400).json({ success: false, message: 'Last name must be between 2 and 50 characters' });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email || !emailRegex.test(email)) {
      return res.status(400).json({ success: false, message: 'Invalid email address' });
    }

    if (!company || company.length < 2 || company.length > 100) {
      return res.status(400).json({ success: false, message: 'Company name must be between 2 and 100 characters' });
    }

    if (!event) {
      return res.status(400).json({ success: false, message: 'Event is required' });
    }

    const { data: eventDetails, error: eventError } = await supabase
      .from('events')
      .select('id, name, is_active, application_end_date')
      .eq('id', event)
      .maybeSingle();

    if (eventError || !eventDetails) {
      return res.status(400).json({ success: false, message: 'Selected event was not found' });
    }
    if (eventDetails.is_active !== true) {
      return res.status(400).json({ success: false, message: 'Applications can only be created for active events' });
    }

    const normalizedEmail = email.toLowerCase().trim();

    // Check for duplicate application
    const { data: existingApp } = await supabase
      .from('gp_applications')
      .select('id')
      .eq('email', normalizedEmail)
      .eq('event_id', event)
      .is('deleted_at', null)
      .maybeSingle();

    if (existingApp) {
      return res.status(400).json({
        success: false,
        message: 'You have created application for this event with this email address',
      });
    }

    const { token: magic_token, hash: magic_token_hash } = generateMagicToken();
    const magic_link = buildMagicLink(magic_token);

    const eventName = eventDetails.name;
    const deadline = formatDeadline(eventDetails.application_end_date);

    let initialStatus = 'pending';
    try {
      const { subject, text, html } = getMagicLinkEmailTemplate(firstName, eventName, magic_link, deadline);
      const emailResult = await sendEmail(normalizedEmail, subject, text, html);
      if (!emailResult.success) {
        throw new Error(emailResult.error || 'Failed to send email');
      }
      initialStatus = 'successful';
    } catch (emailError) {
      console.error('Email sending failed:', emailError);
      initialStatus = 'failed';
    }

    const { data: savedApplication, error: insertError } = await supabase
      .from('gp_applications')
      .insert({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        email: normalizedEmail,
        company: company.trim(),
        event_id: event,
        status: initialStatus,
        magic_token_hash,
        // the emailed link is kept so admins can copy it later
        magic_link,
      })
      .select('*')
      .single();

    if (insertError || !savedApplication) {
      console.error('Error inserting GP application:', insertError);
      return res.status(500).json({ success: false, message: insertError?.message || 'Server error' });
    }

    res.status(201).json({
      success: true,
      message: 'GP Application created successfully',
      data: toPublicApplication(savedApplication),
    });
  } catch (error: any) {
    console.error('Error creating GP application:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
  }
};

const hasOpenApplicationDeadline = (deadline: string | null | undefined, now = Date.now()) => {
  if (!deadline) return false;
  const closesAt = new Date(deadline);
  // The application window includes the entire deadline day in UTC.
  return closesAt.setUTCHours(23, 59, 59, 999) >= now;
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

const STORED_LINK_FIELDS = 'id, email, first_name, created_at, magic_link, magic_token_hash, events:event_id(name, application_end_date)';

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
  if (!application.magic_link) {
    return res.status(409).json({
      success: false,
      code: 'STORED_LINK_UNAVAILABLE',
      message: 'The previous link is unavailable. Contact the RAISE team for help accessing your application.',
    });
  }

  let link = application.magic_link;
  if (!canResendMagicLink(link, application.created_at)) {
    const { token, hash } = generateMagicToken();
    const replacement = buildMagicLink(token);
    // Concurrent requests should email the same replacement link.
    const { data: updated, error } = await supabase.from('gp_applications')
      .update({ magic_link: replacement, magic_token_hash: hash })
      .eq('id', application.id).eq('email', application.email)
      .eq('magic_token_hash', application.magic_token_hash).is('deleted_at', null)
      .select('magic_link').maybeSingle();
    if (error) throw error;
    if (updated) {
      link = updated.magic_link;
    } else {
      const { data: current, error: lookupError } = await supabase.from('gp_applications')
        .select('magic_link').eq('id', application.id).eq('email', application.email).is('deleted_at', null).maybeSingle();
      if (lookupError) throw lookupError;
      if (!current?.magic_link || !canResendMagicLink(current.magic_link, application.created_at)) {
        return res.status(409).json({ success: false, message: 'Application access changed. Please request a link again.' });
      }
      link = current.magic_link;
    }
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
      // the emailed link is kept so admins can copy it later
      magic_link,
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

const APPLICATION_STATUSES = ['pending', 'successful', 'resended', 'failed'] as const;

export const getGpApplications = async (req: Request, res: Response) => {
  try {
    const MAX_LIMIT = 100;
    const page = Math.max(1, parseInt(req.query.page as string) || 1);
    const limit = Math.min(MAX_LIMIT, Math.max(1, parseInt(req.query.limit as string) || 10));
    // Commas and parentheses would break the PostgREST or() filter syntax, and % / _ are LIKE wildcards.
    const search = ((req.query.search as string) || '').replace(/[,()]/g, ' ').replace(/[\\%_]/g, (char) => `\\${char}`).trim();
    const eventIdParam = req.query.eventId as string | undefined;
    const eventId = eventIdParam && UUID_REGEX.test(eventIdParam) ? eventIdParam : null;
    const statusParam = String(req.query.status || '').toLowerCase();
    const status = (APPLICATION_STATUSES as readonly string[]).includes(statusParam) ? statusParam : null;
    const linkAccess = req.query.linkAccess === 'accessed' ? true : req.query.linkAccess === 'not_accessed' ? false : null;

    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + limit - 1;

    const applyFilters = <T extends { eq: any; is: any; or: any }>(builder: T, includeSearchFilters = true): T => {
      let filtered = builder.is('deleted_at', null);
      if (eventId) filtered = filtered.eq('event_id', eventId);
      if (!includeSearchFilters) return filtered;
      if (status) filtered = filtered.eq('status', status);
      if (linkAccess === true) filtered = filtered.eq('magic_link_accessed', true);
      if (linkAccess === false) filtered = filtered.or('magic_link_accessed.eq.false,magic_link_accessed.is.null');
      if (search) {
        filtered = filtered.or(`first_name.ilike.%${search}%,last_name.ilike.%${search}%,email.ilike.%${search}%,company.ilike.%${search}%`);
      }
      return filtered;
    };

    let { data: applications, count, error } = await applyFilters(
      supabase
        .from('gp_applications')
        .select('id, first_name, last_name, email, company, status, created_at, event_id, magic_link_accessed, magic_link_first_accessed_at, magic_link_last_accessed_at, magic_link_access_count, events:event_id(id, name)', { count: 'exact' })
    )
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(startIndex, endIndex);

    // A page beyond the last page is not an error: return an empty page with the real total.
    if (error && (error as any).code === 'PGRST103') {
      const { count: totalCount, error: countError } = await applyFilters(
        supabase.from('gp_applications').select('id', { count: 'exact', head: true })
      );
      applications = [];
      count = totalCount ?? 0;
      error = countError;
    }

    if (error) {
      console.error('Error fetching GP applications:', error);
      return res.status(500).json({ success: false, message: error.message });
    }

    // Total records in the selected event, ignoring search and status filters (shown as "N matching / M records").
    const { count: eventRecords } = await applyFilters(
      supabase.from('gp_applications').select('id', { count: 'exact', head: true }),
      false
    );

    const totalRecords = count || 0;
    const totalPages = Math.ceil(totalRecords / limit);

    const formattedApplications = (applications || []).map((app: any) => {
      const eventObj = Array.isArray(app.events) ? app.events[0] : app.events;
      return {
        id: app.id,
        _id: app.id,
        firstName: app.first_name,
        lastName: app.last_name,
        email: app.email,
        company: app.company,
        event: eventObj ? eventObj.name : 'Unknown Event',
        eventId: eventObj ? eventObj.id : app.event_id,
        status: app.status,
        created_at: app.created_at,
        magic_link_accessed: app.magic_link_accessed ?? false,
        magic_link_first_accessed_at: app.magic_link_first_accessed_at ?? null,
        magic_link_last_accessed_at: app.magic_link_last_accessed_at ?? null,
        magic_link_access_count: app.magic_link_access_count ?? 0,
      };
    });

    res.status(200).json({
      success: true,
      data: formattedApplications,
      meta: {
        currentPage: page,
        itemsPerPage: limit,
        totalRecords,
        totalPages,
        eventRecords: eventRecords ?? totalRecords,
      },
    });
  } catch (error: any) {
    console.error('Error fetching GP applications:', error);
    res.status(500).json({ success: false, message: error?.message || 'Failed to fetch GP applications' });
  }
};

export const deleteGpApplication = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    if (typeof id !== 'string' || !UUID_REGEX.test(id)) {
      return res.status(400).json({ success: false, message: 'Invalid ID format' });
    }

    const { data: application, error: fetchError } = await supabase
      .from('gp_applications')
      .select('id')
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();

    if (fetchError || !application) {
      return res.status(404).json({ success: false, message: 'GP Application not found' });
    }

    // Soft delete
    const { error: updateError } = await supabase
      .from('gp_applications')
      .update({ deleted_at: new Date().toISOString() })
      .eq('id', id);

    if (updateError) {
      return res.status(500).json({ success: false, message: updateError.message });
    }

    res.status(200).json({ success: true, message: 'GP Application deleted successfully' });
  } catch (error: any) {
    console.error('Error deleting GP application:', error);
    res.status(500).json({ success: false, message: error?.message || 'Failed to delete GP application' });
  }
};

export const updateGpApplication = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { firstName, lastName, email, company, event, status } = req.body;

    if (typeof id !== 'string' || !UUID_REGEX.test(id)) {
      return res.status(400).json({ success: false, message: 'Invalid ID format' });
    }

    const { data: application, error: fetchError } = await supabase
      .from('gp_applications')
      .select('*')
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();

    if (fetchError || !application) {
      return res.status(404).json({ success: false, message: 'GP Application not found' });
    }

    if (firstName !== undefined && (typeof firstName !== 'string' || firstName.trim().length < 2 || firstName.trim().length > 50)) {
      return res.status(400).json({ success: false, message: 'First name must be between 2 and 50 characters' });
    }
    if (lastName !== undefined && (typeof lastName !== 'string' || lastName.trim().length < 2 || lastName.trim().length > 50)) {
      return res.status(400).json({ success: false, message: 'Last name must be between 2 and 50 characters' });
    }

    if (email !== undefined) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (typeof email !== 'string' || !emailRegex.test(email)) {
        return res.status(400).json({ success: false, message: 'Invalid email address' });
      }
    }

    if (company !== undefined && (typeof company !== 'string' || company.trim().length < 2 || company.trim().length > 100)) {
      return res.status(400).json({ success: false, message: 'Company name must be between 2 and 100 characters' });
    }

    if (event !== undefined && (typeof event !== 'string' || event.trim().length === 0)) {
      return res.status(400).json({ success: false, message: 'Event is required' });
    }

    if (event !== undefined) {
      const { data: selectedEvent, error: eventError } = await supabase
        .from('events')
        .select('id, status, is_active')
        .eq('id', event)
        .maybeSingle();

      if (eventError || !selectedEvent) {
        return res.status(400).json({ success: false, message: 'Selected event was not found' });
      }
      if (selectedEvent.status?.toLowerCase() !== 'active' && selectedEvent.is_active !== true) {
        return res.status(400).json({ success: false, message: 'Applications can only be assigned to active events' });
      }
    }

    // Check duplicate if email or event updated
    if (email !== undefined || event !== undefined) {
      const checkEmail = email !== undefined ? email.toLowerCase().trim() : application.email;
      const checkEvent = event !== undefined ? event : application.event_id;

      const { data: existingApp } = await supabase
        .from('gp_applications')
        .select('id')
        .eq('email', checkEmail)
        .eq('event_id', checkEvent)
        .neq('id', id)
        .is('deleted_at', null)
        .maybeSingle();

      if (existingApp) {
        return res.status(400).json({
          success: false,
          message: 'You have created application for this event with this email address',
        });
      }
    }

    const updates: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };

    if (firstName !== undefined) updates.first_name = firstName.trim();
    if (lastName !== undefined) updates.last_name = lastName.trim();
    if (email !== undefined) updates.email = email.toLowerCase().trim();
    if (company !== undefined) updates.company = company.trim();
    if (event !== undefined) updates.event_id = event;
    if (status !== undefined) updates.status = status;

    const { data: updatedApp, error: updateError } = await supabase
      .from('gp_applications')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();

    if (updateError || !updatedApp) {
      return res.status(500).json({ success: false, message: updateError?.message || 'Server error' });
    }

    res.status(200).json({
      success: true,
      message: 'GP Application updated successfully',
      data: toPublicApplication(updatedApp),
    });
  } catch (error: any) {
    console.error('Error updating GP application:', error);
    res.status(500).json({ success: false, message: 'Server error', error: error.message });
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

const redeemFirmUserToken = async (res: Response, token: string, email?: string) => {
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

  if (member.magic_link_locked_until && new Date(member.magic_link_locked_until) > new Date()) {
    return res.status(429).json({ success: false, code: 'INVITATION_LOCKED', message: 'Too many failed attempts. Please try again later.' });
  }

  // First use of the link: the invited person must confirm the email address first.
  if (!member.magic_link_accessed) {
    const eventRelation = Array.isArray(application.events) ? application.events[0] : application.events;

    if (email === undefined) {
      return res.status(200).json({
        success: true,
        requiresEmail: true,
        data: { firmName: application.company, eventName: eventRelation?.name || null },
      });
    }

    if (!safeEqual(String(member.email).toLowerCase(), email.toLowerCase().trim())) {
      const failedAttempts = Number(member.magic_link_failed_attempts || 0) + 1;
      const lockedUntil = failedAttempts >= MAX_FAILED_ATTEMPTS
        ? new Date(Date.now() + LOCK_MINUTES * 60_000).toISOString()
        : null;
      await supabase
        .from('gp_firm_members')
        .update({ magic_link_failed_attempts: failedAttempts, magic_link_locked_until: lockedUntil })
        .eq('id', member.id);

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

  const { data: tracked, error: trackingError } = await supabase
    .rpc('track_gp_firm_member_magic_link_access', { member_id: member.id });
  const trackedMember = Array.isArray(tracked) ? tracked[0] : tracked;
  if (trackingError || !trackedMember) {
    console.error('Error tracking firm user magic link access:', trackingError);
    return res.status(500).json({ success: false, message: 'Unable to load application. Please try again.' });
  }

  issueGpSession(res, { id: application.id, magic_token_hash: application.magic_token_hash }, { id: member.id, magic_token_hash: member.magic_token_hash });

  return res.status(200).json({
    success: true,
    message: 'Application loaded successfully.',
    returning: Number(trackedMember.magic_link_access_count) > 1,
    data: toPublicApplication(application, member),
  });
};

// Redeem the emailed token for a GP session. Older clients can still submit the registered email.
export const getGpApplicationByMagicToken = async (req: Request, res: Response) => {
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
      return await redeemFirmUserToken(res, token, typeof email === 'string' ? email : undefined);
    }

    if (isMagicLinkExpired(token, application.created_at)) return expiredLink(res);

    // Honor existing lockouts from earlier attempts to verify the registered email.
    if (application.magic_link_locked_until && new Date(application.magic_link_locked_until) > new Date()) {
      return res.status(429).json({
        success: false,
        message: 'Too many failed attempts. Please try again later.',
      });
    }

    if (typeof email === 'string' && !safeEqual(String(application.email).toLowerCase(), email.toLowerCase().trim())) {
      const { data: lockedUntil } = await supabase.rpc('record_gp_application_magic_link_failure', {
        application_id: application.id,
        max_attempts: MAX_FAILED_ATTEMPTS,
        lock_minutes: LOCK_MINUTES,
      });

      if (lockedUntil && new Date(lockedUntil) > new Date()) {
        return res.status(429).json({
          success: false,
          message: 'Too many failed attempts. Please try again later.',
        });
      }
      return res.status(403).json({ success: false, message: GENERIC_VERIFY_ERROR });
    }

    // Track only after successful link verification.
    const { data: trackedApplication, error: trackingError } = await supabase
      .rpc('track_gp_application_magic_link_access', { application_id: application.id });

    if (trackingError || !trackedApplication) {
      console.error('Error tracking GP application magic link access:', trackingError);
      return res.status(500).json({ success: false, message: 'Unable to load application. Please try again.' });
    }

    const loadedApplication = Array.isArray(trackedApplication) ? trackedApplication[0] : trackedApplication;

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

      await supabase
        .from('gp_applications')
        .update({ access_logs: accessLogs })
        .eq('id', application.id);
    } catch (logError) {
      console.error('Error saving access log:', logError);
    }

    issueGpSession(res, { id: application.id, magic_token_hash: application.magic_token_hash });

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
  const expiresInMs = magicLinkRemainingMs(token, req.gpMember ? req.gpMember.added_at : req.gpApplication.created_at);
  if (!expiresInMs) return expiredLink(res);
  res.status(200).json({ success: true, expiresInMs, data: toPublicApplication(req.gpApplication, req.gpMember) });
};

export const logoutGpSession = async (_req: Request, res: Response) => {
  clearGpSession(res);
  res.status(200).json({ success: true, message: 'Signed out' });
};

type MagicLinkIssueResult = 'ok' | 'email_failed' | 'save_failed';

// Only the token hash is stored, so issuing a link always creates a brand new token.
// The previous link (and any session created from it) stops working once the new email is sent.
const issueNewMagicLink = async (application: any): Promise<MagicLinkIssueResult> => {
  const { id, email, first_name } = application;
  const eventObj = Array.isArray(application.events) ? application.events[0] : application.events;
  const eventName = eventObj?.name || 'the event';
  const deadline = formatDeadline(eventObj?.application_end_date);

  const { token: newToken, hash: newHash } = generateMagicToken();
  const magic_link = buildMagicLink(newToken);

  try {
    const { subject, text, html } = getMagicLinkEmailTemplate(first_name, eventName, magic_link, deadline);
    const emailResult = await sendEmail(email, subject, text, html);
    if (!emailResult.success) {
      throw new Error(emailResult.error || 'Failed to send email');
    }
  } catch (emailError: any) {
    console.error('Email sending failed while issuing a magic link:', emailError);
    await supabase.from('gp_applications').update({ status: 'failed' }).eq('id', id);
    return 'email_failed';
  }

  const { error: updateError } = await supabase
    .from('gp_applications')
    .update({
      magic_token_hash: newHash,
      magic_link,
      magic_link_failed_attempts: 0,
      magic_link_locked_until: null,
      status: 'resended',
    })
    .eq('id', id);

  if (updateError) {
    console.error('Error saving rotated magic token:', updateError);
    return 'save_failed';
  }
  return 'ok';
};

export const resendMagicLink = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    if (typeof id !== 'string' || !UUID_REGEX.test(id)) {
      return res.status(400).json({ success: false, message: 'Invalid ID format' });
    }

    const { data: application, error: fetchError } = await supabase
      .from('gp_applications')
      .select('*, events:event_id(name, application_end_date)')
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();

    if (fetchError || !application) {
      return res.status(404).json({ success: false, message: 'GP Application not found' });
    }

    const result = await issueNewMagicLink(application);
    if (result === 'email_failed') {
      return res.status(500).json({ success: false, message: 'Failed to send magic link' });
    }
    if (result === 'save_failed') {
      return res.status(500).json({ success: false, message: 'Server error' });
    }

    res.status(200).json({
      success: true,
      message: 'Magic link sent successfully',
    });
  } catch (error: any) {
    console.error('Error resending magic link:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Admin: return the magic link that was last emailed to the applicant (stored in gp_applications.magic_link).
export const getStoredMagicLink = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    if (typeof id !== 'string' || !UUID_REGEX.test(id)) {
      return res.status(400).json({ success: false, message: 'Invalid ID format' });
    }

    const { data: application, error } = await supabase
      .from('gp_applications')
      .select('magic_link')
      .eq('id', id)
      .is('deleted_at', null)
      .maybeSingle();

    if (error) {
      console.error('Error loading stored magic link:', error.message);
      return res.status(500).json({ success: false, message: 'Server error' });
    }
    if (!application) {
      return res.status(404).json({ success: false, message: 'GP Application not found' });
    }
    if (!application.magic_link) {
      return res.status(409).json({
        success: false,
        message: 'The original link is not available for this application. Use "Resend Link" to send a new one.',
      });
    }

    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ success: true, data: { magic_link: application.magic_link } });
  } catch (error: any) {
    console.error('Error reading stored magic link:', error?.message);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Admin: full database record of an application (every column except the token hash, which is never exposed).
export const getGpApplicationDetails = async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    if (typeof id !== 'string' || !UUID_REGEX.test(id)) {
      return res.status(400).json({ success: false, message: 'Invalid ID format' });
    }

    const { data: application, error } = await supabase
      .from('gp_applications')
      .select('*, events:event_id(name)')
      .eq('id', id)
      .maybeSingle();

    if (error) {
      console.error('Error fetching GP application details:', error);
      return res.status(500).json({ success: false, message: 'Server error' });
    }

    if (!application) {
      return res.status(404).json({ success: false, message: 'GP Application not found' });
    }

    const { magic_token_hash, magic_link: _magicLink, events, ...record } = application as Record<string, any>;
    const eventRelation = Array.isArray(events) ? events[0] : events;

    res.status(200).json({
      success: true,
      data: {
        ...record,
        event_name: eventRelation?.name || null,
        // Only tells the admin that a token exists; the hash itself never leaves the server.
        has_magic_token: Boolean(magic_token_hash),
      },
    });
  } catch (error: any) {
    console.error('Error fetching GP application details:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
