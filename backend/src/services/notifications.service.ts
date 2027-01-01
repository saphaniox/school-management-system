import { registryPool } from '../database/registry-pool.js';
import { queryTenant } from '../database/tenant-pools.js';
import { withTenantContext as runWithTenantContext } from '../database/tenant-context.js';
import type { TenantContext } from '../database/tenant-context.js';
import type { BrowserPushSubscription } from './web-push.service.js';
import { sendBrowserPush, webPushReady } from './web-push.service.js';
import { HttpError } from '../utils/http-error.js';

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

type CampaignInput = {
  title: string;
  body: string;
  url: string;
  target_audience: 'all' | 'school_owners' | 'school_admins' | 'teachers' | 'parents' | 'students';
  school_code?: string;
};

export async function sendPushCampaign(adminId: string, input: CampaignInput) {
  if (!webPushReady()) throw new HttpError(503, 'Web push is not configured. Add the VAPID keys in Dokploy first.');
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

export async function listPushCampaigns() {
  const result = await registryPool.query(
    `SELECT id, title, body, target_audience, target_school_code AS school_code,
            sent_count, failed_count, expired_count, created_at
       FROM web_push_campaigns ORDER BY created_at DESC LIMIT 100`
  );
  return result.rows;
}
