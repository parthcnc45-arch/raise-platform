import { Response } from 'express';
import { supabase } from '../config/supabase.js';
import { sendEmail } from '../services/emailService.js';
import { getFirmUserInviteEmailTemplate } from '../views/emails/firmUserInviteEmail.js';
import { generateMagicToken, buildInvitationLink } from '../services/magicLinkService.js';
import type { GpSessionRequest } from '../middleware/gpSessionMiddleware.js';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_FIRM_USERS = 25;
const MEMBER_FIELDS = 'id, email, added_at, magic_link_accessed, magic_link_last_accessed_at';

const toPublicMember = (member: any) => ({
  id: member.id,
  email: member.email,
  addedAt: member.added_at,
  accessed: Boolean(member.magic_link_accessed),
  lastAccessedAt: member.magic_link_last_accessed_at,
});

const ownerOnly = (req: GpSessionRequest, res: Response): boolean => {
  if (req.gpMember) {
    res.status(403).json({ success: false, message: 'Only the firm owner can manage firm users.' });
    return false;
  }
  return true;
};

// Issues a fresh link for a member and emails it. The token is only stored as a hash.
// The previous link (and any session created from it) stops working once the new hash is saved.
export const emailMemberLink = async (application: any, member: { id: string; email: string; magic_token_hash: string | null }) => {
  const { token, hash } = generateMagicToken();
  const link = buildInvitationLink(token);
  const event = Array.isArray(application.events) ? application.events[0] : application.events;
  const ownerName = [application.first_name, application.last_name].filter(Boolean).join(' ');
  const { subject, text, html } = getFirmUserInviteEmailTemplate(application.company, event?.name || '', link, ownerName);

  // Keep the current link and its sessions usable until the mail provider accepts the resend.
  const result = await sendEmail(member.email, subject, text, html);
  if (!result.success) return false;

  const update = supabase
    .from('gp_firm_members')
    // A fresh token is unused; clearing the session key ends sessions from the previous link (owner-initiated rotation).
    .update({ magic_token_hash: hash, magic_token_consumed_at: null, magic_session_key: null, magic_link_failed_attempts: 0, magic_link_locked_until: null })
    .eq('id', member.id)
    .eq('application_id', application.id)
    .is('removed_at', null);
  // A delayed send must not replace a link already activated by a concurrent request.
  const current = member.magic_token_hash === null
    ? update.is('magic_token_hash', null)
    : update.eq('magic_token_hash', member.magic_token_hash);
  const { error } = await current.select('id').single();
  if (error) throw error;
  return true;
};

// Owner and collaborators can see who has access to the application.
export const listFirmUsers = async (req: GpSessionRequest, res: Response) => {
  try {
    const application = req.gpApplication;
    const { data: members, error } = await supabase
      .from('gp_firm_members')
      .select(MEMBER_FIELDS)
      .eq('application_id', application.id)
      .is('removed_at', null)
      .order('added_at', { ascending: true });
    if (error) throw error;

    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({
      success: true,
      data: {
        canManage: !req.gpMember,
        owner: {
          name: [application.first_name, application.last_name].filter(Boolean).join(' '),
          email: application.email,
        },
        members: (members || []).map(toPublicMember),
      },
    });
  } catch (error: any) {
    console.error('Error listing firm users:', error?.message);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

export const addFirmUser = async (req: GpSessionRequest, res: Response) => {
  try {
    if (!ownerOnly(req, res)) return;
    const application = req.gpApplication;

    const rawEmail = req.body?.email;
    if (typeof rawEmail !== 'string' || !rawEmail.trim()) {
      return res.status(400).json({ success: false, message: 'Email is required' });
    }
    const email = rawEmail.trim().toLowerCase();
    if (email.length > 254 || !EMAIL_REGEX.test(email)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
    }
    if (email === String(application.email).toLowerCase()) {
      return res.status(409).json({ success: false, message: 'This person already has access or a pending invitation.' });
    }

    const { count, error: countError } = await supabase
      .from('gp_firm_members')
      .select('id', { count: 'exact', head: true })
      .eq('application_id', application.id)
      .is('removed_at', null);
    if (countError) throw countError;
    if ((count ?? 0) >= MAX_FIRM_USERS) {
      return res.status(409).json({ success: false, message: `A firm can have up to ${MAX_FIRM_USERS} firm users.` });
    }

    const { data: member, error: insertError } = await supabase
      .from('gp_firm_members')
      .insert({ application_id: application.id, email })
      .select(`${MEMBER_FIELDS}, magic_token_hash`)
      .single();

    if (insertError) {
      // 23505 = unique violation (an active member with this email already exists)
      if (insertError.code === '23505') {
        return res.status(409).json({ success: false, message: 'This person already has access or a pending invitation.' });
      }
      throw insertError;
    }

    let emailed = false;
    try {
      emailed = await emailMemberLink(application, member);
    } catch (error: any) {
      console.error('Error issuing a firm user link:', error?.message);
    }

    if (!emailed) {
      // Do not leave a user who cannot sign in. The owner can add them again.
      const { error: cleanupError } = await supabase.from('gp_firm_members').delete().eq('id', member.id).is('magic_token_hash', null).is('removed_at', null);
      if (cleanupError) console.error('Error removing a firm user whose invitation could not be sent:', cleanupError.message);
      return res.status(502).json({ success: false, message: 'The invitation email could not be sent. Please try again.' });
    }

    res.status(201).json({ success: true, message: `A sign-in link was sent to ${email}.`, data: toPublicMember(member) });
  } catch (error: any) {
    console.error('Error adding firm user:', error?.message);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

export const resendFirmUserLink = async (req: GpSessionRequest, res: Response) => {
  try {
    if (!ownerOnly(req, res)) return;
    const memberId = String(req.params.memberId);
    if (!UUID_REGEX.test(memberId)) {
      return res.status(400).json({ success: false, message: 'Invalid ID format' });
    }

    const { data: member, error } = await supabase
      .from('gp_firm_members')
      .select('id, email, magic_token_hash')
      .eq('id', memberId)
      .eq('application_id', req.gpApplication.id)
      .is('removed_at', null)
      .maybeSingle();
    if (error) throw error;
    if (!member) return res.status(404).json({ success: false, message: 'Firm user not found' });

    const emailed = await emailMemberLink(req.gpApplication, member);
    if (!emailed) {
      return res.status(502).json({ success: false, message: 'The email could not be sent. Please try again.' });
    }
    res.status(200).json({ success: true, message: `A new sign-in link was sent to ${member.email}.` });
  } catch (error: any) {
    console.error('Error resending firm user link:', error?.message);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};

// Soft delete: the row is kept. Sessions stop working because they require an active (not removed) member,
// and the link reports that the invitation can no longer be used.
export const removeFirmUser = async (req: GpSessionRequest, res: Response) => {
  try {
    if (!ownerOnly(req, res)) return;
    const memberId = String(req.params.memberId);
    if (!UUID_REGEX.test(memberId)) {
      return res.status(400).json({ success: false, message: 'Invalid ID format' });
    }

    const { data: removed, error } = await supabase
      .from('gp_firm_members')
      .update({ removed_at: new Date().toISOString() })
      .eq('id', memberId)
      .eq('application_id', req.gpApplication.id)
      .is('removed_at', null)
      .select('id')
      .maybeSingle();
    if (error) throw error;
    if (!removed) return res.status(404).json({ success: false, message: 'Firm user not found' });

    res.status(200).json({ success: true, message: 'Firm user removed' });
  } catch (error: any) {
    console.error('Error removing firm user:', error?.message);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
