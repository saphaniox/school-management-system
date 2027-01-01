import nodemailer from 'nodemailer';
import { createHash } from 'node:crypto';
import { emailConfig, env } from '../config/env.js';
import { getPlatformEmailSelection } from '../models/platform-email-settings.model.js';
import type { ActiveEmailProvider, PlatformEmailSelection } from '../models/platform-email-settings.model.js';
import { HttpError } from '../utils/http-error.js';
import { recordEmailFailure, recordEmailSubmission } from '../models/email-delivery.model.js';

type EmailMessage = { to: string; subject: string; html: string; text: string; preview: string };
type Person = { email: string; fullName: string; schoolName?: string };

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);

function renderEmail(message: EmailMessage) {
  const logoUrl = `${env.CLIENT_URL}/saptech-logo.png`;
  const safePreview = escapeHtml(message.preview);
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="color-scheme" content="light">
    <title>${escapeHtml(message.subject)}</title>
    <style>
      @media only screen and (max-width: 600px) {
        .email-outer { padding: 16px 8px !important; }
        .email-header, .email-content, .email-footer { padding-left: 20px !important; padding-right: 20px !important; }
        .email-header { padding-top: 18px !important; padding-bottom: 18px !important; }
        .email-content { padding-top: 24px !important; padding-bottom: 24px !important; }
        .email-title { font-size: 21px !important; line-height: 1.35 !important; }
        .email-cta { box-sizing: border-box !important; max-width: 100% !important; }
      }
    </style>
  </head>
  <body style="margin:0;padding:0;width:100%;background:#f3f4f6;color:#17191d;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0">${safePreview}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;background:#f3f4f6;">
      <tr><td align="center" class="email-outer" style="padding:32px 12px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px;background:#fff;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
          <tr><td class="email-header" style="padding:22px 28px;border-bottom:1px solid #e5e7eb;">
            <table role="presentation" cellspacing="0" cellpadding="0"><tr>
              <td width="42"><img src="${escapeHtml(logoUrl)}" width="38" height="38" alt="Saptech" style="display:block;width:38px;height:38px;object-fit:contain;"></td>
              <td style="padding-left:10px;font-size:19px;font-weight:700;letter-spacing:-.3px;color:#17191d;">Saptech</td>
            </tr></table>
          </td></tr>
          <tr><td class="email-content" style="padding:30px 28px;overflow-wrap:anywhere;word-break:break-word;">${message.html}</td></tr>
          <tr><td class="email-footer" style="padding:18px 28px;background:#f9fafb;border-top:1px solid #e5e7eb;color:#6b7280;font-size:12px;line-height:1.6;overflow-wrap:anywhere;word-break:break-word;">
            Saptech School Management<br>
            <a href="${escapeHtml(env.CLIENT_URL)}" style="color:#6b7280;">${escapeHtml(new URL(env.CLIENT_URL).host)}</a><br>
            This is an account notification. Saptech will never ask you to send your password by email.
          </td></tr>
        </table>
        <p style="margin:14px 0 0;color:#9ca3af;font-size:11px;">&copy; ${new Date().getFullYear()} Saptech</p>
      </td></tr>
    </table>
  </body>
</html>`;
}

function actionEmail(input: {
  subject: string;
  preview: string;
  greeting: string;
  paragraphs: string[];
  buttonLabel?: string;
  buttonUrl?: string;
  detail?: string;
  footer?: string;
}): EmailMessage['html'] {
  const greeting = escapeHtml(input.greeting);
  const paragraphs = input.paragraphs.map((p) => `<p style="margin:0 0 16px;color:#4b5563;font-size:15px;line-height:1.7;overflow-wrap:anywhere;word-break:break-word;">${escapeHtml(p)}</p>`).join('');
  const button = input.buttonLabel && input.buttonUrl
    ? `<p style="margin:26px 0"><a class="email-cta" href="${escapeHtml(input.buttonUrl)}" style="display:inline-block;max-width:100%;box-sizing:border-box;border-radius:6px;background:#dc1f2d;padding:13px 20px;color:#fff;text-decoration:none;font-size:14px;font-weight:700;overflow-wrap:anywhere;">${escapeHtml(input.buttonLabel)}</a></p><p style="margin:0 0 18px;color:#6b7280;font-size:12px;line-height:1.6;overflow-wrap:anywhere;word-break:break-word;">If the button does not open, copy this link into your browser:<br><a href="${escapeHtml(input.buttonUrl)}" style="color:#b91c1c;word-break:break-all;overflow-wrap:anywhere;">${escapeHtml(input.buttonUrl)}</a></p>`
    : '';
  const detail = input.detail ? `<div style="margin:22px 0;padding:14px 16px;border-left:3px solid #dc1f2d;background:#f9fafb;color:#374151;font-size:14px;line-height:1.6;white-space:pre-line">${escapeHtml(input.detail)}</div>` : '';
  const footer = input.footer ? `<p style="margin:22px 0 0;color:#6b7280;font-size:13px;line-height:1.6;overflow-wrap:anywhere;word-break:break-word;">${escapeHtml(input.footer)}</p>` : '';
  return `<h1 class="email-title" style="margin:0 0 20px;color:#17191d;font-size:24px;line-height:1.3;overflow-wrap:anywhere;word-break:break-word;">${greeting}</h1>${paragraphs}${button}${detail}${footer}`;
}

function message(subject: string, preview: string, html: string, textLines: string[], to: string): EmailMessage {
  return { to, subject, preview, html, text: textLines.join('\n\n') };
}

function invitationEmail(input: Person & { schoolCode: string; url: string }): EmailMessage {
  const subject = 'Invitation to join your school on Saptech';
  const preview = `${input.fullName}, your school account is ready to set up.`;
  return message(subject, preview, actionEmail({
    subject, preview, greeting: `Hello ${input.fullName},`,
    paragraphs: [`You have been invited to join ${input.schoolName || 'your school'} on Saptech. Set a password to activate your staff account.`, 'This invitation link is personal and can be used once. It expires in 48 hours.'],
    buttonLabel: 'Set up my account', buttonUrl: input.url,
    detail: `School sign-in code: ${input.schoolCode}`,
    footer: 'If you were not expecting this invitation, you can ignore this email. No account will be activated unless the link is used.',
  }), [`Hello ${input.fullName},`, `You have been invited to join ${input.schoolName || 'your school'} on Saptech.`, `Set up your account: ${input.url}`, `School sign-in code: ${input.schoolCode}`, 'This one-time invitation expires in 48 hours. If you were not expecting it, ignore this email.'], input.email);
}

function passwordResetEmail(input: Person & { schoolCode: string; url: string }): EmailMessage {
  const subject = 'Reset your Saptech password';
  const preview = 'Use your one-time link to choose a new password.';
  return message(subject, preview, actionEmail({
    subject, preview, greeting: `Hello ${input.fullName},`,
    paragraphs: ['We received a request to reset the password for your Saptech account. Use the button below to choose a new password.', 'For your security, this one-time link expires in 30 minutes.'],
    buttonLabel: 'Reset password', buttonUrl: input.url,
    detail: `School sign-in code: ${input.schoolCode}`,
    footer: 'If you did not request a password reset, you can ignore this email. Your current password will remain unchanged.',
  }), [`Hello ${input.fullName},`, 'We received a request to reset your Saptech password.', `Reset your password: ${input.url}`, `School sign-in code: ${input.schoolCode}`, 'This one-time link expires in 30 minutes. If you did not request it, ignore this email.'], input.email);
}

function welcomeEmail(input: Person & { schoolCode: string; url: string }): EmailMessage {
  const subject = 'Welcome to Saptech';
  const preview = 'Your school workspace is ready.';
  return message(subject, preview, actionEmail({
    subject, preview, greeting: `Welcome, ${input.fullName}.`,
    paragraphs: [`${input.schoolName || 'Your school'} now has a Saptech workspace for student records, attendance, classes, exams, staff, and fees.`, 'You can sign in and start setting up your school records whenever you are ready.'],
    buttonLabel: 'Open Saptech', buttonUrl: input.url,
    detail: `School sign-in code: ${input.schoolCode}`,
    footer: 'Keep your school code somewhere staff can access it. Each staff member should use their own account.',
  }), [`Welcome, ${input.fullName}.`, `${input.schoolName || 'Your school'} now has a Saptech workspace.`, `Open Saptech: ${input.url}`, `School sign-in code: ${input.schoolCode}`, 'Keep your school code available for staff sign-in.'], input.email);
}

function accountReadyEmail(input: Person & { schoolCode: string; url: string }): EmailMessage {
  const subject = 'Your Saptech staff account is active';
  const preview = 'Your invitation was accepted and you can sign in now.';
  return message(subject, preview, actionEmail({
    subject, preview, greeting: `Hello ${input.fullName},`,
    paragraphs: [`Your staff account${input.schoolName ? ` at ${input.schoolName}` : ''} is active. Sign in with the email address where you received this message and the password you just created.`, 'Your school administrator can help if you need access to a different part of the system.'],
    buttonLabel: 'Sign in to Saptech', buttonUrl: input.url,
    detail: `School sign-in code: ${input.schoolCode}`,
  }), [`Hello ${input.fullName},`, 'Your staff account is active.', `Sign in: ${input.url}`, `School sign-in code: ${input.schoolCode}`], input.email);
}

function passwordChangedEmail(input: Person & { url: string }): EmailMessage {
  const subject = 'Your Saptech password was changed';
  const preview = 'A password change was completed for your account.';
  return message(subject, preview, actionEmail({
    subject, preview, greeting: `Hello ${input.fullName},`,
    paragraphs: ['The password for your Saptech account was changed successfully.'],
    buttonLabel: 'Open Saptech', buttonUrl: input.url,
    footer: 'If you did not make this change, contact your school administrator as soon as possible.',
  }), [`Hello ${input.fullName},`, 'The password for your Saptech account was changed successfully.', `Open Saptech: ${input.url}`, 'If you did not make this change, contact your school administrator.'], input.email);
}

function studentPortalInvitationEmail(input: Person & { studentName: string; schoolCode: string; url: string; role: 'parent' | 'student'; relationship?: string | null }): EmailMessage {
  const subject = input.role === 'parent' ? 'Family access to Saptech' : 'Your student account on Saptech';
  const preview = `Set up secure access to ${input.studentName}'s school information.`;
  const relationship = input.relationship ? ` Your relationship is recorded as ${input.relationship}.` : '';
  return message(subject, preview, actionEmail({
    subject,
    preview,
    greeting: `Hello ${input.fullName},`,
    paragraphs: [`${input.role === 'parent' ? 'The school has invited you to view' : 'Your school has prepared access to'} ${input.studentName}'s school information in Saptech.${relationship}`, 'Create a password to view the records shared with this account. This invitation expires in 48 hours and can be used once.'],
    buttonLabel: 'Set up portal access',
    buttonUrl: input.url,
    detail: `School sign-in code: ${input.schoolCode}`,
    footer: 'If you were not expecting this message, contact the school before using the link.',
  }), [`Hello ${input.fullName},`, `You have been invited to access ${input.studentName}'s school information on Saptech.`, `Set up portal access: ${input.url}`, `School sign-in code: ${input.schoolCode}`, 'This one-time invitation expires in 48 hours.'], input.email);
}

