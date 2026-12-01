import crypto from 'crypto';
import 'dotenv/config';

const TOKEN_REGEX = /^(?:v1\.[0-9]{13}\.)?[0-9a-f]{64}$/;
// A magic link is valid for exactly 10 minutes after it is issued. The expiry is embedded in the token itself
// (and therefore covered by its hash), so it counts from issuance, not from when the email is opened or clicked.
// This is deliberately a fixed constant: the lifetime of the signed-in GP session is a separate setting
// (GP_SESSION_TTL_HOURS in gpSessionMiddleware.ts) and the two must never be coupled.
export const MAGIC_LINK_TTL_MS = 10 * 60 * 1000;
const ttlMs = MAGIC_LINK_TTL_MS;

// The database lookup authenticates the entire token, including its expiration.
export const hashMagicToken = (token: string): string =>
  crypto.createHash('sha256').update(token).digest('hex');

export const generateMagicToken = (): { token: string; hash: string } => {
  const token = `v1.${Date.now() + ttlMs}.${crypto.randomBytes(32).toString('hex')}`;
  return { token, hash: hashMagicToken(token) };
};

export const isValidMagicTokenFormat = (token: unknown): token is string =>
  typeof token === 'string' && TOKEN_REGEX.test(token);

export const magicLinkRemainingMs = (token: string, createdAt: string): number => {
  if (!isValidMagicTokenFormat(token)) return 0;
  // Legacy links did not record an issuance timestamp. Use the immutable creation date.
  const expiresAt = token.startsWith('v1.') ? Number(token.split('.')[1]) : Date.parse(createdAt) + ttlMs;
  return Number.isFinite(expiresAt) ? Math.max(0, expiresAt - Date.now()) : 0;
};

export const isMagicLinkExpired = (token: string, createdAt: string): boolean =>
  magicLinkRemainingMs(token, createdAt) === 0;

// The magic link is always built from the configured FRONTEND_URL.
// Request headers (Origin / Referer / Host) are never trusted for this.
export const getFrontendBaseUrl = (): string =>
  (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, '');

export const buildMagicLink = (token: string): string =>
  `${getFrontendBaseUrl()}/gp-portal/access/${token}`;

// Firm users (collaborators) open their own link on the invitation page instead of the sign-in page.
export const buildInvitationLink = (token: string): string =>
  `${getFrontendBaseUrl()}/gp-portal/invitation/${token}`;

// Constant-time string comparison (used for email matching).
export const safeEqual = (a: string, b: string): boolean => {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
};
