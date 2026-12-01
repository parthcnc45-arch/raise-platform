import { apiClient } from "@/utils/apiClient";
import type { GPApplication } from "./types";

export type InvitationDetails = { firmName?: string; eventName?: string | null };

export type AccessResult =
  | { ok: true; application: GPApplication; returning: boolean; expiresInMs?: number }
  | { ok: false; status: number; message: string; code?: string; invitation?: InvitationDetails };

// Result of the read-only link check. Nothing is consumed by it.
export type LinkStatus =
  | { ok: true; kind: "owner" | "member"; requiresEmail: boolean; invitation?: InvitationDetails }
  | { ok: false; status: number; message: string; code?: string };

// Code returned when a firm user opens their invitation link for the first time
// and must confirm the email address before a session is created.
export const INVITATION_VERIFICATION_REQUIRED = "INVITATION_VERIFICATION_REQUIRED";

// Code returned when a single-use link has already been redeemed.
export const MAGIC_LINK_USED = "MAGIC_LINK_USED";

const failure = async (response: Response): Promise<AccessResult & { ok: false }> => {
  const data = await response.json().catch(() => null);
  return { ok: false, status: response.status, code: data?.code, message: data?.message || "We could not verify your link. Please try again." };
};

// Loads the signed-in application from the session cookie. Portal pages use this, never the link.
export async function loadPortalSession(signal: AbortSignal): Promise<AccessResult> {
  const response = await apiClient("/gp-applications/session", { signal });
  const data = await response.json().catch(() => null);
  if (response.ok && data?.success && data.data) {
    return { ok: true, application: data.data, returning: true };
  }
  return { ok: false, status: response.status, code: data?.code, message: data?.message || "Your session is no longer valid. Please request a new sign-in link." };
}

// Does the current browser session already belong to this link? Read-only: the link is not consumed.
export async function checkLinkSession(token: string, signal: AbortSignal): Promise<AccessResult> {
  const response = await apiClient("/gp-applications/session/check", {
    method: "POST",
    body: JSON.stringify({ token }),
    signal,
  });
  const data = await response.json().catch(() => null);
  if (response.ok && data?.success && data.data) {
    return { ok: true, application: data.data, returning: true, expiresInMs: data.expiresInMs };
  }
  return { ok: false, status: response.status, code: data?.code, message: data?.message || "We could not verify your link. Please try again." };
}

// Read-only check of a link (valid, expired, already used, unknown). Safe for pages that scanners may open.
export async function inspectApplicationLink(token: string, signal: AbortSignal): Promise<LinkStatus> {
  const response = await apiClient(`/gp-applications/view/${encodeURIComponent(token)}/status`, { method: "POST", signal });
  const data = await response.json().catch(() => null);
  if (response.ok && data?.success) {
    return { ok: true, kind: data.kind === "member" ? "member" : "owner", requiresEmail: data.requiresEmail === true, invitation: data.data };
  }
  return { ok: false, status: response.status, code: data?.code, message: data?.message || "We could not verify your link. Please try again." };
}

// Redeems the single-use link after the person confirmed. On success the session cookie is set and the
// link can never be used again. A firm user's first use also needs the invited email address.
export async function redeemApplicationLink(token: string, signal: AbortSignal, email?: string): Promise<AccessResult> {
  const response = await apiClient(`/gp-applications/view/${encodeURIComponent(token)}`, {
    method: "POST",
    body: email === undefined ? undefined : JSON.stringify({ email }),
    signal,
  });
  if (!response.ok) return failure(response);

  const verification = await response.json().catch(() => null);
  if (verification?.requiresEmail) {
    return { ok: false, status: 200, code: INVITATION_VERIFICATION_REQUIRED, invitation: verification.data, message: "Confirm your email address to open this invitation." };
  }

  const session = await loadPortalSession(signal);
  if (!session.ok && session.status === 401) {
    return { ok: false, status: 401, message: "Your session could not be opened. Allow cookies for this site and try again." };
  }
  return session.ok ? { ...session, returning: verification?.returning === true } : session;
}

// Signing in starts by itself when the page opens. React (development StrictMode) can run an effect twice, and a
// single-use link must be redeemed exactly once, so the page shares one in-flight redemption per link and attempt.
const redemptions = new Map<string, Promise<AccessResult>>();
export function redeemApplicationLinkOnce(token: string, attempt: number, email?: string): Promise<AccessResult> {
  const key = `${token}:${attempt}:${email ?? ""}`;
  let pending = redemptions.get(key);
  if (!pending) {
    pending = redeemApplicationLink(token, new AbortController().signal, email).finally(() => {
      setTimeout(() => redemptions.delete(key), 10_000);
    });
    redemptions.set(key, pending);
  }
  return pending;
}