function senderEmail() {
  if (!emailConfig.from) throw new HttpError(503, 'Email is not configured. Set EMAIL_FROM and a supported email provider.');
  const match = emailConfig.from.match(/^\s*(.*?)\s*<([^<>]+)>\s*$/);
  const email = match?.[2] ?? emailConfig.from.trim();
  const name = match?.[1]?.replace(/^"|"$/g, '') || 'Saptech';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(503, 'EMAIL_FROM must be an email address or a display name and email address.');
  return { name, email };
}

async function sendThroughProvider(provider: ActiveEmailProvider, email: EmailMessage) {
  const sender = senderEmail();
  if (provider === 'smtp') {
    const transport = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE === 'true',
      ...(env.SMTP_USER && env.SMTP_PASSWORD ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } } : {}),
    });
    const result = await transport.sendMail({ from: emailConfig.from, to: email.to, ...(env.EMAIL_REPLY_TO ? { replyTo: env.EMAIL_REPLY_TO } : {}), subject: email.subject, text: email.text, html: renderEmail(email) });
    return result.messageId || `smtp-${createHash('sha256').update(`${email.to}:${Date.now()}`).digest('hex')}`;
  }
  const isResend = provider === 'resend';
  const response = await fetch(isResend ? 'https://api.resend.com/emails' : 'https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      ...(isResend ? { authorization: `Bearer ${env.RESEND_API_KEY}` } : { 'api-key': env.BREVO_API_KEY! }),
    },
    body: JSON.stringify(isResend ? {
      from: `${sender.name} <${sender.email}>`, to: [email.to], subject: email.subject, html: renderEmail(email), text: email.text,
      ...(env.EMAIL_REPLY_TO ? { reply_to: env.EMAIL_REPLY_TO } : {}),
    } : {
      sender, to: [{ email: email.to }], subject: email.subject, htmlContent: renderEmail(email), textContent: email.text,
      ...(env.EMAIL_REPLY_TO ? { replyTo: { email: env.EMAIL_REPLY_TO } } : {}),
    }),
  });
  if (!response.ok) {
    const providerName = isResend ? 'Resend' : 'Brevo';
    throw new Error(`${providerName} rejected the email request (${response.status}).`);
  }
  const result: unknown = await response.json();
  const messageId = isResend
    ? (typeof result === 'object' && result !== null && 'id' in result && typeof result.id === 'string' ? result.id : null)
    : (typeof result === 'object' && result !== null && 'messageId' in result && typeof result.messageId === 'string' ? result.messageId : null);
  if (!messageId) throw new Error(`${isResend ? 'Resend' : 'Brevo'} did not return a message ID.`);
  return messageId;
}

