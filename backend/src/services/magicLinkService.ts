import crypto from 'crypto';
import 'dotenv/config';

const TOKEN_REGEX = /^(?:v1\.[0-9]{13}\.)?[0-9a-f]{64}$/;
const configuredHours = Number(process.env.GP_MAGIC_LINK_TTL_HOURS || 24);
const ttlMs = Math.round(configuredHours * 3_600_000);
if (!Number.isSafeInteger(ttlMs) || ttlMs <= 0 || Date.now() + ttlMs >= 1e13) {
  throw new Error('GP_MAGIC_LINK_TTL_HOURS must be a positive duration within the supported timestamp range.');
}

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

export const canResendMagicLink = (link: string, createdAt: string): boolean => {
  const token = URL.canParse(link) ? new URL(link).pathname.split('/').pop() : undefined;
  if (!token) return false;
  const remaining = magicLinkRemainingMs(token, createdAt);
  return remaining > 0 && remaining <= ttlMs;
};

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
