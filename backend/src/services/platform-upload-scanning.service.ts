import type { PlatformAdminIdentity } from '../models/platform-admin.model.js';
import {
  getPlatformUploadScanningSettings,
  savePlatformUploadScanningSettings,
} from '../models/platform-upload-scanning.model.js';
import { registryPool } from '../database/registry-pool.js';
import { HttpError } from '../utils/http-error.js';

export async function getUploadScanningSettings() {
  return getPlatformUploadScanningSettings();
}

export async function updateUploadScanningSettings(admin: PlatformAdminIdentity | undefined, enabled: boolean) {
  if (!admin) throw new HttpError(401, 'Platform admin authentication required.');
  if (admin.role !== 'super_admin') throw new HttpError(403, 'Super-admin permission is required.');

  const client = await registryPool.connect();
  try {
    await client.query('BEGIN');
    const setting = await savePlatformUploadScanningSettings(client, enabled, admin);
    await client.query('COMMIT');
    return setting;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}
