import { createHash } from 'node:crypto';
import { registryPool } from '../database/registry-pool.js';
import { sendSecurityFailedSignInAlert, sendSecuritySignInAlert } from './email.service.js';

type AlertInput = {
  email: string;
  fullName: string;
  accountType: 'school' | 'platform';
  schoolCode?: string;
  schoolName?: string;
  ipAddress?: string;
  device?: string;
};

function details(input: AlertInput) {
  return {
    email: input.email,
    fullName: input.fullName,
    accountType: input.accountType,
    ...(input.schoolCode ? { schoolCode: input.schoolCode } : {}),
    ...(input.schoolName ? { schoolName: input.schoolName } : {}),
    occurredAt: new Date().toISOString(),
    ipAddress: (input.ipAddress || 'Unavailable').slice(0, 100),
    device: (input.device || 'Unavailable').slice(0, 180),
  };
}

async function claimFailedAlert(input: AlertInput) {
  const key = createHash('sha256')
    .update(`${input.accountType}:${input.schoolCode ?? 'platform'}:${input.email.trim().toLowerCase()}`)
    .digest('hex');
  const type = `${input.accountType}_failed_login`;
  const result = await registryPool.query(
    `INSERT INTO security_alert_cooldowns (alert_key, alert_type, last_sent_at)
     VALUES ($1, $2, now())
     ON CONFLICT (alert_key, alert_type) DO UPDATE SET last_sent_at = now()
       WHERE security_alert_cooldowns.last_sent_at < now() - interval '1 hour'
     RETURNING alert_key`,
    [key, type]
  );
  return result.rowCount === 1;
}

export async function notifySuccessfulSignIn(input: AlertInput) {
  await sendSecuritySignInAlert(details(input));
}

export async function notifyFailedSignIn(input: AlertInput) {
  if (!await claimFailedAlert(input)) return;
  await sendSecurityFailedSignInAlert(details(input));
}
