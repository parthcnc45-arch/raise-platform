export type ApplicationEntryMode = "new" | "return";

type EmailRequest = {
  email: string;
  mode: ApplicationEntryMode;
  applicationId?: string;
};

const EMAIL_REQUEST_KEY = "raise_gp_email_request";
export const CHECK_EMAIL_PATH = "/gp-portal/check-email";

// The access-link endpoint returns these statuses for both initial sends and resends.
export function getDeliveryFailure(status: number) {
  if (status === 429) {
    return {
      kind: "warning" as const,
      title: "Too many link requests",
      message: "For security, further requests are temporarily restricted. Retry later.",
    };
  }
  if (status === 502) {
    return {
      kind: "error" as const,
      title: "Email delivery failed",
      message: "The email provider could not complete the request. Your request is not confirmed; retry the email request when service is restored.",
    };
  }
  return null;
}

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
