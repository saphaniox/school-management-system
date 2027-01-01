import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { registryPool } from '../database/registry-pool.js';

export type PlatformUploadScanningSettings = {
  enabled: boolean;
  updated_by: string | null;
  updated_at: string;
};

export async function getPlatformUploadScanningSettings(): Promise<PlatformUploadScanningSettings> {
  const result = await registryPool.query<PlatformUploadScanningSettings>(
    'SELECT enabled, updated_by, updated_at FROM platform_upload_scanning_settings WHERE id = 1'
  );
  return result.rows[0] ?? { enabled: true, updated_by: null, updated_at: new Date(0).toISOString() };
}

export async function savePlatformUploadScanningSettings(
  client: PoolClient,
  enabled: boolean,
  admin: { id: string; email: string }
) {
  const result = await client.query<PlatformUploadScanningSettings>(
    `INSERT INTO platform_upload_scanning_settings (id, enabled, updated_by, updated_at)
     VALUES (1, $1, $2, now())
     ON CONFLICT (id) DO UPDATE SET
       enabled = EXCLUDED.enabled,
       updated_by = EXCLUDED.updated_by,
       updated_at = now()
     RETURNING enabled, updated_by, updated_at`,
    [enabled, admin.id]
  );
  await client.query(
    `INSERT INTO platform_admin_audit_log
       (id, admin_id, actor_email, action, target_type, target_id, details)
     VALUES ($1, $2, $3, 'update_upload_scanning', 'upload_scanning_settings', 'global', $4::jsonb)`,
    [randomUUID(), admin.id, admin.email, JSON.stringify({ enabled })]
  );
  return result.rows[0];
}
