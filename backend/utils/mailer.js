const nodemailer = require('nodemailer');

const smtpPort = Number(process.env.SMTP_PORT) || 587;
const smtpUser = (process.env.SMTP_USER || '').trim();
const smtpPass = (process.env.SMTP_PASS || '').replace(/\s+/g, '');

const transporter = nodemailer.createTransport({
  host: (process.env.SMTP_HOST || '').trim(),
  port: smtpPort,
  secure: smtpPort === 465,
  auth: {
    user: smtpUser,
    pass: smtpPass,
  },
  dnsTimeout: 5000,
});

async function sendMail({ to, subject, html, text }) {
  try {
    return await transporter.sendMail({
      from: (process.env.FROM_EMAIL || smtpUser).trim(),
      to,
      subject,
      ...(html ? { html } : {}),
      ...(text ? { text } : {}),
    });
  } catch (err) {
    if (err.code === 'EAUTH' || err.responseCode === 535) {
      throw new Error(
        'SMTP authentication failed (535). Check SMTP_USER and use a valid 16-character Google App Password in backend/.env, then restart the backend.'
      );
    }
    throw err;
  }
}

module.exports = { sendMail };
