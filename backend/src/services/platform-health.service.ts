import { randomUUID } from 'node:crypto';
import { access, mkdir, rm, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { env, emailConfig } from '../config/env.js';
import { registryPool } from '../database/registry-pool.js';
import { getPlatformEmailSettings } from './platform-email-settings.service.js';
import { getPlatformDashboardOverview } from './platform-admin.service.js';
import { checkEmailProviderConnection } from './email.service.js';
import { webPushReady } from './web-push.service.js';
import type { ActiveEmailProvider } from '../models/platform-email-settings.model.js';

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
    probePath = path.join(directory, `.health-${randomUUID()}`);
    await writeFile(probePath, 'SapSMS storage check', { flag: 'wx', mode: 0o600 });
    return { id: 'storage', label: 'Upload storage', status: 'ok', detail: 'The configured storage directory is writable.' };
  } catch {
    return { id: 'storage', label: 'Upload storage', status: 'error', detail: 'The upload directory cannot be written. Check STORAGE_DIR and the Dokploy volume mount permissions.' };
  } finally {
    if (probePath) await rm(probePath, { force: true }).catch(() => undefined);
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

  checks.push(...await checkEmailDelivery());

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
