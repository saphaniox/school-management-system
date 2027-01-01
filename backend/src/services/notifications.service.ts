import { registryPool } from '../database/registry-pool.js';
import { queryTenant } from '../database/tenant-pools.js';
import { withTenantContext as runWithTenantContext } from '../database/tenant-context.js';
import type { TenantContext } from '../database/tenant-context.js';
import type { BrowserPushSubscription } from './web-push.service.js';
import { sendBrowserPush, webPushReady } from './web-push.service.js';
import { HttpError } from '../utils/http-error.js';

export type InAppNotification = {
  category: 'announcement' | 'attendance' | 'finance' | 'message' | 'system';
  title: string;
  body: string;
  href?: string;
};

export async function createUserNotifications(userIds: string[], notification: InAppNotification) {
  const recipients = [...new Set(userIds)];
  if (!recipients.length) return;
  const href = notification.href ?? '/#/notifications';
  if (!href.startsWith('/#/')) throw new Error('Notification links must stay inside SapSMS.');
  await queryTenant(
    `INSERT INTO user_notifications (school_id, user_id, category, title, body, href)
     SELECT current_setting('app.school_id')::uuid, recipient, $2, $3, $4, $5
       FROM unnest($1::uuid[]) AS recipient`,
    [recipients, notification.category, notification.title, notification.body, href]
  );

  if (webPushReady()) {
    void deliverUserPush(recipients, notification, href).catch(() => {
      console.error('An opted-in browser notification could not be delivered.');
    });
  }
}

async function deliverUserPush(userIds: string[], notification: InAppNotification, href: string) {
  const subscriptions = await queryTenant<{ id: string; user_id: string; endpoint: string; p256dh: string; auth: string }>(
    `SELECT id, user_id, endpoint, p256dh, auth FROM web_push_subscriptions
      WHERE user_id = ANY($1::uuid[])`, [userIds]
  );
  for (let offset = 0; offset < subscriptions.rows.length; offset += 20) {
    const results = await Promise.all(subscriptions.rows.slice(offset, offset + 20).map(async (item) => ({
      item,
      status: await sendBrowserPush({ endpoint: item.endpoint, keys: { p256dh: item.p256dh, auth: item.auth } }, { title: notification.title, body: notification.body, url: href }).catch(() => 0),
    })));
    for (const result of results) {
      if (result.status === 404 || result.status === 410) await queryTenant('DELETE FROM web_push_subscriptions WHERE id = $1', [result.item.id]);
    }
  }
}

export async function listUserNotifications(userId: string, limit = 50) {
  const result = await queryTenant(
    `SELECT id, category, title, body, href, read_at, created_at
       FROM user_notifications WHERE user_id = $1
      ORDER BY created_at DESC LIMIT $2`, [userId, Math.max(1, Math.min(limit, 100))]
  );
  return result.rows;
}

export async function markUserNotificationRead(userId: string, id: string) {
  const result = await queryTenant(
    `UPDATE user_notifications SET read_at = COALESCE(read_at, now())
      WHERE id = $1 AND user_id = $2 RETURNING id, read_at`, [id, userId]
  );
  if (!result.rowCount) throw new HttpError(404, 'Notification not found.');
  return result.rows[0];
}

export async function markAllUserNotificationsRead(userId: string) {
  const result = await queryTenant(
    'UPDATE user_notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL', [userId]
  );
  return { updated: result.rowCount ?? 0 };
}

export async function saveBrowserPushSubscription(userId: string, subscription: BrowserPushSubscription) {
  await queryTenant(
    `INSERT INTO web_push_subscriptions (user_id, school_id, endpoint, p256dh, auth, expiration_time, updated_at)
     SELECT u.id, u.school_id, $2, $3, $4, $5, now() FROM users u WHERE u.id = $1
     ON CONFLICT (endpoint) DO UPDATE SET user_id = EXCLUDED.user_id,
       school_id = EXCLUDED.school_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth,
       expiration_time = EXCLUDED.expiration_time, updated_at = now()`,
    [userId, subscription.endpoint, subscription.keys.p256dh, subscription.keys.auth, subscription.expirationTime ?? null]
  );
}

export async function removeBrowserPushSubscription(userId: string, endpoint: string) {
  await queryTenant('DELETE FROM web_push_subscriptions WHERE user_id = $1 AND endpoint = $2', [userId, endpoint]);
}

