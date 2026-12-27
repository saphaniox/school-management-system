import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { HttpError } from '../utils/http-error.js';

export async function sendStaffInvitation(input: {
  email: string;
  fullName: string;
  schoolCode: string;
  token: string;
}) {
  if (!env.SMTP_HOST || !env.SMTP_FROM) {
    throw new HttpError(503, 'Email invitations are unavailable until SMTP is configured.');
  }

  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE === 'true',
    ...(env.SMTP_USER && env.SMTP_PASSWORD
      ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } }
      : {}),
  });
  const invitationUrl = `${env.APP_ORIGIN}/#/accept-invitation?school_code=${encodeURIComponent(input.schoolCode)}&token=${encodeURIComponent(input.token)}`;
  await transport.sendMail({
    from: env.SMTP_FROM,
    to: input.email,
    subject: 'Your school account invitation',
    text: [
      `Hello ${input.fullName},`,
      '',
      'You have been invited to join your school management account.',
      `Set your password using this one-time link: ${invitationUrl}`,
      '',
      'This link expires in 48 hours. If you did not expect this invitation, you can ignore this email.',
    ].join('\n'),
  });
}
