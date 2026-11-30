import { apiClient } from "@/utils/apiClient";
import type { GPApplication } from "./types";

export type InvitationDetails = { firmName?: string; eventName?: string | null };

export type AccessResult =
  | { ok: true; application: GPApplication; returning: boolean; expiresInMs?: number }
  | { ok: false; status: number; message: string; code?: string; invitation?: InvitationDetails };

// Code returned when a firm user opens their invitation link for the first time
// and must confirm the email address before a session is created.
export const INVITATION_VERIFICATION_REQUIRED = "INVITATION_VERIFICATION_REQUIRED";

export async function verifyApplicationLink(token: string, signal: AbortSignal): Promise<AccessResult> {
  const checkSession = () => apiClient("/gp-applications/session/check", {
    method: "POST",
    body: JSON.stringify({ token }),
    signal,
  });

  let response = await checkSession();
  let returning = true;
  if (response.status === 401 || response.status === 403) {
    response = await apiClient(`/gp-applications/view/${encodeURIComponent(token)}`, { method: "POST", signal });
    if (response.ok) {
      const verification = await response.json();
      if (verification.requiresEmail) {
        return { ok: false, status: 200, code: INVITATION_VERIFICATION_REQUIRED, invitation: verification.data, message: "Confirm your email address to open this invitation." };
      }
      returning = verification.returning === true;
      response = await checkSession();
      if (response.status === 401) {
        return { ok: false, status: 401, message: "Your session could not be opened. Allow cookies for this site and try again." };
      }
    }
  }
  const data = await response.json().catch(() => null);
  if (response.ok && data?.success && data.data) {
    return { ok: true, application: data.data, returning, expiresInMs: data.expiresInMs };
  }
  return { ok: false, status: response.status, code: data?.code, message: data?.message || "We could not verify your link. Please try again." };
}

// A firm user confirms the email address the invitation was sent to. On success a session is created.
export async function verifyInvitation(token: string, email: string, signal: AbortSignal): Promise<AccessResult> {
  const response = await apiClient(`/gp-applications/view/${encodeURIComponent(token)}`, {
    method: "POST",
    body: JSON.stringify({ email }),
    signal,
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.success || body.requiresEmail) {
    return { ok: false, status: response.status, code: body?.code, message: body?.message || "We could not verify your invitation. Please try again." };
  }
  return verifyApplicationLink(token, signal);
}