async function emailSelection(): Promise<PlatformEmailSelection> {
  return await getPlatformEmailSelection() ?? {
    primary_provider: emailConfig.defaults.primary,
    fallback_provider: emailConfig.defaults.fallback,
  };
}

export async function isEmailDeliveryConfigured() {
  const selection = await emailSelection();
  return selection.primary_provider !== 'disabled'
    && emailConfig.configuredProviders[selection.primary_provider];
}

async function sendEmail(email: EmailMessage) {
  const selection = await emailSelection();
  if (selection.primary_provider === 'disabled') {
    throw new HttpError(503, 'Email delivery is disabled. A superadmin can select a provider in the platform dashboard.');
  }
  if (!emailConfig.configuredProviders[selection.primary_provider]) {
    throw new HttpError(503, `${selection.primary_provider} is not configured on the backend.`);
  }
  let acceptedBy: ActiveEmailProvider;
  let messageId: string;
  const recipientHash = createHash('sha256').update(email.to.trim().toLowerCase()).digest('hex');
  try {
    messageId = await sendThroughProvider(selection.primary_provider, email);
    acceptedBy = selection.primary_provider;
  } catch (primaryError) {
    try { await recordEmailFailure(selection.primary_provider, recipientHash); }
    catch (error) { console.error('Failed email activity could not be recorded.', error); }
    if (!selection.fallback_provider || !emailConfig.configuredProviders[selection.fallback_provider]) throw primaryError;
    try {
      messageId = await sendThroughProvider(selection.fallback_provider, email);
    } catch (fallbackError) {
      try { await recordEmailFailure(selection.fallback_provider, recipientHash); }
      catch (error) { console.error('Failed email activity could not be recorded.', error); }
      throw fallbackError;
    }
    acceptedBy = selection.fallback_provider;
  }
  try {
    await recordEmailSubmission(acceptedBy, messageId, recipientHash);
  } catch (error) {
    console.error('Email was accepted, but its delivery tracking record could not be saved.', error);
  }
}