export async function saveVisitorPushSubscription(subscription: BrowserPushSubscription) {
  if (!webPushReady()) throw new HttpError(503, 'Web push is not configured yet.');
  await registryPool.query(
    `INSERT INTO visitor_push_subscriptions (endpoint, p256dh, auth, followup_stage, next_followup_at, updated_at)
     VALUES ($1, $2, $3, 0, now() + interval '1 day', now())
     ON CONFLICT (endpoint) DO UPDATE SET p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth,
       followup_stage = 0, next_followup_at = now() + interval '1 day', claimed_until = NULL, updated_at = now()`,
    [subscription.endpoint, subscription.keys.p256dh, subscription.keys.auth]
  );
  const status = await sendBrowserPush(subscription, {
    title: 'Welcome to Saptech',
    body: 'Explore practical tools for school records, attendance, fees, and communication.',
    url: '/#/',
  }).catch(() => 0);
  return { welcomed: status >= 200 && status < 300 };
}

export async function removeVisitorPushSubscription(endpoint: string) {
  await registryPool.query('DELETE FROM visitor_push_subscriptions WHERE endpoint = $1', [endpoint]);
}

type CampaignInput = {
  title: string;
  body: string;
  url: string;
  target_audience: 'all' | 'school_owners' | 'school_admins' | 'teachers' | 'parents' | 'students' | 'visitors';
  school_code?: string;
};

export async function sendPushCampaign(adminId: string, input: CampaignInput) {
  if (!webPushReady()) throw new HttpError(503, 'Web push is not configured. Add the VAPID keys in Dokploy first.');
  if (input.target_audience === 'visitors') return sendVisitorCampaign(adminId, input);
  const tenantResult = await registryPool.query<{ id: string; school_code: string; database_name: string }>(
    `SELECT id, school_code, database_name FROM tenants
      WHERE status = 'active' AND ($1::text IS NULL OR school_code = $1)
      ORDER BY created_at`,
    [input.school_code ?? null]
  );
  const roleFilter: Record<CampaignInput['target_audience'], string[] | null> = {
    all: null,
    school_owners: ['school_owner'],
    school_admins: ['school_admin', 'headteacher', 'bursar'],
    teachers: ['teacher'],
    parents: ['parent'],
    students: ['student'],
    visitors: [],
  };
  const subscriptions: Array<{ tenant: TenantContext; id: string; endpoint: string; p256dh: string; auth: string }> = [];
  for (const tenantRow of tenantResult.rows) {
    const tenant: TenantContext = { id: tenantRow.id, schoolCode: tenantRow.school_code, databaseName: tenantRow.database_name };
    const tenantSubscriptions = await runWithTenantContext(tenant, () => {
      const roles = roleFilter[input.target_audience];
      return queryTenant<{ id: string; endpoint: string; p256dh: string; auth: string }>(
        `SELECT s.id, s.endpoint, s.p256dh, s.auth FROM web_push_subscriptions s
          JOIN users u ON u.id = s.user_id
         WHERE u.disabled_at IS NULL AND ($1::text[] IS NULL OR u.role = ANY($1::text[]))`,
        [roles]
      );
    });
    for (const item of tenantSubscriptions.rows) subscriptions.push({ tenant, ...item });
  }

  let sent = 0;
  let failed = 0;
  let expired = 0;
  for (let offset = 0; offset < subscriptions.length; offset += 20) {
    const batch = subscriptions.slice(offset, offset + 20);
    const results = await Promise.all(batch.map(async (item) => {
      try {
        const status = await sendBrowserPush({ endpoint: item.endpoint, keys: { p256dh: item.p256dh, auth: item.auth } }, { title: input.title, body: input.body, url: input.url });
        return { item, status };
      } catch {
        return { item, status: 0 };
      }
    }));
    for (const result of results) {
      if (result.status >= 200 && result.status < 300) sent += 1;
      else if (result.status === 404 || result.status === 410) {
        expired += 1;
        await runWithTenantContext(result.item.tenant, () => queryTenant('DELETE FROM web_push_subscriptions WHERE id = $1', [result.item.id]));
      } else failed += 1;
    }
  }

  const campaign = await registryPool.query<{ id: string; created_at: string }>(
    `INSERT INTO web_push_campaigns (created_by, title, body, target_audience, target_school_code, sent_count, failed_count, expired_count)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id, created_at`,
    [adminId, input.title, input.body, input.target_audience, input.school_code ?? null, sent, failed, expired]
  );
  return { id: campaign.rows[0]?.id, created_at: campaign.rows[0]?.created_at, target_audience: input.target_audience, school_code: input.school_code ?? null, attempted: subscriptions.length, sent, failed, expired };
}

