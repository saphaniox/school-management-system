import nodemailer from 'nodemailer';
import { createHash } from 'node:crypto';
import { emailConfig, env } from '../config/env.js';
import { getPlatformEmailSelection } from '../models/platform-email-settings.model.js';
import type { ActiveEmailProvider, PlatformEmailSelection } from '../models/platform-email-settings.model.js';
import { HttpError } from '../utils/http-error.js';
import { recordEmailFailure, recordEmailSubmission } from '../models/email-delivery.model.js';

type EmailMessage = { to: string; subject: string; html: string; text: string; preview: string };
type Person = { email: string; fullName: string; schoolName?: string };
const PRODUCT_NAME = 'Sapsms';
const EMAIL_HEADER_NAME = 'Saptech School Management System';

export const EMAIL_TEMPLATE_CATALOG = [
  { id: 'staff_invitation', name: 'Staff account invitation' },
  { id: 'password_reset', name: 'Password reset' },
  { id: 'school_welcome', name: 'School welcome' },
  { id: 'new_school_registration', name: 'New school registration alert' },
  { id: 'account_ready', name: 'Account activated' },
  { id: 'password_changed', name: 'Password changed' },
  { id: 'portal_invitation', name: 'Parent or student portal invitation' },
  { id: 'attendance_notice', name: 'Attendance update' },
  { id: 'invoice_notice', name: 'New fee statement' },
  { id: 'payment_receipt', name: 'Payment receipt' },
  { id: 'announcement_notice', name: 'School announcement' },
  { id: 'term_starting', name: 'Academic term starting' },
  { id: 'term_ending', name: 'Academic term ending' },
  { id: 'exam_schedule', name: 'Exam schedule' },
  { id: 'exam_reminder', name: 'Upcoming exam reminder' },
  { id: 'results_published', name: 'Results published' },
  { id: 'report_card_ready', name: 'Report card available' },
  { id: 'fee_reminder', name: 'Upcoming fee due date' },
  { id: 'overdue_fee', name: 'Overdue fee balance' },
  { id: 'class_change', name: 'Student class change' },
  { id: 'parent_meeting_invitation', name: 'Parent meeting invitation' },
  { id: 'parent_meeting_reminder', name: 'Parent meeting reminder' },
  { id: 'school_closure', name: 'School closure notice' },
  { id: 'school_reopening', name: 'School reopening notice' },
  { id: 'profile_updated', name: 'Account profile updated' },
  { id: 'data_export_ready', name: 'School data export ready' },
  { id: 'school_login_alert', name: 'School account sign-in alert' },
  { id: 'school_failed_login_alert', name: 'School account failed sign-in alert' },
  { id: 'platform_login_alert', name: 'Platform account sign-in alert' },
  { id: 'platform_failed_login_alert', name: 'Platform account failed sign-in alert' },
  { id: 'newsletter_confirmation', name: `${PRODUCT_NAME} newsletter confirmation` },
  { id: 'newsletter_issue', name: `${PRODUCT_NAME} newsletter issue` },
] as const;

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);

