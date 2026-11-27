export type ApplicationEntryMode = "new" | "return";

type EmailRequest = {
  email: string;
  mode: ApplicationEntryMode;
  applicationId?: string;
};

const EMAIL_REQUEST_KEY = "raise_gp_email_request";
export const CHECK_EMAIL_PATH = "/gp-portal/check-email";

export function rememberEmailRequest(request: EmailRequest) {
  try {
    window.sessionStorage.setItem(EMAIL_REQUEST_KEY, JSON.stringify(request));
    return true;
  } catch {
    return false;
  }
}

export function getEmailRequestSnapshot() {
  try {
    return window.sessionStorage.getItem(EMAIL_REQUEST_KEY);
  } catch {
    return null;
  }
}

export function readEmailRequest(snapshot: string | null): EmailRequest | null {
  if (!snapshot) return null;

  try {
    const request = JSON.parse(snapshot);
    if (typeof request?.email === "string" && request.email.trim() && (request.mode === "new" || request.mode === "return")) {
      return {
        email: request.email,
        mode: request.mode,
        applicationId: typeof request.applicationId === "string" ? request.applicationId : undefined,
      };
    }
  } catch {
    // The page can also be opened directly without a completed request.
  }
  return null;
}
