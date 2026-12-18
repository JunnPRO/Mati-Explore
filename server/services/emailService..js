const nodemailer = require('nodemailer');

let transporter = null;

function getSmtpTransporter() {
  if (transporter) return transporter;
  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: Number(process.env.SMTP_PORT) === 465,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });
  }
  return transporter;
}

/**
 * Production-ready Email Delivery:
 * 1. Brevo HTTPS Transactional API (port 443 — works on Render Free, 300 free emails/day!)
 * 2. Nodemailer SMTP (optional for local/paid hosts)
 * 3. Clean console preview fallback (local development without credentials)
 */
async function sendEmail({ to, subject, text, html }) {
  const fromEmail = process.env.EMAIL_FROM || 'noreply@matiexplore.local';
  const fromName = process.env.EMAIL_FROM_NAME || 'MatiExplore Tourism';
  const safeHtml = html || `<div style="font-family:Segoe UI,Arial,sans-serif;line-height:1.6;color:#0F172A;">
    <h2 style="color:#0B1733;margin-bottom:8px;">MatiExplore — Mati City Tourism</h2>
    <p>${String(text || '').replace(/\n/g, '<br>')}</p>
    <hr style="border:none;border-top:1px solid #E2E8F0;margin:16px 0;" />
    <small style="color:#64748B;">Local Tourism Information and Reservation System • Mati City, Davao Oriental</small>
  </div>`;

  // 1. Brevo HTTPS API (recommended on Render Free where SMTP ports 25/465/587 are blocked)
  if (process.env.BREVO_API_KEY && process.env.EMAIL_FROM) {
    try {
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'accept': 'application/json',
          'api-key': process.env.BREVO_API_KEY.trim(),
          'content-type': 'application/json'
        },
        body: JSON.stringify({
          sender: { name: fromName, email: fromEmail },
          to: [{ email: to }],
          subject,
          textContent: text,
          htmlContent: safeHtml
        })
      });

      if (!response.ok) {
        const errBody = await response.text();
        console.warn(`[Brevo API Warning] Status ${response.status}:`, errBody);
        return { delivered: false, provider: 'brevo', error: errBody };
      }
      return { delivered: true, provider: 'brevo' };
    } catch (err) {
      console.warn(`[Brevo API Error] Could not reach Brevo for ${to}:`, err.message);
      return { delivered: false, provider: 'brevo', error: err.message };
    }
  }

  // 2. Standard SMTP (optional)
  const mailer = getSmtpTransporter();
  if (mailer) {
    try {
      await mailer.sendMail({ from: `"${fromName}" <${fromEmail}>`, to, subject, text, html: safeHtml });
      return { delivered: true, provider: 'smtp' };
    } catch (err) {
      console.warn(`[SMTP Warning] Could not send email to ${to}:`, err.message);
      return { delivered: false, provider: 'smtp', error: err.message };
    }
  }

  // 3. Local console preview fallback
  console.log(`[Email Preview] To: ${to} | Subject: ${subject} | Message: ${text}`);
  return { delivered: false, preview: true };
}

module.exports = { sendEmail };
