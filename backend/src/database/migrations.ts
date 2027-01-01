import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import pg from 'pg';
import { env } from '../config/env.js';
import type { TenantContext } from './tenant-context.js';
import { tenantDatabaseIdSuffix, tenantDatabaseNameMatchesId } from './tenant-database-name.js';
import { registryRuntimePassword, registryRuntimeRole, tenantRuntimePassword, tenantRuntimeRole } from './tenant-credentials.js';
import { registryPool } from './registry-pool.js';

const { Pool } = pg;
const tenantMigrationsDir = fileURLToPath(new URL('../../migrations/', import.meta.url));
const registryMigrationsDir = fileURLToPath(new URL('../../registry-migrations/', import.meta.url));

function databaseUrl(baseUrl: string, databaseName: string) {
  const url = new URL(baseUrl);
  url.pathname = `/${databaseName}`;
  return url.toString();
}

function quoteIdentifier(value: string) {
  return `"${value.replace(/"/g, '""')}"`;
}

function quoteLiteral(value: string) {
  return `'${value.replace(/'/g, "''")}'`;
}

async function applyMigrations(pool: pg.Pool, migrationsDir: string, schoolId?: string) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);
  const files = (await readdir(migrationsDir)).filter((file) => file.endsWith('.sql')).sort();
  for (const name of files) {
    const sql = await readFile(path.join(migrationsDir, name), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      // Serialize migration checks and application across API replicas/restarts.
      await client.query("SELECT pg_advisory_xact_lock(hashtext(current_database()), hashtext('saptech_schema_migrations'))");
      const applied = await client.query('SELECT 1 FROM schema_migrations WHERE name = $1', [name]);
      if (applied.rowCount) {
        await client.query('COMMIT');
        continue;
      }
      if (schoolId) {
        await client.query("SELECT set_config('app.school_id', $1, true)", [schoolId]);
      }
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [name]);
      await client.query('COMMIT');
      console.info(`Applied migration ${name}`);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}

