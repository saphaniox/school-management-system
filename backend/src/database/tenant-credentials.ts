import { createHmac } from 'node:crypto';
import { env } from '../config/env.js';
import type { TenantContext } from './tenant-context.js';

export function tenantRuntimeRole(tenantId: string) {
  return `school_app_${tenantId.replace(/-/g, '')}`;
}

export function tenantRuntimePassword(tenantId: string) {
  return createHmac('sha256', env.TENANT_RUNTIME_SECRET)
    .update(`school-runtime:${tenantId}`)
    .digest('base64url');
}

export function tenantConnectionUrl(baseUrl: string, tenant: TenantContext) {
  const url = new URL(baseUrl);
  url.pathname = `/${tenant.databaseName}`;
  url.username = tenantRuntimeRole(tenant.id);
  url.password = tenantRuntimePassword(tenant.id);
  return url.toString();
}