function renderEmail(message: EmailMessage) {
  const logoUrl = `${env.CLIENT_URL}/saptech-logo-white.png`;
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
        .email-brand-title { font-size: 16px !important; line-height: 1.3 !important; }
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
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>
              <td width="46" height="46" bgcolor="#ffffff" style="width:46px;height:46px;background-color:#ffffff;border:1px solid #e5e7eb;border-radius:8px;text-align:center;vertical-align:middle;">
              <img src="${escapeHtml(logoUrl)}" width="38" height="38" alt="${EMAIL_HEADER_NAME}" style="display:block;width:38px;height:38px;margin:0 auto;background-color:#ffffff;object-fit:contain;">
              </td>
              <td class="email-brand-title" style="padding-left:12px;font-size:18px;line-height:1.25;font-weight:700;letter-spacing:-.3px;color:#17191d;overflow-wrap:anywhere;">${EMAIL_HEADER_NAME}</td>
            </tr></table>
          </td></tr>
          <tr><td class="email-content" style="padding:30px 28px;overflow-wrap:anywhere;word-break:break-word;">${message.html}</td></tr>
          <tr><td class="email-footer" style="padding:18px 28px;background:#f9fafb;border-top:1px solid #e5e7eb;color:#6b7280;font-size:12px;line-height:1.6;overflow-wrap:anywhere;word-break:break-word;">
            Sapsms is a product of <a href="https://saptechug.com" style="color:#6b7280;">Saptech UG</a>.<br>
            <a href="${escapeHtml(env.CLIENT_URL)}" style="color:#6b7280;">${escapeHtml(new URL(env.CLIENT_URL).host)}</a><br>
            <a href="https://saptechug.com" style="color:#6b7280;">saptechug.com</a> | <a href="mailto:support@saptechug.com" style="color:#6b7280;">support@saptechug.com</a><br>
            Sapsms will never ask you to send your password by email.
          </td></tr>
        </table>
        <p style="margin:14px 0 0;color:#9ca3af;font-size:11px;">&copy; ${new Date().getFullYear()} ${EMAIL_HEADER_NAME}</p>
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

function renderTextEmail(email: EmailMessage) {
  return `${email.text}\n\n${PRODUCT_NAME} (Saptech School Management System) is a product of Saptech UG.\nhttps://saptechug.com\nSupport: support@saptechug.com`;
}

function invitationEmail(input: Person & { schoolCode: string; url: string }): EmailMessage {
  const subject = `Invitation to join your school on ${PRODUCT_NAME}`;
  const preview = `${input.fullName}, your school account is ready to set up.`;
  return message(subject, preview, actionEmail({
    subject, preview, greeting: `Hello ${input.fullName},`,
    paragraphs: [`You have been invited to join ${input.schoolName || 'your school'} on ${PRODUCT_NAME}. Set a password to activate your staff account.`, 'This invitation link is personal and can be used once. It expires in 48 hours.'],
    buttonLabel: 'Set up my account', buttonUrl: input.url,
    detail: `School sign-in code: ${input.schoolCode}`,
    footer: 'If you were not expecting this invitation, you can ignore this email. No account will be activated unless the link is used.',
  }), [`Hello ${input.fullName},`, `You have been invited to join ${input.schoolName || 'your school'} on ${PRODUCT_NAME}.`, `Set up your account: ${input.url}`, `School sign-in code: ${input.schoolCode}`, 'This one-time invitation expires in 48 hours. If you were not expecting it, ignore this email.'], input.email);
}

function passwordResetEmail(input: Person & { schoolCode: string; url: string }): EmailMessage {
  const subject = `Reset your ${PRODUCT_NAME} password`;
  const preview = 'Use your one-time link to choose a new password.';
  return message(subject, preview, actionEmail({
    subject, preview, greeting: `Hello ${input.fullName},`,
    paragraphs: [`We received a request to reset the password for your ${PRODUCT_NAME} account. Use the button below to choose a new password.`, 'For your security, this one-time link expires in 30 minutes.'],
    buttonLabel: 'Reset password', buttonUrl: input.url,
    detail: `School sign-in code: ${input.schoolCode}`,
    footer: 'If you did not request a password reset, you can ignore this email. Your current password will remain unchanged.',
  }), [`Hello ${input.fullName},`, `We received a request to reset your ${PRODUCT_NAME} password.`, `Reset your password: ${input.url}`, `School sign-in code: ${input.schoolCode}`, 'This one-time link expires in 30 minutes. If you did not request it, ignore this email.'], input.email);
}

function welcomeEmail(input: Person & { schoolCode: string; url: string }): EmailMessage {
  const subject = `Welcome to ${PRODUCT_NAME}`;
  const preview = 'Your school workspace is ready.';
  return message(subject, preview, actionEmail({
    subject, preview, greeting: `Welcome, ${input.fullName}.`,
    paragraphs: [`${input.schoolName || 'Your school'} now has a ${PRODUCT_NAME} workspace for student records, attendance, classes, exams, staff, and fees.`, 'You can sign in and start setting up your school records whenever you are ready.'],
    buttonLabel: 'Open your school workspace', buttonUrl: input.url,
    detail: `School sign-in code: ${input.schoolCode}`,
    footer: 'Keep your school code somewhere staff can access it. Each staff member should use their own account.',
  }), [`Welcome to ${PRODUCT_NAME}, ${input.fullName}.`, `${input.schoolName || 'Your school'} now has a school workspace.`, `Open your school workspace: ${input.url}`, `School sign-in code: ${input.schoolCode}`, 'Keep your school code available for staff sign-in.'], input.email);
}

function accountReadyEmail(input: Person & { schoolCode: string; url: string }): EmailMessage {
  const subject = `Your ${PRODUCT_NAME} staff account is active`;
  const preview = 'Your invitation was accepted and you can sign in now.';
  return message(subject, preview, actionEmail({
    subject, preview, greeting: `Hello ${input.fullName},`,
    paragraphs: [`Your staff account${input.schoolName ? ` at ${input.schoolName}` : ''} is active. Sign in with the email address where you received this message and the password you just created.`, 'Your school administrator can help if you need access to a different part of the system.'],
    buttonLabel: 'Sign in to your school workspace', buttonUrl: input.url,
    detail: `School sign-in code: ${input.schoolCode}`,
  }), [`Hello ${input.fullName},`, 'Your staff account is active.', `Sign in: ${input.url}`, `School sign-in code: ${input.schoolCode}`], input.email);
}

function passwordChangedEmail(input: Person & { url: string }): EmailMessage {
  const subject = `Your ${PRODUCT_NAME} password was changed`;
  const preview = 'A password change was completed for your account.';
  return message(subject, preview, actionEmail({
    subject, preview, greeting: `Hello ${input.fullName},`,
    paragraphs: [`The password for your ${PRODUCT_NAME} account was changed successfully.`],
    buttonLabel: 'Open your school workspace', buttonUrl: input.url,
    footer: 'If you did not make this change, contact your school administrator as soon as possible.',
  }), [`Hello ${input.fullName},`, `The password for your ${PRODUCT_NAME} account was changed successfully.`, `Open your school workspace: ${input.url}`, 'If you did not make this change, contact your school administrator.'], input.email);
}

function studentPortalInvitationEmail(input: Person & { studentName: string; schoolCode: string; url: string; role: 'parent' | 'student'; relationship?: string | null }): EmailMessage {
  const subject = input.role === 'parent' ? `Family access to ${PRODUCT_NAME}` : `Your student account on ${PRODUCT_NAME}`;
  const schoolName = input.schoolName || 'your school';
  const preview = `${schoolName} invited you to access ${input.studentName}'s school information.`;
  const relationship = input.relationship ? ` Your relationship is recorded as ${input.relationship}.` : '';
  return message(subject, preview, actionEmail({
    subject,
    preview,
    greeting: `Hello ${input.fullName},`,
    paragraphs: [`${schoolName} ${input.role === 'parent' ? 'has invited you to view' : 'has prepared access to'} ${input.studentName}'s school information in ${PRODUCT_NAME}.${relationship}`, 'Create a password to view the records shared with this account. This invitation expires in 48 hours and can be used once.'],
    buttonLabel: 'Set up portal access',
    buttonUrl: input.url,
    detail: `School sign-in code: ${input.schoolCode}`,
    footer: 'If you were not expecting this message, contact the school before using the link.',
  }), [`Hello ${input.fullName},`, `${schoolName} has invited you to access ${input.studentName}'s school information on ${PRODUCT_NAME}.`, `Set up portal access: ${input.url}`, `School sign-in code: ${input.schoolCode}`, 'This one-time invitation expires in 48 hours.'], input.email);
}

function senderEmail() {
  if (!emailConfig.from) throw new HttpError(503, 'Email is not configured. Set EMAIL_FROM and a supported email provider.');
  const match = emailConfig.from.match(/^\s*(.*?)\s*<([^<>]+)>\s*$/);
  const email = match?.[2] ?? emailConfig.from.trim();
  const name = match?.[1]?.replace(/^"|"$/g, '') || PRODUCT_NAME;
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
    const result = await transport.sendMail({ from: emailConfig.from, to: email.to, ...(env.EMAIL_REPLY_TO ? { replyTo: env.EMAIL_REPLY_TO } : {}), subject: email.subject, text: renderTextEmail(email), html: renderEmail(email) });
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
      from: `${sender.name} <${sender.email}>`, to: [email.to], subject: email.subject, html: renderEmail(email), text: renderTextEmail(email),
      ...(env.EMAIL_REPLY_TO ? { reply_to: env.EMAIL_REPLY_TO } : {}),
    } : {
      sender, to: [{ email: email.to }], subject: email.subject, htmlContent: renderEmail(email), textContent: renderTextEmail(email),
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

export async function checkEmailProviderConnection(provider: ActiveEmailProvider) {
  if (!emailConfig.configuredProviders[provider]) {
    return { status: 'error' as const, detail: `${provider} is selected but its backend credentials or sender address are missing.` };
  }
  try {
    senderEmail();
    if (provider === 'smtp') {
      const transport = nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE === 'true',
        ...(env.SMTP_USER && env.SMTP_PASSWORD ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } } : {}),
        connectionTimeout: 5000,
        greetingTimeout: 5000,
        socketTimeout: 5000,
      });
      try {
        await transport.verify();
      } finally {
        transport.close();
      }
      return { status: 'ok' as const, detail: 'SMTP connection and authentication succeeded.' };
    }
    const isResend = provider === 'resend';
    const response = await fetch(isResend ? 'https://api.resend.com/domains' : 'https://api.brevo.com/v3/account', {
      method: 'GET',
      headers: isResend
        ? { authorization: `Bearer ${env.RESEND_API_KEY}` }
        : { 'api-key': env.BREVO_API_KEY! },
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      const detail = response.status === 401
        ? `${provider} rejected the API key (${response.status}).`
        : `${provider} returned HTTP ${response.status} during the connection check.`;
      return { status: response.status === 403 ? 'warning' as const : 'error' as const, detail: response.status === 403 ? `${provider} did not allow the status check. Confirm that the API key includes the required account or domain read permission; sending may still be allowed.` : detail };
    }
    return { status: 'ok' as const, detail: `${provider} API authentication succeeded. Sender-domain verification is managed by ${provider}.` };
  } catch {
    return { status: 'error' as const, detail: `Could not connect to ${provider}. Check its credentials and the server's outbound network access.` };
  }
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
    console.error(`Failed to send a ${PRODUCT_NAME} ${email.subject.toLowerCase()} email.`);
  }
}

