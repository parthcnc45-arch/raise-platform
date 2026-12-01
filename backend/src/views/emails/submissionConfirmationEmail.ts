const escapeHtml = (value: string): string =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Email sent when a GP application has been submitted. It confirms receipt only; it never implies qualification.
export const getSubmissionConfirmationEmailTemplate = (
  firstName: string,
  eventName: string,
  reference: string
) => {
  const name = firstName?.trim() || 'there';
  const event = eventName?.trim() || 'the event';
  const subject = `Your ${event} GP application was received`;

  const text = `Hello ${name},

RAISE has received your ${event} GP application for review. This does not mean you have been qualified or selected.

Application reference: ${reference}

What happens next:
1. RAISE reviews your application. Qualification is controlled by the RAISE team.
2. Publication is separate. If eligible and opted in, RAISE may publish the profile to the LP Portal.

Thank you for being part of the RAISE Community.

Warm regards,
The RAISE Team`;

  const html = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0; padding:24px; background:#f4f6f8; font-family:Arial, Helvetica, sans-serif; color:#2d3748;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px; margin:0 auto; background:#ffffff; border-radius:8px; overflow:hidden;">
    <tr><td style="background:#1b365d; padding:20px 28px; color:#ffffff; font-size:20px; font-weight:bold;">RAISE</td></tr>
    <tr><td style="padding:28px; font-size:14px; line-height:22px;">
      <p style="margin:0 0 14px;">Hello ${escapeHtml(name)},</p>
      <p style="margin:0 0 14px;">RAISE has received your <strong>${escapeHtml(event)}</strong> GP application for review. This does not mean you have been qualified or selected.</p>
      <p style="margin:0 0 18px; padding:12px 14px; background:#ebf6f8; border:1px solid #cfe3e8; border-radius:6px;">Application reference: <strong>${escapeHtml(reference)}</strong></p>
      <p style="margin:0 0 6px;"><strong>What happens next</strong></p>
      <ol style="margin:0 0 18px; padding-left:20px;">
        <li>RAISE reviews your application. Qualification is controlled by the RAISE team.</li>
        <li>Publication is separate. If eligible and opted in, RAISE may publish the profile to the LP Portal.</li>
      </ol>
      <p style="margin:0 0 4px;">Thank you for being part of the RAISE Community.</p>
      <p style="margin:0;">Warm regards,<br><strong>The RAISE Team</strong></p>
    </td></tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
};
