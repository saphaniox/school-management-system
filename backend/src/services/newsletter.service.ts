import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { env } from '../config/env.js';
import { registryPool } from '../database/registry-pool.js';
import { HttpError } from '../utils/http-error.js';
import { isEmailDeliveryConfigured, sendNewsletterConfirmationEmail, sendNewsletterIssueEmail } from './email.service.js';

const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const newToken = () => randomBytes(32).toString('base64url');
const unsubscribeTokenFor = (id: string) => `${id}.${createHmac('sha256', env.TENANT_RUNTIME_SECRET).update(`newsletter-unsubscribe:${id}`).digest('base64url')}`;

export async function requestNewsletterSubscription(emailInput: string, fullNameInput = '') {
  if (!await isEmailDeliveryConfigured()) throw new HttpError(503, 'Newsletter signup is temporarily unavailable. Email delivery must be configured first.');
  const email = emailInput.trim().toLowerCase();
  const fullName = fullNameInput.trim();
  const confirmationToken = newToken();
  const result = await registryPool.query(
    `INSERT INTO newsletter_subscribers
       (email, full_name, confirmation_token_hash, confirmation_expires_at, confirmed_at, unsubscribed_at, consented_at, updated_at)
     VALUES ($1, $2, $3, now() + interval '24 hours', NULL, NULL, now(), now())
     ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name,
       confirmation_token_hash = EXCLUDED.confirmation_token_hash,
       confirmation_expires_at = EXCLUDED.confirmation_expires_at,
       confirmed_at = NULL, unsubscribed_at = NULL, consented_at = now(), updated_at = now()
     WHERE newsletter_subscribers.confirmed_at IS NULL OR newsletter_subscribers.unsubscribed_at IS NOT NULL
     RETURNING email`,
    [email, fullName, hash(confirmationToken)]
  );
  const queued = result.rowCount === 1;
  if (queued) {
    try {
      await sendNewsletterConfirmationEmail({ email, token: confirmationToken });
    } catch (error) {
      await registryPool.query(
        `UPDATE newsletter_subscribers SET confirmation_token_hash = NULL, confirmation_expires_at = NULL, updated_at = now()
          WHERE email = $1 AND confirmation_token_hash = $2`,
        [email, hash(confirmationToken)]
      );
      throw error;
    }
  }
  return { message: 'If the address can be subscribed, a confirmation email has been sent.' };
}

export async function confirmNewsletterSubscription(token: string) {
  const result = await registryPool.query(
    `UPDATE newsletter_subscribers SET confirmed_at = now(), confirmation_token_hash = NULL,
       confirmation_expires_at = NULL, updated_at = now()
     WHERE confirmation_token_hash = $1 AND confirmation_expires_at > now() AND unsubscribed_at IS NULL
     RETURNING id`,
    [hash(token)]
  );
  if (result.rowCount !== 1) throw new HttpError(400, 'This confirmation link is invalid or expired. Request a new subscription confirmation.');
}

export async function unsubscribeFromNewsletter(token: string) {
  const [id, signature, extra] = token.split('.');
  if (!id || !signature || extra || !/^[0-9a-f-]{36}$/i.test(id)) throw new HttpError(400, 'This unsubscribe link is invalid or has already been used.');
  const expected = createHmac('sha256', env.TENANT_RUNTIME_SECRET).update(`newsletter-unsubscribe:${id}`).digest();
  const provided = Buffer.from(signature, 'base64url');
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) throw new HttpError(400, 'This unsubscribe link is invalid or has already been used.');
  const result = await registryPool.query(
    `UPDATE newsletter_subscribers SET unsubscribed_at = now(), updated_at = now()
     WHERE id = $1 AND confirmed_at IS NOT NULL AND unsubscribed_at IS NULL
     RETURNING id`,
    [id]
  );
  if (result.rowCount !== 1) throw new HttpError(400, 'This unsubscribe link is invalid or has already been used.');
}

export async function getNewsletterOverview() {
  const [count, campaigns] = await Promise.all([
    registryPool.query<{ count: string }>(
      'SELECT count(*)::text AS count FROM newsletter_subscribers WHERE confirmed_at IS NOT NULL AND unsubscribed_at IS NULL'
    ),
    registryPool.query(
      `SELECT id, subject, attempted_count, sent_count, failed_count, created_at
         FROM newsletter_campaigns ORDER BY created_at DESC LIMIT 50`
    ),
  ]);
  return { active_subscribers: Number(count.rows[0]?.count ?? 0), campaigns: campaigns.rows };
}

export async function sendNewsletterCampaign(adminId: string, input: { subject: string; body: string }) {
  if (!await isEmailDeliveryConfigured()) throw new HttpError(503, 'Newsletter sending is unavailable until an email provider is enabled in the platform dashboard.');
  const recipients = await registryPool.query<{ id: string; email: string }>(
    `SELECT id, email FROM newsletter_subscribers
      WHERE confirmed_at IS NOT NULL AND unsubscribed_at IS NULL ORDER BY created_at LIMIT 1001`
  );
  if (recipients.rows.length > 1000) throw new HttpError(413, 'This newsletter has over 1,000 subscribers. Send it in smaller batches or use a bulk email provider campaign.');
  const campaign = await registryPool.query<{ id: string }>(
    `INSERT INTO newsletter_campaigns (created_by, subject, body, attempted_count)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [adminId, input.subject, input.body, recipients.rows.length]
  );
  let sent = 0;
  let failed = 0;
  for (let offset = 0; offset < recipients.rows.length; offset += 5) {
    const batch = recipients.rows.slice(offset, offset + 5);
    const results = await Promise.all(batch.map(async (recipient) => {
      const token = unsubscribeTokenFor(recipient.id);
      const unsubscribeUrl = `${env.CLIENT_URL}/#/newsletter/unsubscribe?token=${encodeURIComponent(token)}`;
      try {
        await sendNewsletterIssueEmail({ email: recipient.email, subject: input.subject, body: input.body, unsubscribeUrl });
        return true;
      } catch {
        return false;
      }
    }));
    sent += results.filter(Boolean).length;
    failed += results.length - results.filter(Boolean).length;
    await registryPool.query(
      'UPDATE newsletter_campaigns SET sent_count = $2, failed_count = $3 WHERE id = $1',
      [campaign.rows[0]?.id, sent, failed]
    );
  }
  return { id: campaign.rows[0]?.id, attempted: recipients.rows.length, sent, failed };
}