export async function sendStaffInvitation(input: Person & { schoolCode: string; token: string }) {
  const url = `${env.CLIENT_URL}/accept-invitation?school_code=${encodeURIComponent(input.schoolCode)}&token=${encodeURIComponent(input.token)}`;
  await sendEmail(invitationEmail({ ...input, url }));
}

export async function sendSchoolPasswordReset(input: Person & { schoolCode: string; token: string }) {
  const url = `${env.CLIENT_URL}/reset-password?school_code=${encodeURIComponent(input.schoolCode)}&token=${encodeURIComponent(input.token)}`;
  await sendEmail(passwordResetEmail({ ...input, url }));
}

export async function sendSchoolWelcome(input: Person & { schoolCode: string }) {
  await sendOptionalEmail(welcomeEmail({ ...input, url: env.CLIENT_URL }));
}

export async function sendNewSchoolRegistrationAlert(input: {
  email: string; fullName: string; schoolName: string; schoolCode: string; country: string; ownerEmail: string;
}) {
  const subject = `New school registered: ${input.schoolName}`;
  const preview = `${input.schoolName} has registered on ${PRODUCT_NAME}.`;
  await sendOptionalEmail(message(subject, preview, actionEmail({
    subject,
    preview,
    greeting: `Hello ${input.fullName},`,
    paragraphs: [
      `${input.schoolName} has completed registration on ${PRODUCT_NAME}.`,
      `Country: ${input.country}. School code: ${input.schoolCode}. Registration contact: ${input.ownerEmail}.`,
      'Open the platform console to review the school account and its setup status.',
    ],
    buttonLabel: 'Open school accounts',
    buttonUrl: `${env.CLIENT_URL}/platform/schools`,
  }), [
    `Hello ${input.fullName},`, preview,
    `Country: ${input.country}`, `School code: ${input.schoolCode}`,
    `Registration contact: ${input.ownerEmail}`, `Review schools: ${env.CLIENT_URL}/platform/schools`,
  ], input.email));
}

