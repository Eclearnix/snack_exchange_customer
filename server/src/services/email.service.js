import nodemailer from 'nodemailer';
import { env } from '../config/env.js';

let cachedTransporter = null;

export const isSmtpConfigured = () => Boolean(env.gmailUser && env.gmailAppPassword);

const getTransporter = () => {
  if (!isSmtpConfigured()) {
    return null;
  }

  if (!cachedTransporter) {
    cachedTransporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpPort === 465,
      auth: {
        user: env.gmailUser,
        pass: env.gmailAppPassword,
      },
    });
  }
  return cachedTransporter;
};

/**
 * Send a Shop Owner invitation email via Gmail SMTP.
 */
export const sendOwnerInviteEmail = async ({
  toEmail,
  inviteeName,
  inviterName,
  inviterEmail,
  inviteLink,
}) => {
  const transporter = getTransporter();
  if (!transporter) {
    const errorMsg =
      'Gmail SMTP credentials are not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD in server/.env and restart the backend server.';
    console.warn(`[EMAIL] Skipped invite email to ${toEmail}: ${errorMsg}`);
    return {
      sent: false,
      error: errorMsg,
    };
  }

  const greetingName = inviteeName ? ` ${inviteeName}` : '';
  const subject = 'Invitation to Join Snack Exchange as a Shop Owner';
  const text = `Hi${greetingName},\n\n${inviterName} (${inviterEmail}) invited you to join the Snack Exchange Shop Owner Portal.\n\nAccept your invitation here:\n${inviteLink}\n\nAfter accepting, you can sign in at ${env.ownerPortalUrl}/login with ${toEmail}.`;
  const html = `
    <div style="font-family: Inter, Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; background: #F8F7FC; border-radius: 16px; border: 1px solid #E5E7EB;">
      <div style="background: #6D3FE0; color: #FFFFFF; padding: 18px 22px; border-radius: 12px;">
        <h2 style="margin: 0; font-size: 20px;">Snack Exchange — Shop Owner Invite</h2>
      </div>
      <div style="background: #FFFFFF; padding: 22px; border-radius: 12px; margin-top: 16px; border: 1px solid #E5E7EB; color: #1E1B4B;">
        <p style="margin-top: 0;">Hi${greetingName},</p>
        <p><strong>${inviterName}</strong> (${inviterEmail}) has invited you to join the <strong>Snack Exchange Shop Owner Portal</strong>.</p>
        <p>Click the button below to accept your invitation and activate your Gmail for Shop Owner login:</p>
        <p style="margin: 24px 0; text-align: center;">
          <a href="${inviteLink}" style="display: inline-block; background: #6D3FE0; color: #FFFFFF; text-decoration: none; font-weight: 700; padding: 12px 24px; border-radius: 10px;">
            Accept Shop Owner Invitation
          </a>
        </p>
        <p style="font-size: 12px; color: #6B7280;">If the button doesn't work, copy and paste this link:<br/>${inviteLink}</p>
      </div>
    </div>
  `;

  try {
    await transporter.verify();
    const info = await transporter.sendMail({
      from: `"Snack Exchange" <${env.gmailUser}>`,
      replyTo: inviterEmail || env.gmailUser,
      to: toEmail,
      subject,
      text,
      html,
    });
    console.log(`[EMAIL] Invite email sent to ${toEmail} (messageId=${info.messageId})`);
    return { sent: true, error: '', messageId: info.messageId };
  } catch (err) {
    const errorMsg = err.message || 'Failed to deliver email via Gmail SMTP';
    console.error(`[EMAIL] Failed to send invite email to ${toEmail}:`, errorMsg);
    return {
      sent: false,
      error: errorMsg,
    };
  }
};