async function sendOptionalEmail(email: EmailMessage) {
  try {
    if (!await isEmailDeliveryConfigured()) return;
    await sendEmail(email);
  } catch {
    console.error(`Failed to send a Saptech ${email.subject.toLowerCase()} email.`);
  }
}

export async function sendStaffInvitation(input: Person & { schoolCode: string; token: string }) {
  const url = `${env.CLIENT_URL}/#/accept-invitation?school_code=${encodeURIComponent(input.schoolCode)}&token=${encodeURIComponent(input.token)}`;
  await sendEmail(invitationEmail({ ...input, url }));
}

export async function sendSchoolPasswordReset(input: Person & { schoolCode: string; token: string }) {
  const url = `${env.CLIENT_URL}/#/reset-password?school_code=${encodeURIComponent(input.schoolCode)}&token=${encodeURIComponent(input.token)}`;
  await sendEmail(passwordResetEmail({ ...input, url }));
}

export async function sendSchoolWelcome(input: Person & { schoolCode: string }) {
  await sendOptionalEmail(welcomeEmail({ ...input, url: env.CLIENT_URL }));
}

export async function sendInvitationAccepted(input: Person & { schoolCode: string }) {
  await sendOptionalEmail(accountReadyEmail({ ...input, url: env.CLIENT_URL }));
}

