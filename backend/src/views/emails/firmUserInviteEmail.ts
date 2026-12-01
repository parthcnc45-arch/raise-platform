const escapeHtml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Email sent to a firm user (collaborator) with their own sign-in link.
export const getFirmUserInviteEmailTemplate = (
  firmName: string,
  eventName: string,
  magicLink: string,
  ownerName: string
) => {
  const firm = firmName?.trim() || 'your firm';
  const event = eventName?.trim() || 'the event';
  const inviter = ownerName?.trim() || 'A colleague';
  const expiry = /\/v1\.(\d{13})\.[0-9a-f]{64}$/.exec(magicLink);
  const linkValidity = expiry
    ? `This sign-in link can be used once and expires in 10 minutes (at ${new Date(Number(expiry[1])).toUTCString()}). You can request a new link from the GP portal after that.`
    : 'If this sign-in link expires, request a new link from the GP portal.';
  const subject = `You have been added to the ${firm} ${event} GP application`;

  const text = `Hello,

${inviter} added you as a firm user on the ${event} GP application for ${firm}. ${linkValidity}

Use the link below to open the shared application:

${magicLink}

If you were not expecting this email, you can ignore it. If you have any problems please contact us at community@raiseglobal.co.

The RAISE Team`;

  const safeLink = escapeHtml(magicLink);
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0; padding:0; background-color:#f4f5f7; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif; line-height:1.5;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
    <tr>
      <td align="center" style="padding:32px 16px;">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px; width:100%; background-color:#ffffff; border-radius:12px;">
          <tr>
            <td style="padding:40px;">
              <p style="margin:0 0 16px; font-size:16px; line-height:26px; color:#2d3748;">Hello,</p>
              <p style="margin:0 0 20px; font-size:16px; line-height:26px; color:#2d3748;">
                <strong>${escapeHtml(inviter)}</strong> added you as a firm user on the <strong>${escapeHtml(event)} GP application</strong> for <strong>${escapeHtml(firm)}</strong>. ${escapeHtml(linkValidity)}
              </p>
              <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:28px 0;">
                <tr>
                  <td align="center" style="background-color:#2d9ab7; border-radius:8px;">
                    <a href="${safeLink}" target="_blank" style="display:inline-block; padding:16px 40px; font-size:16px; font-weight:600; color:#ffffff; text-decoration:none; border-radius:8px;">
                      Open the application
                    </a>
                  </td>
                </tr>
              </table>
              <p style="margin:0 0 12px; font-size:13px; line-height:22px; color:#4a5568;">If the button doesn't work, copy and paste this link into your browser:</p>
              <p style="margin:0 0 24px; font-size:13px; line-height:22px; word-break:break-all;">
                <a href="${safeLink}" style="color:#2b6cb0;">${safeLink}</a>
              </p>
              <p style="margin:0 0 20px; font-size:14px; line-height:22px; color:#4a5568;">
                If you were not expecting this email, you can ignore it. If you have any problems please contact us at
                <a href="mailto:community@raiseglobal.co" style="color:#2b6cb0; text-decoration:none;">community@raiseglobal.co</a>.
              </p>
              <p style="margin:20px 0 0; font-size:16px; line-height:26px; color:#2d3748;">
                Warm regards,<br>
                <strong style="color:#1e3a5f;">The RAISE Team</strong>
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
};
