import { registryPool } from './registry-pool.js';
import { grantTenantRuntimeAccess, migrateRegistryDatabase, migrateTenantDatabase, syncTenantDirectoryMetadata } from './migrations.js';

await migrateRegistryDatabase();
try {
  const tenants = await registryPool.query<{ id: string; school_code: string; database_name: string }>(
    "SELECT id, school_code, database_name FROM tenants WHERE status IN ('active', 'suspended') ORDER BY created_at"
  );
  for (const row of tenants.rows) {
    const tenant = { id: row.id, schoolCode: row.school_code, databaseName: row.database_name };
    await migrateTenantDatabase(tenant);
    await grantTenantRuntimeAccess(tenant);
    await syncTenantDirectoryMetadata(tenant);
  }
} finally {
  await registryPool.end();
}