export async function sendPasswordChanged(input: Person) {
  await sendOptionalEmail(passwordChangedEmail({ ...input, url: env.CLIENT_URL }));
}

export async function sendStudentPortalInvitation(input: Person & { studentName: string; schoolCode: string; token: string; role: 'parent' | 'student'; relationship?: string | null }) {
  const url = `${env.CLIENT_URL}/#/accept-portal-invitation?school_code=${encodeURIComponent(input.schoolCode)}&token=${encodeURIComponent(input.token)}`;
  await sendEmail(studentPortalInvitationEmail({ ...input, url }));
}

export async function sendAttendanceNotice(input: Person & { studentName: string; schoolName: string; date: string; status: 'absent' | 'late' }) {
  const statusLabel = input.status === 'absent' ? 'marked absent' : 'marked late';
  const subject = `Attendance update for ${input.studentName}`;
  const preview = `${input.studentName} was ${statusLabel} on ${input.date}.`;
  await sendOptionalEmail(message(subject, preview, actionEmail({
    subject, preview, greeting: `Hello ${input.fullName},`,
    paragraphs: [`${input.studentName} was ${statusLabel} at ${input.schoolName} on ${input.date}.`, 'Contact the school if you believe this record needs to be corrected.'],
    buttonLabel: 'Open family portal', buttonUrl: env.CLIENT_URL,
  }), [`Hello ${input.fullName},`, preview, `Open the family portal: ${env.CLIENT_URL}`, 'Contact the school if this record needs correction.'], input.email));
}

export async function sendInvoiceNotice(input: Person & { studentName: string; schoolName: string; category: string; amount: string; currency: string }) {
  const subject = `A new fee statement for ${input.studentName}`;
  const preview = `${input.category}: ${input.amount} ${input.currency}.`;
  await sendOptionalEmail(message(subject, preview, actionEmail({
    subject, preview, greeting: `Hello ${input.fullName},`,
    paragraphs: [`A new ${input.category.toLowerCase()} invoice was added for ${input.studentName} at ${input.schoolName}.`, 'You can review the balance in the family portal or contact the school bursar with questions.'],
    buttonLabel: 'Review school fees', buttonUrl: env.CLIENT_URL,
    detail: `Invoice total: ${input.amount} ${input.currency}`,
  }), [`Hello ${input.fullName},`, `A new ${input.category} invoice was added for ${input.studentName}.`, `Invoice total: ${input.amount} ${input.currency}`, `Open the family portal: ${env.CLIENT_URL}`], input.email));
}

export async function sendPaymentReceipt(input: Person & { studentName: string; schoolName: string; amount: string; currency: string; method: string; reference: string | null }) {
  const subject = `Payment receipt for ${input.studentName}`;
  const preview = `A payment of ${input.amount} ${input.currency} has been recorded.`;
  await sendOptionalEmail(message(subject, preview, actionEmail({
    subject, preview, greeting: `Hello ${input.fullName},`,
    paragraphs: [`The school recorded a payment of ${input.amount} ${input.currency} for ${input.studentName}.`, 'Keep this email with your payment records. Contact the school bursar if any detail looks incorrect.'],
    buttonLabel: 'Review school fees', buttonUrl: env.CLIENT_URL,
    detail: `Method: ${input.method}${input.reference ? `\nReference: ${input.reference}` : ''}`,
  }), [`Hello ${input.fullName},`, `Payment recorded for ${input.studentName}: ${input.amount} ${input.currency}.`, `Method: ${input.method}`, ...(input.reference ? [`Reference: ${input.reference}`] : []), `Open the family portal: ${env.CLIENT_URL}`], input.email));
}

export async function sendAnnouncementNotice(input: Person & { title: string; body: string }) {
  const subject = `School announcement: ${input.title}`;
  const preview = input.body.slice(0, 140);
  await sendOptionalEmail(message(subject, preview, actionEmail({
    subject, preview, greeting: `Hello ${input.fullName},`,
    paragraphs: [input.title, input.body],
    buttonLabel: 'Open family portal', buttonUrl: env.CLIENT_URL,
  }), [`Hello ${input.fullName},`, input.title, input.body, `Open the family portal: ${env.CLIENT_URL}`], input.email));
}
