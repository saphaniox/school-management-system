import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { access, mkdir, readdir, rm, stat, statfs, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { env, emailConfig } from '../config/env.js';
import { registryPool } from '../database/registry-pool.js';
import { getPlatformEmailSettings } from './platform-email-settings.service.js';
import { getPlatformDashboardOverview } from './platform-admin.service.js';
import { checkEmailProviderConnection } from './email.service.js';
import { webPushReady } from './web-push.service.js';
import type { ActiveEmailProvider } from '../models/platform-email-settings.model.js';
import { tenantConnectionUrl } from '../database/tenant-credentials.js';
import { checkMalwareScanner, malwareScannerConfigured } from './malware-scanner.service.js';
import { getPlatformUploadScanningSettings } from '../models/platform-upload-scanning.model.js';

export type PlatformHealthCheck = {
  id: string;
  label: string;
  status: 'ok' | 'warning' | 'error';
  detail: string;
};

async function checkUploadStorage(): Promise<PlatformHealthCheck> {
  const directory = path.resolve(env.STORAGE_DIR);
  let probePath: string | undefined;
  try {
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await access(directory, constants.W_OK);
    const filesystem = await statfs(directory);
    const availableBytes = Number(filesystem.bavail) * Number(filesystem.bsize);
    probePath = path.join(directory, `.health-${randomUUID()}`);
    await writeFile(probePath, 'Sapsms storage check', { flag: 'wx', mode: 0o600 });
    return {
      id: 'storage', label: 'Upload storage', status: availableBytes < 256 * 1024 * 1024 ? 'error' : availableBytes < 1024 ** 3 ? 'warning' : 'ok',
      detail: `Writable with ${Math.floor(availableBytes / 1024 ** 3)} GB available.`,
    };
  } catch {
    return { id: 'storage', label: 'Upload storage', status: 'error', detail: 'The upload directory cannot be written. Check STORAGE_DIR and the Dokploy volume mount permissions.' };
  } finally {
    if (probePath) await rm(probePath, { force: true }).catch(() => undefined);
  }
}

async function checkRecentEmailFailures(): Promise<PlatformHealthCheck> {
  try {
    const result = await registryPool.query<{ failed: number; total: number }>(
      `SELECT count(*) FILTER (WHERE status IN ('failed','bounced','complained'))::int AS failed,
              count(*)::int AS total
         FROM email_deliveries WHERE created_at >= now() - interval '24 hours'`
    );
    const { failed = 0, total = 0 } = result.rows[0] ?? {};
    const status = failed >= 10 ? 'error' : failed > 0 ? 'warning' : 'ok';
    return { id: 'recent-email-delivery', label: 'Email delivery in the last 24 hours', status, detail: failed ? `${failed} of ${total} tracked deliveries failed, bounced, or received a complaint. Review delivery logs and sender authentication.` : `${total} tracked deliveries and no failures, bounces, or complaints.` };
  } catch {
    return { id: 'recent-email-delivery', label: 'Email delivery in the last 24 hours', status: 'warning', detail: 'Delivery history is unavailable. Check the registry email delivery tables and migration status.' };
  }
}

async function checkBackupFreshness(): Promise<PlatformHealthCheck> {
  try {
    const directory = path.resolve(env.BACKUP_STATUS_DIR);
    const entries = await readdir(directory, { withFileTypes: true });
    const backups = await Promise.all(entries.filter((entry) => entry.isDirectory() && !entry.name.endsWith('.partial')).map(async (entry) => {
      try { return { name: entry.name, info: await stat(path.join(directory, entry.name, 'completed-at.txt')) }; } catch { return null; }
    }));
    const latest = backups.filter((item): item is NonNullable<typeof item> => item !== null).sort((a, b) => b.info.mtimeMs - a.info.mtimeMs)[0];
    if (!latest) return { id: 'backups', label: 'Database and upload backups', status: 'warning', detail: 'No completed backup is visible to the API. Mount the backup volume at BACKUP_STATUS_DIR and check the scheduled backup service.' };
    const ageHours = (Date.now() - latest.info.mtimeMs) / 3_600_000;
    if (ageHours > 36) return { id: 'backups', label: 'Database and upload backups', status: 'error', detail: `The latest completed backup is ${Math.floor(ageHours)} hours old. Check the scheduled backup service and offsite copy.` };
    if (env.BACKUP_S3_URI) {
      try {
        const uploaded = await stat(path.join(directory, latest.name, 'offsite-uploaded-at.txt'));
        const uploadAgeHours = (Date.now() - uploaded.mtimeMs) / 3_600_000;
        if (uploadAgeHours > 36) return { id: 'backups', label: 'Database and upload backups', status: 'error', detail: 'The latest offsite backup confirmation is more than 36 hours old. Check the S3-compatible backup credentials and service logs.' };
        return { id: 'backups', label: 'Database and upload backups', status: 'ok', detail: `Local and offsite backups completed ${Math.floor(Math.max(ageHours, uploadAgeHours))} hours ago.` };
      } catch {
        return { id: 'backups', label: 'Database and upload backups', status: 'error', detail: 'Offsite backup is configured, but no successful upload marker was found. Check backup service logs and bucket access.' };
      }
    }
    return { id: 'backups', label: 'Database and upload backups', status: 'warning', detail: `The latest local backup finished ${Math.floor(ageHours)} hours ago, but no offsite bucket is configured.` };
  } catch {
    return { id: 'backups', label: 'Database and upload backups', status: 'warning', detail: 'Backup status is not configured. Mount the backup volume and set BACKUP_STATUS_DIR to enable freshness checks.' };
  }
}

async function checkEmailDelivery(): Promise<PlatformHealthCheck[]> {
  try {
    const settings = await getPlatformEmailSettings();
    const checks: PlatformHealthCheck[] = [{
      id: 'email-sender',
      label: 'Email sender and replies',
      status: settings.sender_configured ? 'ok' : 'error',
      detail: settings.sender_configured
        ? `Sender is configured. Replies go to ${env.EMAIL_REPLY_TO}.`
        : 'EMAIL_FROM is missing. Set a verified sender address in Dokploy.',
    }];
    const primary = settings.primary_provider;
    if (primary === 'disabled') {
      checks.push({ id: 'email-primary', label: 'Primary email provider', status: 'error', detail: 'Email delivery is disabled. Choose a provider under Email delivery.' });
    } else {
      const result = await checkEmailProviderConnection(primary as ActiveEmailProvider);
      checks.push({ id: 'email-primary', label: `Primary email provider (${primary})`, ...result });
    }
    if (settings.fallback_provider) {
      const result = await checkEmailProviderConnection(settings.fallback_provider);
      checks.push({ id: 'email-fallback', label: `Fallback email provider (${settings.fallback_provider})`, ...result });
    } else {
      checks.push({ id: 'email-fallback', label: 'Fallback email provider', status: 'warning', detail: 'No fallback is selected. Configure one under Email delivery if you want backup delivery.' });
    }
    return checks;
  } catch {
    return [{ id: 'email-settings', label: 'Email settings', status: 'error', detail: 'Email settings could not be read from the registry database.' }];
  }
}

async function checkTenantRuntimeConnections(): Promise<PlatformHealthCheck> {
  const tenants = await registryPool.query<{ id: string; database_name: string }>(
    "SELECT id, database_name FROM tenants WHERE status IN ('active','suspended') ORDER BY database_name"
  );
  let next = 0;
  let connected = 0;
  const failed: string[] = [];
  const worker = async () => {
    while (true) {
      const index = next++;
      const tenant = tenants.rows[index];
      if (!tenant) return;
      const database = new pg.Pool({
        connectionString: tenantConnectionUrl(env.DATABASE_URL, { id: tenant.id, databaseName: tenant.database_name, schoolCode: '' }),
        ssl: env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : false,
        max: 1, connectionTimeoutMillis: 2500, idleTimeoutMillis: 500,
      });
      try { await database.query('SELECT 1'); connected += 1; }
      catch { failed.push(tenant.database_name); }
      finally { await database.end().catch(() => undefined); }
    }
  };
  await Promise.all(Array.from({ length: Math.min(8, tenants.rows.length) }, () => worker()));
  return failed.length
    ? { id: 'tenant-runtime-connections', label: 'School database connections', status: 'error', detail: `${failed.length} of ${tenants.rows.length} school runtime database logins failed. Check the tenant runtime credentials and PostgreSQL connection capacity. Affected database names: ${failed.slice(0, 10).join(', ')}${failed.length > 10 ? ', …' : ''}.` }
    : { id: 'tenant-runtime-connections', label: 'School database connections', status: 'ok', detail: `Runtime logins connected successfully to all ${connected} active and suspended school databases.` };
}

export async function getPlatformSystemHealth() {
  const checks: PlatformHealthCheck[] = [];
  try {
    await registryPool.query('SELECT 1');
    checks.push({ id: 'registry', label: 'Platform database', status: 'ok', detail: 'The registry database is responding.' });
  } catch {
    checks.push({ id: 'registry', label: 'Platform database', status: 'error', detail: 'The registry database did not respond. Check DATABASE_URL, PostgreSQL access, and Dokploy logs.' });
  }

  try {
    const overview = await getPlatformDashboardOverview();
    checks.push({
      id: 'school-databases',
      label: 'School databases',
      status: overview.missing_databases ? 'error' : 'ok',
      detail: overview.missing_databases
        ? `${overview.missing_databases} school database${overview.missing_databases === 1 ? '' : 's'} are missing or unavailable. Open Schools to identify affected accounts.`
        : 'All registered school databases are available.',
    });
  } catch {
    checks.push({ id: 'school-databases', label: 'School databases', status: 'error', detail: 'School database availability could not be checked. Verify the provisioner database connection and permissions.' });
  }

  try { checks.push(await checkTenantRuntimeConnections()); }
  catch { checks.push({ id: 'tenant-runtime-connections', label: 'School database connections', status: 'error', detail: 'Tenant database login checks could not run. Verify the registry and tenant runtime secret configuration.' }); }

  checks.push(...await checkEmailDelivery());
  checks.push(await checkRecentEmailFailures());

  const pushPublic = Boolean(env.WEB_PUSH_VAPID_PUBLIC_KEY);
  const pushPrivate = Boolean(env.WEB_PUSH_VAPID_PRIVATE_KEY);
  checks.push({
    id: 'web-push',
    label: 'Web push notifications',
    status: webPushReady() ? 'ok' : pushPublic || pushPrivate ? 'error' : 'warning',
    detail: webPushReady()
      ? 'VAPID keys are configured.'
      : pushPublic || pushPrivate
        ? 'Only one VAPID key is configured. Set both keys in Dokploy.'
        : 'Web push is not configured. Add both VAPID keys to enable browser notifications.',
  });

  checks.push(await checkUploadStorage());
  const uploadScanning = await getPlatformUploadScanningSettings();
  const scannerConfigured = malwareScannerConfigured();
  const scannerAvailable = uploadScanning.enabled && scannerConfigured && await checkMalwareScanner();
  checks.push({
    id: 'malware-scanner',
    label: 'Upload malware scanner',
    status: scannerAvailable ? 'ok' : uploadScanning.enabled ? 'error' : 'warning',
    detail: scannerAvailable
      ? 'ClamAV is reachable. Uploads are scanned before storage.'
      : !uploadScanning.enabled
        ? 'Malware scanning is disabled by a super-admin. Uploads are being accepted without a malware scan.'
        : scannerConfigured
        ? 'ClamAV is not responding. Uploads are blocked until the scanner is available.'
        : 'ClamAV is not configured. Uploads are blocked until CLAMAV_HOST and CLAMAV_PORT are set.',
  });
  checks.push(await checkBackupFreshness());

  return {
    checked_at: new Date().toISOString(),
    status: checks.some((check) => check.status === 'error')
      ? 'error'
      : checks.some((check) => check.status === 'warning') ? 'warning' : 'ok',
    checks,
    configured_email_providers: Object.entries(emailConfig.configuredProviders)
      .filter(([, configured]) => configured)
      .map(([provider]) => provider),
  };
}