async function sendVisitorCampaign(adminId: string, input: CampaignInput) {
  const result = await registryPool.query<{ id: string; endpoint: string; p256dh: string; auth: string }>(
    'SELECT id, endpoint, p256dh, auth FROM visitor_push_subscriptions ORDER BY created_at'
  );
  let sent = 0;
  let failed = 0;
  let expired = 0;
  for (let offset = 0; offset < result.rows.length; offset += 20) {
    const batch = result.rows.slice(offset, offset + 20);
    const outcomes = await Promise.all(batch.map(async (item) => ({
      item,
      status: await sendBrowserPush({ endpoint: item.endpoint, keys: { p256dh: item.p256dh, auth: item.auth } }, { title: input.title, body: input.body, url: input.url }).catch(() => 0),
    })));
    for (const outcome of outcomes) {
      if (outcome.status >= 200 && outcome.status < 300) sent += 1;
      else if (outcome.status === 404 || outcome.status === 410) {
        expired += 1;
        await registryPool.query('DELETE FROM visitor_push_subscriptions WHERE id = $1', [outcome.item.id]);
      } else failed += 1;
    }
  }
  const campaign = await registryPool.query<{ id: string; created_at: string }>(
    `INSERT INTO web_push_campaigns (created_by, title, body, target_audience, target_school_code, sent_count, failed_count, expired_count)
     VALUES ($1, $2, $3, 'visitors', NULL, $4, $5, $6) RETURNING id, created_at`,
    [adminId, input.title, input.body, sent, failed, expired]
  );
  return { id: campaign.rows[0]?.id, created_at: campaign.rows[0]?.created_at, target_audience: 'visitors', school_code: null, attempted: result.rows.length, sent, failed, expired };
}

const visitorFollowups = [
  { title: 'A closer look at Saptech', body: 'See how Saptech brings student records, attendance, fees, and school communication into one workspace.', url: '/#/' },
  { title: 'Set up a school workspace', body: 'When you are ready, create an account and organise your school with role based staff access.', url: '/#/register' },
  { title: 'Questions about getting started?', body: 'Visit Saptech support for help with school setup, accounts, and available features.', url: '/#/support' },
] as const;

export async function sendVisitorEngagementFollowups() {
  if (!webPushReady()) return 0;
  const claimed = await registryPool.query<{ id: string; endpoint: string; p256dh: string; auth: string; followup_stage: number }>(
    `WITH due AS (
       SELECT id FROM visitor_push_subscriptions
        WHERE followup_stage < 3 AND next_followup_at <= now()
          AND (claimed_until IS NULL OR claimed_until < now())
        ORDER BY next_followup_at FOR UPDATE SKIP LOCKED LIMIT 50
     )
     UPDATE visitor_push_subscriptions s SET claimed_until = now() + interval '5 minutes'
       FROM due WHERE s.id = due.id
     RETURNING s.id, s.endpoint, s.p256dh, s.auth, s.followup_stage`
  );
  let sent = 0;
  for (const item of claimed.rows) {
    const template = visitorFollowups[item.followup_stage];
    if (!template) continue;
    const status = await sendBrowserPush({ endpoint: item.endpoint, keys: { p256dh: item.p256dh, auth: item.auth } }, template).catch(() => 0);
    if (status === 404 || status === 410) {
      await registryPool.query('DELETE FROM visitor_push_subscriptions WHERE id = $1', [item.id]);
    } else if (status >= 200 && status < 300) {
      const nextStage = item.followup_stage + 1;
      await registryPool.query(
        `UPDATE visitor_push_subscriptions SET followup_stage = $2,
           next_followup_at = CASE WHEN $2 >= 3 THEN NULL ELSE now() + interval '3 days' END,
           claimed_until = NULL, updated_at = now() WHERE id = $1`,
        [item.id, nextStage]
      );
      sent += 1;
    } else {
      await registryPool.query(
        `UPDATE visitor_push_subscriptions SET next_followup_at = now() + interval '1 day', claimed_until = NULL WHERE id = $1`,
        [item.id]
      );
    }
  }
  return sent;
}

export async function listPushCampaigns() {
  const result = await registryPool.query(
    `SELECT id, title, body, target_audience, target_school_code AS school_code,
            sent_count, failed_count, expired_count, created_at
       FROM web_push_campaigns ORDER BY created_at DESC LIMIT 100`
  );
  return result.rows;
}
