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

const sendEmail = async ({ toEmail, replyTo, subject, text, html, contextLabel }) => {
  const transporter = getTransporter();
  if (!transporter) {
    const errorMsg =
      'Gmail SMTP credentials are not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD in server/.env and restart the backend server.';
    console.warn(`[EMAIL] Skipped ${contextLabel} to ${toEmail}: ${errorMsg}`);
    return {
      sent: false,
      error: errorMsg,
    };
  }

  try {
    await transporter.verify();
    const info = await transporter.sendMail({
      from: `"Snack Exchange" <${env.gmailUser}>`,
      replyTo: replyTo || env.gmailUser,
      to: toEmail,
      subject,
      text,
      html,
    });
    console.log(`[EMAIL] ${contextLabel} sent to ${toEmail} (messageId=${info.messageId})`);
    return { sent: true, error: '', messageId: info.messageId };
  } catch (err) {
    const errorMsg = err.message || 'Failed to deliver email via Gmail SMTP';
    console.error(`[EMAIL] Failed to send ${contextLabel} to ${toEmail}:`, errorMsg);
    return {
      sent: false,
      error: errorMsg,
    };
  }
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

  return sendEmail({
    toEmail,
    replyTo: inviterEmail || env.gmailUser,
    subject,
    text,
    html,
    contextLabel: 'invite email',
  });
};

/**
 * Send a 6-digit password reset verification code via Gmail SMTP.
 */
export const sendPasswordResetEmail = async ({
  toEmail,
  name,
  otpCode,
  expiresMinutes = 15,
}) => {
  const greetingName = name ? ` ${name}` : '';
  const subject = 'Snack Exchange — Password Reset Code';
  const text = `Hi${greetingName},\n\nUse this 6-digit verification code to reset your Snack Exchange password:\n\n${otpCode}\n\nThis code expires in ${expiresMinutes} minutes. If you did not request a password reset, you can safely ignore this email.`;
  const html = `
    <div style="font-family: Inter, Arial, sans-serif; max-width: 540px; margin: 0 auto; padding: 24px; background: #F8F7FC; border-radius: 16px; border: 1px solid #E5E7EB;">
      <div style="background: #6D3FE0; color: #FFFFFF; padding: 18px 22px; border-radius: 12px;">
        <h2 style="margin: 0; font-size: 20px;">Snack Exchange — Password Reset</h2>
      </div>
      <div style="background: #FFFFFF; padding: 24px; border-radius: 12px; margin-top: 16px; border: 1px solid #E5E7EB; color: #1E1B4B;">
        <p style="margin-top: 0;">Hi${greetingName},</p>
        <p>We received a request to reset the password for your Snack Exchange account (<strong>${toEmail}</strong>).</p>
        <p style="margin-bottom: 12px;">Enter this 6-digit verification code to continue:</p>
        <div style="margin: 20px 0; padding: 16px; background: #F3EEFF; border: 1px dashed #6D3FE0; border-radius: 12px; text-align: center;">
          <span style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #5B2BD6; font-family: monospace;">${otpCode}</span>
        </div>
        <p style="font-size: 13px; color: #4B5563;">This code will expire in <strong>${expiresMinutes} minutes</strong>.</p>
        <p style="font-size: 12px; color: #6B7280; margin-bottom: 0;">If you did not request a password reset, no action is needed and your password remains unchanged.</p>
      </div>
    </div>
  `;

  return sendEmail({
    toEmail,
    subject,
    text,
    html,
    contextLabel: 'password reset email',
  });
};