export async function sendInvitationAccepted(input: Person & { schoolCode: string }) {
  await sendOptionalEmail(accountReadyEmail({ ...input, url: env.CLIENT_URL }));
}

export async function sendPasswordChanged(input: Person) {
  await sendOptionalEmail(passwordChangedEmail({ ...input, url: env.CLIENT_URL }));
}

export async function sendStudentPortalInvitation(input: Person & { studentName: string; schoolCode: string; token: string; role: 'parent' | 'student'; relationship?: string | null }) {
  const url = `${env.CLIENT_URL}/accept-portal-invitation?school_code=${encodeURIComponent(input.schoolCode)}&token=${encodeURIComponent(input.token)}`;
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

function preparedNotice(input: Person & {
  subject: string;
  preview: string;
  paragraphs: string[];
  buttonLabel?: string;
  buttonUrl?: string;
  detail?: string;
}) {
  return message(input.subject, input.preview, actionEmail({
    subject: input.subject,
    preview: input.preview,
    greeting: `Hello ${input.fullName},`,
    paragraphs: input.paragraphs,
    ...(input.buttonLabel && input.buttonUrl ? { buttonLabel: input.buttonLabel, buttonUrl: input.buttonUrl } : {}),
    ...(input.detail ? { detail: input.detail } : {}),
  }), [
    `Hello ${input.fullName},`,
    ...input.paragraphs,
    ...(input.detail ? [input.detail] : []),
    ...(input.buttonUrl ? [`Open ${PRODUCT_NAME}: ${input.buttonUrl}`] : []),
  ], input.email);
}

export async function sendSecuritySignInAlert(input: Person & {
  accountType: 'school' | 'platform';
  schoolCode?: string;
  occurredAt: string;
  ipAddress: string;
  device: string;
}) {
  const account = input.accountType === 'platform' ? PRODUCT_NAME : input.schoolName ?? `school ${input.schoolCode ?? ''}`;
  const subject = `New sign-in to your ${input.accountType === 'platform' ? PRODUCT_NAME : 'school'} account`;
  await sendOptionalEmail(preparedNotice({
    ...input, subject, preview: `A sign-in to your ${account} account was completed.`,
    paragraphs: [`A sign-in to your ${account} account was completed at ${input.occurredAt}.`, 'If this was you, no action is needed. If you do not recognise this activity, change your password and contact support or your school administrator.'],
    detail: `IP address: ${input.ipAddress}\nDevice: ${input.device}${input.schoolCode ? `\nSchool code: ${input.schoolCode}` : ''}`,
    buttonLabel: 'Open your account', buttonUrl: env.CLIENT_URL,
  }));
}

export async function sendSecurityFailedSignInAlert(input: Person & {
  accountType: 'school' | 'platform';
  schoolCode?: string;
  occurredAt: string;
  ipAddress: string;
  device: string;
}) {
  const account = input.accountType === 'platform' ? PRODUCT_NAME : input.schoolName ?? `school ${input.schoolCode ?? ''}`;
  const subject = `Unsuccessful sign-in attempt on your ${input.accountType === 'platform' ? PRODUCT_NAME : 'school'} account`;
  await sendOptionalEmail(preparedNotice({
    ...input, subject, preview: `A sign-in attempt for your ${account} account was unsuccessful.`,
    paragraphs: [`An unsuccessful sign-in attempt for your ${account} account was recorded at ${input.occurredAt}. A failed attempt does not mean the account was accessed.`, 'If you did not try to sign in, use a unique password and contact support or your school administrator if attempts continue.'],
    detail: `IP address: ${input.ipAddress}\nDevice: ${input.device}${input.schoolCode ? `\nSchool code: ${input.schoolCode}` : ''}`,
    buttonLabel: 'Review account security', buttonUrl: `${env.CLIENT_URL}/support`,
  }));
}

export async function sendNewsletterConfirmationEmail(input: { email: string; token: string }) {
  const subject = `Confirm your ${PRODUCT_NAME} newsletter subscription`;
  const url = `${env.CLIENT_URL}/newsletter/confirm?token=${encodeURIComponent(input.token)}`;
  await sendEmail(message(subject, `Confirm that you want to receive occasional ${PRODUCT_NAME} updates.`, actionEmail({
    subject, preview: `Confirm that you want to receive occasional ${PRODUCT_NAME} updates.`,
    greeting: 'Confirm your subscription',
    paragraphs: [`Please confirm that you want to receive occasional product news and practical school management updates from ${PRODUCT_NAME}.`, 'If you did not request this, you can ignore this email. We will not add your address to the newsletter unless you confirm.'],
    buttonLabel: 'Confirm subscription', buttonUrl: url,
  }), [`Please confirm your ${PRODUCT_NAME} newsletter subscription.`, `Confirm subscription: ${url}`, 'If you did not request this, ignore this email.'], input.email));
}

export async function sendNewsletterIssueEmail(input: { email: string; subject: string; body: string; unsubscribeUrl: string }) {
  const paragraphs = input.body.split(/\r?\n/).map((part) => part.trim()).filter(Boolean);
  const preview = (paragraphs[0] || input.subject).slice(0, 140);
  await sendEmail(message(input.subject, preview, actionEmail({
    subject: input.subject, preview, greeting: 'Hello,', paragraphs,
    buttonLabel: 'Visit Sapsms', buttonUrl: env.CLIENT_URL,
    footer: `You received this newsletter because you confirmed a subscription. Unsubscribe: ${input.unsubscribeUrl}`,
  }), [`${PRODUCT_NAME} newsletter`, '', ...paragraphs, '', `Unsubscribe: ${input.unsubscribeUrl}`], input.email));
}

export async function sendTermStartingNotice(input: Person & { termName: string; startDate: string }) {
  await sendOptionalEmail(preparedNotice({ ...input, subject: `${input.termName} begins soon`, preview: `The new academic term begins ${input.startDate}.`, paragraphs: [`${input.termName} at ${input.schoolName ?? 'your school'} is scheduled to begin on ${input.startDate}.`, 'Please contact the school office if you need the updated calendar or term information.'], buttonLabel: 'Open school portal', buttonUrl: env.CLIENT_URL }));
}

export async function sendTermEndingNotice(input: Person & { termName: string; endDate: string }) {
  await sendOptionalEmail(preparedNotice({ ...input, subject: `${input.termName} is nearing its end`, preview: `The current academic term ends ${input.endDate}.`, paragraphs: [`${input.termName} at ${input.schoolName ?? 'your school'} is scheduled to end on ${input.endDate}.`, 'Please check with the school for assessment dates, report availability, and next-term arrangements.'], buttonLabel: 'Open school portal', buttonUrl: env.CLIENT_URL }));
}

export async function sendExamScheduleNotice(input: Person & { examName: string; examDate: string; studentName?: string }) {
  await sendOptionalEmail(preparedNotice({ ...input, subject: `Exam schedule: ${input.examName}`, preview: `${input.examName} is scheduled for ${input.examDate}.`, paragraphs: [`${input.examName} at ${input.schoolName ?? 'your school'} is scheduled for ${input.examDate}.`, ...(input.studentName ? [`This schedule applies to ${input.studentName}.`] : []), 'Please contact the school if you need clarification about the exam timetable.'], buttonLabel: 'View school information', buttonUrl: env.CLIENT_URL }));
}

export async function sendExamReminder(input: Person & { examName: string; examDate: string; studentName?: string }) {
  await sendOptionalEmail(preparedNotice({ ...input, subject: `Reminder: ${input.examName}`, preview: `${input.examName} is coming up on ${input.examDate}.`, paragraphs: [`This is a reminder that ${input.examName} is scheduled for ${input.examDate}.`, ...(input.studentName ? [`The exam is for ${input.studentName}.`] : []), 'Please check the school timetable for the latest details.'], buttonLabel: 'View timetable', buttonUrl: env.CLIENT_URL }));
}

export async function sendResultsPublishedNotice(input: Person & { assessmentName: string; studentName: string }) {
  await sendOptionalEmail(preparedNotice({ ...input, subject: `Results are available for ${input.studentName}`, preview: `${input.assessmentName} results are now available in the school portal.`, paragraphs: [`Results for ${input.assessmentName} are now available for ${input.studentName}.`, 'Sign in to the school portal to review the information shared with your account. Contact the school if you have questions.'], buttonLabel: 'View results', buttonUrl: env.CLIENT_URL }));
}

export async function sendReportCardReadyNotice(input: Person & { studentName: string; termName: string }) {
  await sendOptionalEmail(preparedNotice({ ...input, subject: `Report card available for ${input.studentName}`, preview: `The ${input.termName} report card is ready to view.`, paragraphs: [`The ${input.termName} report card for ${input.studentName} is now available.`, 'Sign in to the school portal to review the report shared with your account. Contact the school if you need assistance.'], buttonLabel: 'Open school portal', buttonUrl: env.CLIENT_URL }));
}

export async function sendFeeReminder(input: Person & { studentName: string; amount: string; currency: string; dueDate: string }) {
  await sendOptionalEmail(preparedNotice({ ...input, subject: `Upcoming fee due date for ${input.studentName}`, preview: `A balance of ${input.amount} ${input.currency} is due ${input.dueDate}.`, paragraphs: [`A school fee balance for ${input.studentName} is due on ${input.dueDate}.`, 'Review the statement in the family portal or contact the school bursar if you need help.'], detail: `Balance: ${input.amount} ${input.currency}`, buttonLabel: 'Review fee statement', buttonUrl: env.CLIENT_URL }));
}

export async function sendOverdueFeeNotice(input: Person & { studentName: string; amount: string; currency: string }) {
  await sendOptionalEmail(preparedNotice({ ...input, subject: `Fee balance follow-up for ${input.studentName}`, preview: `The school portal shows an outstanding balance of ${input.amount} ${input.currency}.`, paragraphs: [`The school portal currently shows an outstanding fee balance for ${input.studentName}.`, 'Please review the statement and contact the school bursar if a payment has already been made or you need to discuss the balance.'], detail: `Outstanding balance: ${input.amount} ${input.currency}`, buttonLabel: 'Review fee statement', buttonUrl: env.CLIENT_URL }));
}

export async function sendClassChangeNotice(input: Person & { studentName: string; className: string; effectiveDate: string }) {
  await sendOptionalEmail(preparedNotice({ ...input, subject: `Class information updated for ${input.studentName}`, preview: `${input.studentName} is listed in ${input.className} from ${input.effectiveDate}.`, paragraphs: [`The school updated ${input.studentName}'s class assignment to ${input.className}, effective ${input.effectiveDate}.`, 'Contact the school office if you believe this information needs correction.'], buttonLabel: 'Open school portal', buttonUrl: env.CLIENT_URL }));
}

export async function sendParentMeetingInvitation(input: Person & { meetingDate: string; location: string; studentName?: string }) {
  await sendOptionalEmail(preparedNotice({ ...input, subject: `Meeting invitation from ${input.schoolName ?? 'your school'}`, preview: `A school meeting is planned for ${input.meetingDate}.`, paragraphs: [`${input.schoolName ?? 'Your school'} invites you to a meeting on ${input.meetingDate}.`, `Location or joining details: ${input.location}`, ...(input.studentName ? [`The meeting concerns ${input.studentName}.`] : []), 'Please contact the school to confirm attendance or request another time.'], buttonLabel: 'Contact the school', buttonUrl: env.CLIENT_URL }));
}

export async function sendParentMeetingReminder(input: Person & { meetingDate: string; location: string; studentName?: string }) {
  await sendOptionalEmail(preparedNotice({ ...input, subject: `Reminder: school meeting on ${input.meetingDate}`, preview: `Your school meeting is scheduled for ${input.meetingDate}.`, paragraphs: [`This is a reminder of your meeting with ${input.schoolName ?? 'the school'} on ${input.meetingDate}.`, `Location or joining details: ${input.location}`, ...(input.studentName ? [`The meeting concerns ${input.studentName}.`] : []), 'Contact the school if you need to change the arrangement.'], buttonLabel: 'Open school portal', buttonUrl: env.CLIENT_URL }));
}

export async function sendSchoolClosureNotice(input: Person & { closureDate: string; reason: string; reopeningDate?: string }) {
  await sendOptionalEmail(preparedNotice({ ...input, subject: `School closure notice: ${input.schoolName ?? 'school'}`, preview: `${input.schoolName ?? 'The school'} will be closed from ${input.closureDate}.`, paragraphs: [`${input.schoolName ?? 'The school'} will be closed from ${input.closureDate}.`, `Reason: ${input.reason}`, ...(input.reopeningDate ? [`The current planned reopening date is ${input.reopeningDate}.`] : []), 'Please follow any further updates sent by the school.'], buttonLabel: 'View school updates', buttonUrl: env.CLIENT_URL }));
}

export async function sendSchoolReopeningNotice(input: Person & { reopeningDate: string; details?: string }) {
  await sendOptionalEmail(preparedNotice({ ...input, subject: `${input.schoolName ?? 'School'} reopening update`, preview: `School is scheduled to reopen on ${input.reopeningDate}.`, paragraphs: [`${input.schoolName ?? 'The school'} is scheduled to reopen on ${input.reopeningDate}.`, ...(input.details ? [input.details] : []), 'Please contact the school office if you have questions about the return schedule.'], buttonLabel: 'View school updates', buttonUrl: env.CLIENT_URL }));
}

export async function sendProfileUpdatedNotice(input: Person & { changedDetails: string }) {
  await sendOptionalEmail(preparedNotice({ ...input, subject: `Your ${PRODUCT_NAME} profile was updated`, preview: 'A school administrator updated profile details on your account.', paragraphs: [`A school administrator updated profile information for your ${PRODUCT_NAME} account${input.schoolName ? ` at ${input.schoolName}` : ''}.`, `Updated details: ${input.changedDetails}`, 'Contact your school administrator if you did not expect this change.'], buttonLabel: 'Open your account', buttonUrl: env.CLIENT_URL }));
}

export async function sendDataExportReadyNotice(input: Person & { downloadUrl: string; expiresAt?: string }) {
  await sendOptionalEmail(preparedNotice({ ...input, subject: 'Your school data export is ready', preview: 'The requested school data export is ready to download.', paragraphs: ['The school data export you requested is ready.', ...(input.expiresAt ? [`The download link is available until ${input.expiresAt}.`] : []), 'Keep the downloaded file secure because it contains school information.'], buttonLabel: 'Download export', buttonUrl: input.downloadUrl }));
}