export async function migrateRegistryDatabase() {
  const provisioner = new Pool({
    connectionString: databaseUrl(env.DATABASE_URL, 'postgres'),
    ssl: env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : false,
  });
  const runtimeRole = registryRuntimeRole();
  try {
    const access = await provisioner.query<{
      role_name: string;
      rolsuper: boolean;
      rolcreatedb: boolean;
      rolcreaterole: boolean;
      rolbypassrls: boolean;
    }>(
      `SELECT current_user AS role_name, rolsuper, rolcreatedb, rolcreaterole, rolbypassrls
         FROM pg_roles WHERE rolname = current_user`
    );
    const role = access.rows[0];
    if (!role || role.rolsuper || role.rolbypassrls || !role.rolcreatedb || !role.rolcreaterole) {
      throw new Error('DATABASE_URL must use a non-superuser PostgreSQL role with CREATEDB and CREATEROLE, without BYPASSRLS.');
    }

    const database = await provisioner.query<{ exists: boolean }>(
      'SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = $1) AS exists',
      ['school_registry']
    );
    if (!database.rows[0]?.exists) {
      await provisioner.query(`CREATE DATABASE ${quoteIdentifier('school_registry')} OWNER ${quoteIdentifier(role.role_name)}`);
    }

    const runtime = await provisioner.query<{ exists: boolean }>(
      'SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $1) AS exists',
      [runtimeRole]
    );
    if (runtime.rows[0]?.exists) {
      // Keep role attribute changes out of ALTER ROLE: PostgreSQL restricts
      // changes to protected attributes even when a provisioner is asking to
      // keep those privileges disabled.
      await provisioner.query(`ALTER ROLE ${quoteIdentifier(runtimeRole)} WITH LOGIN PASSWORD ${quoteLiteral(registryRuntimePassword())}`);
    } else {
      await provisioner.query(`CREATE ROLE ${quoteIdentifier(runtimeRole)} LOGIN PASSWORD ${quoteLiteral(registryRuntimePassword())} NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`);
    }
    await provisioner.query(`GRANT CONNECT ON DATABASE ${quoteIdentifier('school_registry')} TO ${quoteIdentifier(runtimeRole)}`);
  } finally {
    await provisioner.end();
  }

  const pool = new Pool({
    connectionString: databaseUrl(env.DATABASE_URL, 'school_registry'),
    ssl: env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : false,
  });
  try {
    await applyMigrations(pool, registryMigrationsDir);
    const runtimeRoleCheck = await pool.query<{
      rolsuper: boolean;
      rolcreatedb: boolean;
      rolcreaterole: boolean;
      rolbypassrls: boolean;
    }>(
      'SELECT rolsuper, rolcreatedb, rolcreaterole, rolbypassrls FROM pg_roles WHERE rolname = $1',
      [runtimeRole]
    );
    const role = runtimeRoleCheck.rows[0];
    if (!role) throw new Error('The registry runtime database role does not exist.');
    if (role.rolsuper || role.rolcreatedb || role.rolcreaterole || role.rolbypassrls) {
      throw new Error('The registry runtime database role must not be a superuser, create databases or roles, or bypass row-level security.');
    }
    await pool.query('REVOKE ALL ON SCHEMA public FROM PUBLIC');
    await pool.query(`GRANT USAGE ON SCHEMA public TO ${quoteIdentifier(runtimeRole)}`);
    await pool.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${quoteIdentifier(runtimeRole)}`);
    await pool.query(`GRANT SELECT ON schema_migrations TO ${quoteIdentifier(runtimeRole)}`);
    await pool.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${quoteIdentifier(runtimeRole)}`);
    await pool.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON tenants TO ${quoteIdentifier(runtimeRole)}`);
    await pool.query(
      `GRANT SELECT, INSERT, UPDATE, DELETE ON platform_admins, platform_admin_sessions
       TO ${quoteIdentifier(runtimeRole)}`
    );
    await pool.query(
      `REVOKE UPDATE, DELETE ON platform_admin_audit_log FROM ${quoteIdentifier(runtimeRole)}`
    );
    await pool.query(
      `GRANT SELECT, INSERT ON platform_admin_audit_log TO ${quoteIdentifier(runtimeRole)}`
    );
    await pool.query(
      `GRANT SELECT, INSERT, UPDATE ON platform_email_settings TO ${quoteIdentifier(runtimeRole)}`
    );
  } finally {
    await pool.end();
  }
}

export async function migrateTenantDatabase(tenant: TenantContext) {
  const pool = new Pool({
    connectionString: databaseUrl(env.DATABASE_URL, tenant.databaseName),
    ssl: env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : false,
  });
  try {
    await applyMigrations(pool, tenantMigrationsDir, tenant.id);
  } finally {
    await pool.end();
  }
}

export async function syncTenantDirectoryMetadata(tenant: TenantContext) {
  const pool = new Pool({
    connectionString: databaseUrl(env.DATABASE_URL, tenant.databaseName),
    ssl: env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : false,
  });
  try {
    const client = await pool.connect();
    let school: {
      name: string;
      country: string;
      email: string | null;
      owner_email: string | null;
      plan: string;
    } | undefined;
    try {
      await client.query('BEGIN');
      await client.query("SELECT set_config('app.school_id', $1, true)", [tenant.id]);
      const result = await client.query<{
        name: string;
        country: string;
        email: string | null;
        owner_email: string | null;
        plan: string;
      }>(
        `SELECT schools.name, schools.country, schools.email, schools.plan,
                (SELECT users.email
                   FROM users
                  WHERE users.school_id = schools.id AND users.role = 'school_owner'
                  ORDER BY users.created_at
                  LIMIT 1) AS owner_email
           FROM schools
          WHERE schools.id = $1`,
        [tenant.id]
      );
      await client.query('COMMIT');
      school = result.rows[0];
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
    if (school) {
      await registryPool.query(
        `UPDATE tenants
            SET school_name = $2, country = $3, contact_email = $4, owner_email = $5, plan = $6
          WHERE id = $1`,
        [tenant.id, school.name, school.country, school.email, school.owner_email, school.plan]
      );
    }
  } finally {
    await pool.end();
  }
}

export async function grantTenantRuntimeAccess(tenant: TenantContext, createRole = false) {
  const runtimeRole = tenantRuntimeRole(tenant.id);
  const adminUrl = databaseUrl(env.DATABASE_URL, 'postgres');
  const adminPool = new Pool({
    connectionString: adminUrl,
    ssl: env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : false,
  });
  const tenantPool = new Pool({
    connectionString: databaseUrl(env.DATABASE_URL, tenant.databaseName),
    ssl: env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : false,
  });
  const role = quoteIdentifier(runtimeRole);
  try {
    const roleState = await adminPool.query<{
      rolsuper: boolean;
      rolcreatedb: boolean;
      rolcreaterole: boolean;
      rolbypassrls: boolean;
    }>(
      'SELECT rolsuper, rolcreatedb, rolcreaterole, rolbypassrls FROM pg_roles WHERE rolname = current_user'
    );
    const provisioner = roleState.rows[0];
    if (
      !provisioner ||
      provisioner.rolsuper ||
      provisioner.rolbypassrls ||
      !provisioner.rolcreatedb ||
      !provisioner.rolcreaterole
    ) {
      throw new Error('Tenant provisioner must be a non-superuser with CREATEDB and CREATEROLE, and without BYPASSRLS.');
    }

    if (createRole) {
      const password = tenantRuntimePassword(tenant.id);
      await adminPool.query(
        `CREATE ROLE ${role} LOGIN PASSWORD ${quoteLiteral(password)}
         NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS`
      );
    }
    const tenantRoleState = await adminPool.query<{
      rolcanlogin: boolean;
      rolsuper: boolean;
      rolcreatedb: boolean;
      rolcreaterole: boolean;
      rolbypassrls: boolean;
    }>(
      'SELECT rolcanlogin, rolsuper, rolcreatedb, rolcreaterole, rolbypassrls FROM pg_roles WHERE rolname = $1',
      [runtimeRole]
    );
    const tenantRole = tenantRoleState.rows[0];
    if (
      !tenantRole ||
      !tenantRole.rolcanlogin ||
      tenantRole.rolsuper ||
      tenantRole.rolcreatedb ||
      tenantRole.rolcreaterole ||
      tenantRole.rolbypassrls
    ) {
      throw new Error('Tenant runtime role must be a login role without superuser, database, role, or RLS-bypass privileges.');
    }
    if (!createRole) {
      await adminPool.query(
        `ALTER ROLE ${role} WITH LOGIN PASSWORD ${quoteLiteral(tenantRuntimePassword(tenant.id))}`
      );
    }
    await adminPool.query(`REVOKE CONNECT ON DATABASE ${quoteIdentifier(tenant.databaseName)} FROM PUBLIC`);
    await adminPool.query(`GRANT CONNECT ON DATABASE ${quoteIdentifier(tenant.databaseName)} TO ${role}`);
    await tenantPool.query('REVOKE ALL ON SCHEMA public FROM PUBLIC');
    await tenantPool.query(`GRANT USAGE ON SCHEMA public TO ${role}`);
    await tenantPool.query(`GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${role}`);
    await tenantPool.query(`REVOKE ALL ON schema_migrations FROM ${role}`);
    await tenantPool.query(`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO ${role}`);
    await tenantPool.query(
      `ALTER DEFAULT PRIVILEGES IN SCHEMA public
       GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${role}`
    );
    await tenantPool.query(
      `ALTER DEFAULT PRIVILEGES IN SCHEMA public
       GRANT USAGE, SELECT ON SEQUENCES TO ${role}`
    );
  } finally {
    await Promise.all([adminPool.end(), tenantPool.end()]);
  }
}

export async function provisionTenantDatabase(tenant: TenantContext) {
  const { databaseName } = tenant;
  if (!tenantDatabaseNameMatchesId(databaseName, tenant.id)) {
    throw new Error('Invalid tenant database name.');
  }
  const provisionerUrl = env.DATABASE_URL;
  const provisionerRole = decodeURIComponent(new URL(provisionerUrl).username);
  if (!provisionerRole) throw new Error('DATABASE_URL must include the PostgreSQL provisioner role.');
  const adminPool = new Pool({
    connectionString: databaseUrl(provisionerUrl, 'postgres'),
    ssl: env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : false,
  });
  try {
    await adminPool.query(
      `CREATE DATABASE ${quoteIdentifier(databaseName)} OWNER ${quoteIdentifier(provisionerRole)}`
    );
  } finally {
    await adminPool.end();
  }

  try {
    await migrateTenantDatabase(tenant);
    await grantTenantRuntimeAccess(tenant, true);
  } catch (error) {
    await dropTenantDatabase(databaseName);
    throw error;
  }
}

export async function dropTenantDatabase(databaseName: string) {
  const tenantId = tenantDatabaseIdSuffix(databaseName);
  if (!tenantId) {
    throw new Error('Invalid tenant database name.');
  }
  const pool = new Pool({
    connectionString: databaseUrl(env.DATABASE_URL, 'postgres'),
    ssl: env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : false,
  });
  try {
    await pool.query(
      'SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()',
      [databaseName]
    );
    await pool.query(`DROP DATABASE ${quoteIdentifier(databaseName)}`);
    await pool.query(`DROP ROLE IF EXISTS ${quoteIdentifier(`school_app_${tenantId}`)}`);
  } finally {
    await pool.end();
  }

}
