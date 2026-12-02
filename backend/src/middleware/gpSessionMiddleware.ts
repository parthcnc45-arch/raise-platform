import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { supabase } from '../config/supabase.js';
import { getFrontendBaseUrl } from '../services/magicLinkService.js';

export const GP_SESSION_COOKIE = 'gp_session';
const GP_SESSION_AUDIENCE = 'gp-portal';
// Session lifetime. Unchanged from before and completely independent of the magic link's 10-minute validity.
const SESSION_TTL_HOURS = Number(process.env.GP_SESSION_TTL_HOURS) > 0 ? Number(process.env.GP_SESSION_TTL_HOURS) : 24;
const SESSION_TTL_MS = SESSION_TTL_HOURS * 60 * 60 * 1000;

export interface GpSessionRequest extends Request {
  gpApplication?: any;
  // Set when the session belongs to a firm user (collaborator) instead of the application owner.
  gpMember?: any;
}

const getSecret = (): string => {
  const secret = process.env.GP_SESSION_SECRET || process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('GP_SESSION_SECRET (or JWT_SECRET) is not configured');
  }
  return secret;
};

// The frontend and backend are usually on different sites in production (e.g. Vercel + Render),
// so the cookie must be SameSite=None; Secure there. On localhost http, SameSite=Lax is used.
const getCookieOptions = () => {
  const crossSite = getFrontendBaseUrl().startsWith('https://');
  return {
    httpOnly: true,
    secure: crossSite,
    sameSite: (crossSite ? 'none' : 'lax') as 'none' | 'lax',
    path: '/',
  };
};

const parseCookies = (header: string | undefined): Record<string, string> => {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(value);
    } catch {
      out[key] = value;
    }
  }
  return out;
};

type SessionBinding = { id: string; magic_token_hash: string | null; magic_session_key?: string | null };

// `th` binds the session to the row's session key. The key is set when a link is first redeemed and is only cleared
// when an administrator or firm owner rotates the link, which ends old sessions. Links are single-use, so a
// replacement link requested by the applicant does not touch the key and open sessions stay valid.
// Rows without a key (sessions issued before single-use links) fall back to the token-hash prefix.
export const getSessionBinding = (row: { magic_token_hash?: string | null; magic_session_key?: string | null } | null | undefined): string | null =>
  row?.magic_session_key || row?.magic_token_hash?.slice(0, 16) || null;

// Fails fast when the signing secret is missing, so a link is never consumed without being able to open a session.
export const assertGpSessionConfigured = (): void => {
  getSecret();
};

// Session lifetime in seconds, handed to the database function that creates the session together with the redemption.
export const GP_SESSION_TTL_SECONDS = SESSION_TTL_MS / 1000;

// Signs the session cookie for a session record that was created atomically with the link redemption
// (redeem_gp_application_magic_link / redeem_gp_firm_member_magic_link). The cookie carries the record's id as `jti`.
// The lifetime comes from GP_SESSION_TTL_HOURS only and is never derived from the magic link, so the link expiring
// (or having been consumed) does not affect a session that already exists.
// For a firm user, `mid` is the member id and `th` is the member's own session binding.
export const setGpSessionCookie = (
  res: Response,
  sessionId: string,
  application: SessionBinding,
  member?: SessionBinding
) => {
  const binding = getSessionBinding(member ?? application);
  if (!binding) throw new Error('Cannot issue a session without a token binding');

  const sessionToken = jwt.sign(
    member
      ? { sub: application.id, mid: member.id, th: binding }
      : { sub: application.id, th: binding },
    getSecret(),
    { audience: GP_SESSION_AUDIENCE, expiresIn: `${SESSION_TTL_HOURS}h`, jwtid: sessionId }
  );
  res.cookie(GP_SESSION_COOKIE, sessionToken, {
    ...getCookieOptions(),
    maxAge: SESSION_TTL_MS,
  });
};

// Revokes the session behind the request's cookie (explicit logout). Idempotent; an invalid or already expired
// cookie is ignored. The signature is still verified so only genuine sessions are touched.
export const revokeGpSessionFromRequest = async (req: Request): Promise<void> => {
  const sessionToken = parseCookies(req.headers.cookie)[GP_SESSION_COOKIE];
  if (!sessionToken) return;
  let decoded: jwt.JwtPayload;
  try {
    decoded = jwt.verify(sessionToken, getSecret(), { audience: GP_SESSION_AUDIENCE, ignoreExpiration: true }) as jwt.JwtPayload;
  } catch {
    return;
  }
  if (!decoded.jti) return;
  const { error } = await supabase
    .from('gp_sessions')
    .update({ revoked_at: new Date().toISOString() })
    .eq('id', decoded.jti)
    .is('revoked_at', null);
  if (error) throw error;
};

export const clearGpSession = (res: Response) => {
  res.clearCookie(GP_SESSION_COOKIE, getCookieOptions());
};

export const requireGpSession = async (req: GpSessionRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const sessionToken = parseCookies(req.headers.cookie)[GP_SESSION_COOKIE];
    if (!sessionToken) {
      res.status(401).json({ success: false, message: 'No active session.' });
      return;
    }

    const decoded = jwt.verify(sessionToken, getSecret(), { audience: GP_SESSION_AUDIENCE }) as jwt.JwtPayload;

    const { data: application, error } = await supabase
      .from('gp_applications')
      .select('*, events:event_id(name, application_end_date)')
      .eq('id', decoded.sub)
      .is('deleted_at', null)
      .maybeSingle();

    let member: any = null;
    if (decoded.mid) {
      // Firm user session: the member must still be active and the token hash must match.
      const { data } = await supabase
        .from('gp_firm_members')
        .select('*')
        .eq('id', decoded.mid)
        .eq('application_id', decoded.sub)
        .is('removed_at', null)
        .maybeSingle();
      member = data;
    }

    const activeBinding = getSessionBinding(decoded.mid ? member : application);

    // Server-side session record: it must exist, belong to this application/member, not be revoked and not be expired.
    // Only the session's own lifetime is checked. The magic link that created it is never consulted again.
    // Cookies issued before gp_sessions existed carry no `jti` and stay valid until their own expiry.
    let sessionActive = true;
    if (decoded.jti) {
      const { data: record, error: recordError } = await supabase
        .from('gp_sessions')
        .select('*')
        .eq('id', decoded.jti)
        .maybeSingle();
      sessionActive = !recordError
        && !!record
        && record.application_id === decoded.sub
        && (record.member_id ?? null) === (decoded.mid ?? null)
        && !record.revoked_at
        && new Date(record.expires_at).getTime() > Date.now();
    }

    if (error || !sessionActive || !application || !activeBinding || activeBinding !== decoded.th) {
      clearGpSession(res);
      res.status(401).json({ success: false, message: 'Session is no longer valid.' });
      return;
    }

    req.gpApplication = application;
    req.gpMember = member;
    next();
  } catch {
    clearGpSession(res);
    res.status(401).json({ success: false, message: 'Session is invalid or has expired.' });
  }
};
