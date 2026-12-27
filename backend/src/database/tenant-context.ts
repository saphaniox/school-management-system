import { AsyncLocalStorage } from 'node:async_hooks';

export interface TenantContext {
  id: string;
  schoolCode: string;
  databaseName: string;
}

const storage = new AsyncLocalStorage<TenantContext>();

export function withTenantContext<T>(tenant: TenantContext, work: () => Promise<T>): Promise<T> {
  return storage.run(tenant, work);
}

export function requireTenantContext(): TenantContext {
  const tenant = storage.getStore();
  if (!tenant) throw new Error('Tenant database access requires an authenticated tenant context.');
  return tenant;
}

export function currentTenantContext(): TenantContext | undefined {
  return storage.getStore();
}
