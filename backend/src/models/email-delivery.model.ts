import { randomUUID } from 'node:crypto';
import { registryPool } from '../database/registry-pool.js';

export type DeliveryStatus = 'accepted' | 'delivered' | 'deferred' | 'bounced' | 'complained' | 'failed';

export async function recordEmailSubmission(provider: string, messageId: string, recipientHash: string) {
  await registryPool.query(
    `INSERT INTO email_deliveries (provider, provider_message_id, recipient_hash, status)
     VALUES ($1, $2, $3, 'accepted')
     ON CONFLICT (provider, provider_message_id) DO UPDATE SET
       recipient_hash = COALESCE(email_deliveries.recipient_hash, EXCLUDED.recipient_hash),
       updated_at = now()`,
    [provider, messageId, recipientHash]
  );
}

export async function recordEmailFailure(provider: string, recipientHash: string) {
  await registryPool.query(
    `INSERT INTO email_deliveries (provider, provider_message_id, recipient_hash, status)
     VALUES ($1, $2, $3, 'failed')`,
    [provider, `local-failure-${randomUUID()}`, recipientHash]
  );
}

export async function recordEmailEvent(input: {
  provider: 'resend' | 'brevo';
  eventKey: string;
  messageId: string;
  eventType: string;
  status: DeliveryStatus;
  recipientHash: string | null;
  occurredAt: Date;
}) {
  const client = await registryPool.connect();
  try {
    await client.query('BEGIN');
    const inserted = await client.query(
      `INSERT INTO email_delivery_events (provider, event_key, provider_message_id, event_type, occurred_at)
       VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING RETURNING event_key`,
      [input.provider, input.eventKey, input.messageId, input.eventType, input.occurredAt]
    );
    if (inserted.rowCount) {
      await client.query(
        `INSERT INTO email_deliveries (provider, provider_message_id, recipient_hash, status, updated_at)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (provider, provider_message_id) DO UPDATE SET
           recipient_hash = COALESCE(email_deliveries.recipient_hash, EXCLUDED.recipient_hash),
           status = EXCLUDED.status,
           updated_at = EXCLUDED.updated_at`,
        [input.provider, input.messageId, input.recipientHash, input.status, input.occurredAt]
      );
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function listEmailDeliveries(page: number, limit: number) {
  const offset = (page - 1) * limit;
  const [items, count] = await Promise.all([
    registryPool.query(
      `SELECT provider, status, created_at, updated_at
         FROM email_deliveries ORDER BY created_at DESC LIMIT $1 OFFSET $2`,
      [limit, offset]
    ),
    registryPool.query<{ total: string }>('SELECT count(*)::text AS total FROM email_deliveries'),
  ]);
  return { items: items.rows, total: Number(count.rows[0]?.total ?? 0), page, pageSize: limit };
}
