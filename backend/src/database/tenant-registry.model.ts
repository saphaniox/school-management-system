import { registryPool } from './registry-pool.js';
import type { TenantContext } from './tenant-context.js';

interface TenantRow {
  id: string;
  school_code: string;
  database_name: string;
}

function toTenant(row: TenantRow): TenantContext {
  return {
    id: row.id,
    schoolCode: row.school_code,
    databaseName: row.database_name,
  };
}

export async function createTenantRecord(
  tenant: TenantContext,
  school: { name: string; country: string; ownerEmail: string }
) {
  await registryPool.query(
    `INSERT INTO tenants (id, school_code, database_name, status, school_name, country, owner_email, plan)
     VALUES ($1, $2, $3, 'provisioning', $4, $5, $6, 'trial')`,
    [tenant.id, tenant.schoolCode, tenant.databaseName, school.name, school.country, school.ownerEmail]
  );
}

export async function updateTenantDirectoryMetadata(
  schoolId: string,
  school: { name: string; country: string; email: string | null; plan: string }
) {
  await registryPool.query(
    `UPDATE tenants
        SET school_name = $2, country = $3, contact_email = $4, plan = $5
      WHERE id = $1`,
    [schoolId, school.name, school.country, school.email, school.plan]
  );
}

export async function findTenantBySchoolCode(schoolCode: string): Promise<TenantContext | undefined> {
  const result = await registryPool.query<TenantRow>(
    `SELECT id, school_code, database_name
       FROM tenants
      WHERE school_code = $1 AND status = 'active'`,
    [schoolCode]
  );
  return result.rows[0] ? toTenant(result.rows[0]) : undefined;
}

export async function listTenantsForMaintenance(): Promise<TenantContext[]> {
  const result = await registryPool.query<TenantRow>(
    "SELECT id, school_code, database_name FROM tenants WHERE status IN ('active', 'suspended') ORDER BY created_at"
  );
  return result.rows.map(toTenant);
}

export async function activateTenant(id: string) {
  const result = await registryPool.query(
    "UPDATE tenants SET status = 'active' WHERE id = $1 AND status = 'provisioning'",
    [id]
  );
  if (result.rowCount !== 1) throw new Error('Tenant registration could not be activated.');
}

export async function removeTenantRecord(id: string) {
  await registryPool.query('DELETE FROM tenants WHERE id = $1 AND status = \'provisioning\'', [id]);
}
