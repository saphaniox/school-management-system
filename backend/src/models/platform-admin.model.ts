import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { env } from '../config/env.js';
import { HttpError } from '../utils/http-error.js';
import { registryPool } from '../database/registry-pool.js';

const { Pool } = pg;

export type PlatformAdminRole = 'super_admin' | 'support_admin';

export interface PlatformAdminIdentity {
  id: string;
  email: string;
  full_name: string;
  role: PlatformAdminRole;
  must_change_password: boolean;
  last_login_at: string | null;
  created_at: string;
}

export interface PlatformSchool {
  id: string;
  school_code: string;
  school_name: string | null;
  country: string | null;
  contact_email: string | null;
  owner_email: string | null;
  plan: string | null;
  status: 'provisioning' | 'active' | 'suspended';
  created_at: string;
}

export interface TenantDatabaseUsage {
  available: boolean;
  sizeBytes: number | null;
}

const provisionerUrl = new URL(env.DATABASE_URL);
provisionerUrl.pathname = '/postgres';
const tenantCatalogPool = new Pool({
  connectionString: provisionerUrl.toString(),
  ssl: env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : false,
  max: 2,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

tenantCatalogPool.on('error', (error) => {
  console.error('Unexpected tenant database catalog pool error', error);
});

function platformAdmin(row: PlatformAdminIdentity): PlatformAdminIdentity {
  return row;
}

export async function findPlatformAdminByEmail(email: string) {
  const result = await registryPool.query<PlatformAdminIdentity & {
    password_hash: string;
    disabled_at: string | null;
  }>(
    `SELECT id, email, full_name, password_hash, role, must_change_password, disabled_at,
            last_login_at, created_at
       FROM platform_admins
      WHERE lower(email) = $1`,
    [email]
  );
  return result.rows[0];
}

export async function listActiveSuperAdmins() {
  const result = await registryPool.query<Array<Pick<PlatformAdminIdentity, 'id' | 'email' | 'full_name'>>[number]>(
    "SELECT id, email, full_name FROM platform_admins WHERE role = 'super_admin' AND disabled_at IS NULL"
  );
  return result.rows;
}

export async function savePlatformAdminPushSubscription(
  adminId: string,
  subscription: { endpoint: string; p256dh: string; auth: string; expirationTime?: number | null }
) {
  await registryPool.query(
    `INSERT INTO platform_admin_push_subscriptions (admin_id, endpoint, p256dh, auth, expiration_time, updated_at)
     VALUES ($1, $2, $3, $4, $5, now())
     ON CONFLICT (endpoint) DO UPDATE SET admin_id = EXCLUDED.admin_id, p256dh = EXCLUDED.p256dh,
       auth = EXCLUDED.auth, expiration_time = EXCLUDED.expiration_time, updated_at = now()`,
    [adminId, subscription.endpoint, subscription.p256dh, subscription.auth, subscription.expirationTime ?? null]
  );
}

export async function removePlatformAdminPushSubscription(adminId: string, endpoint: string) {
  await registryPool.query('DELETE FROM platform_admin_push_subscriptions WHERE admin_id = $1 AND endpoint = $2', [adminId, endpoint]);
}

export async function createPlatformAdminSession(
  admin: { id: string; email: string; password_hash: string },
  tokenHash: string,
  expiresAt: Date
) {
  const client = await registryPool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query<{ password_hash: string; disabled_at: string | null }>(
      'SELECT password_hash, disabled_at FROM platform_admins WHERE id = $1 FOR UPDATE',
      [admin.id]
    );
    if (
      !current.rows[0] ||
      current.rows[0].disabled_at !== null ||
      current.rows[0].password_hash !== admin.password_hash
    ) {
      throw new HttpError(401, 'Invalid email or password.');
    }
    await client.query('DELETE FROM platform_admin_sessions WHERE expires_at <= now()');
    await client.query(
      'INSERT INTO platform_admin_sessions (token_hash, admin_id, expires_at) VALUES ($1, $2, $3)',
      [tokenHash, admin.id, expiresAt]
    );
    await client.query(
      'UPDATE platform_admins SET last_login_at = now(), updated_at = now() WHERE id = $1',
      [admin.id]
    );
    await client.query(
      `INSERT INTO platform_admin_audit_log
         (id, admin_id, actor_email, action, target_type, target_id)
       VALUES ($1, $2, $3, 'admin.login', 'platform_admin', $4)`,
      [randomUUID(), admin.id, admin.email, admin.id]
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function getPlatformAdminSession(tokenHash: string) {
  const result = await registryPool.query<PlatformAdminIdentity>(
    `SELECT admins.id, admins.email, admins.full_name, admins.role, admins.must_change_password,
            admins.last_login_at, admins.created_at
       FROM platform_admin_sessions sessions
       JOIN platform_admins admins ON admins.id = sessions.admin_id
      WHERE sessions.token_hash = $1
        AND sessions.expires_at > now()
        AND admins.disabled_at IS NULL`,
    [tokenHash]
  );
  return result.rows[0] ? platformAdmin(result.rows[0]) : undefined;
}

export async function deletePlatformAdminSession(tokenHash: string) {
  await registryPool.query('DELETE FROM platform_admin_sessions WHERE token_hash = $1', [tokenHash]);
}

export async function changePlatformAdminPassword(input: {
  adminId: string;
  currentTokenHash: string;
  expectedPasswordHash: string;
  passwordHash: string;
}) {
  const client = await registryPool.connect();
  try {
    await client.query('BEGIN');
    const updated = await client.query<{ email: string }>(
      `UPDATE platform_admins
          SET password_hash = $2, must_change_password = false, updated_at = now()
        WHERE id = $1 AND password_hash = $3 AND disabled_at IS NULL
        RETURNING email`,
      [input.adminId, input.passwordHash, input.expectedPasswordHash]
    );
    const admin = updated.rows[0];
    if (!admin) throw new HttpError(409, 'Account credentials changed or the account is disabled. Sign in again.');
    await client.query(
      'DELETE FROM platform_admin_sessions WHERE admin_id = $1 AND token_hash <> $2',
      [input.adminId, input.currentTokenHash]
    );
    await client.query(
      `INSERT INTO platform_admin_audit_log
         (id, admin_id, actor_email, action, target_type, target_id)
       VALUES ($1, $2, $3, 'admin.password_changed', 'platform_admin', $2)`,
      [randomUUID(), input.adminId, admin.email]
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function recordPlatformAdminAudit(input: {
  adminId: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId?: string | null;
  details?: Record<string, unknown>;
}) {
  await registryPool.query(
    `INSERT INTO platform_admin_audit_log
       (id, admin_id, actor_email, action, target_type, target_id, details)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb)`,
    [
      randomUUID(),
      input.adminId,
      input.actorEmail,
      input.action,
      input.targetType,
      input.targetId ?? null,
      JSON.stringify(input.details ?? {}),
    ]
  );
}

export async function getPlatformOverview() {
  const [counts, databaseRows] = await Promise.all([
    registryPool.query<{
      total: number;
      active: number;
      suspended: number;
      provisioning: number;
      created_last_30_days: number;
      trial: number;
      basic: number;
      pro: number;
    }>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE status = 'active')::int AS active,
              count(*) FILTER (WHERE status = 'suspended')::int AS suspended,
              count(*) FILTER (WHERE status = 'provisioning')::int AS provisioning,
              count(*) FILTER (WHERE created_at >= now() - interval '30 days')::int AS created_last_30_days,
              count(*) FILTER (WHERE plan = 'trial')::int AS trial,
              count(*) FILTER (WHERE plan = 'basic')::int AS basic,
              count(*) FILTER (WHERE plan = 'pro')::int AS pro
         FROM tenants`
    ),
    registryPool.query<{ database_name: string }>(
      "SELECT database_name FROM tenants WHERE status IN ('active', 'suspended')"
    ),
  ]);
  const summary = counts.rows[0];
  if (!summary) throw new Error('Platform overview query returned no result.');
  const usage = await getTenantDatabaseUsage(databaseRows.rows.map((row) => row.database_name));
  let totalStorageBytes = 0;
  let missingDatabases = 0;
  for (const database of databaseRows.rows) {
    const databaseUsage = usage.get(database.database_name);
    if (!databaseUsage?.available) {
      missingDatabases += 1;
    } else {
      totalStorageBytes += databaseUsage.sizeBytes ?? 0;
    }
  }
  return {
    ...summary,
    total_storage_bytes: totalStorageBytes,
    missing_databases: missingDatabases,
  };
}

export async function listPlatformSchools(input: {
  search: string;
  status: string;
  page: number;
  pageSize: number;
}) {
  const search = input.search.trim().replace(/[\\%_]/g, '\\$&').toLowerCase();
  const status = input.status === 'all' ? null : input.status;
  const offset = (input.page - 1) * input.pageSize;
  const [items, count] = await Promise.all([
    registryPool.query<PlatformSchool & { database_name: string }>(
      `SELECT id, school_code, database_name, school_name, country, contact_email, owner_email,
              plan, status, created_at
         FROM tenants
        WHERE ($1::text = '' OR lower(COALESCE(school_name, '')) LIKE $1 || '%' ESCAPE '\\'
              OR lower(COALESCE(owner_email, '')) LIKE $1 || '%' ESCAPE '\\'
              OR lower(school_code) LIKE $1 || '%' ESCAPE '\\')
          AND ($2::text IS NULL OR status = $2)
        ORDER BY created_at DESC, id DESC
        LIMIT $3 OFFSET $4`,
      [search, status, input.pageSize, offset]
    ),
    registryPool.query<{ total: number }>(
      `SELECT count(*)::int AS total
         FROM tenants
        WHERE ($1::text = '' OR lower(COALESCE(school_name, '')) LIKE $1 || '%' ESCAPE '\\'
              OR lower(COALESCE(owner_email, '')) LIKE $1 || '%' ESCAPE '\\'
              OR lower(school_code) LIKE $1 || '%' ESCAPE '\\')
          AND ($2::text IS NULL OR status = $2)`,
      [search, status]
    ),
  ]);
  return {
    items: items.rows,
    total: count.rows[0]?.total ?? 0,
    page: input.page,
    pageSize: input.pageSize,
  };
}

export async function findPlatformSchool(id: string) {
  const result = await registryPool.query<PlatformSchool & { database_name: string }>(
    `SELECT id, school_code, database_name, school_name, country, contact_email,
            owner_email, plan, status, created_at
       FROM tenants
      WHERE id = $1`,
    [id]
  );
  return result.rows[0];
}

export async function getTenantDatabaseUsage(databaseNames: string[]) {
  const usage = new Map<string, TenantDatabaseUsage>();
  if (databaseNames.length === 0) return usage;
  if (databaseNames.some((name) => !/^school_(?:[a-z0-9_]{1,20}_)?[a-f0-9]{32}$/.test(name))) {
    throw new Error('Invalid tenant database name in registry.');
  }
  const result = await tenantCatalogPool.query<{
    database_name: string;
    available: boolean;
    size_bytes: string;
  }>(
    `SELECT datname AS database_name, datallowconn AS available,
            pg_database_size(oid)::text AS size_bytes
       FROM pg_database
      WHERE datname = ANY($1::text[])`,
    [databaseNames]
  );
  for (const row of result.rows) {
    usage.set(row.database_name, {
      available: row.available,
      sizeBytes: Number(row.size_bytes),
    });
  }
  return usage;
}

export async function findPlatformSchoolOrThrow(id: string) {
  const school = await findPlatformSchool(id);
  if (!school) throw new HttpError(404, 'School not found.');
  return school;
}

export async function updatePlatformSchoolStatus(
  input: {
    schoolId: string;
    status: 'active' | 'suspended';
    adminId: string;
    adminEmail: string;
  }
) {
  const client = await registryPool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query<{ status: string; school_name: string | null }>(
      'SELECT status, school_name FROM tenants WHERE id = $1 FOR UPDATE',
      [input.schoolId]
    );
    const school = current.rows[0];
    if (!school) throw new HttpError(404, 'School not found.');
    if (school.status === 'provisioning') {
      throw new HttpError(409, 'A school being provisioned cannot be changed.');
    }
    if (school.status === input.status) {
      await client.query('COMMIT');
      return { changed: false, school_name: school.school_name, status: input.status };
    }
    await client.query('UPDATE tenants SET status = $2 WHERE id = $1', [input.schoolId, input.status]);
    await client.query(
      `INSERT INTO platform_admin_audit_log
         (id, admin_id, actor_email, action, target_type, target_id, details)
       VALUES ($1, $2, $3, $4, 'school', $5, $6::jsonb)`,
      [
        randomUUID(),
        input.adminId,
        input.adminEmail,
        input.status === 'suspended' ? 'school.suspended' : 'school.reactivated',
        input.schoolId,
        JSON.stringify({ school_name: school.school_name, previous_status: school.status, status: input.status }),
      ]
    );
    await client.query('COMMIT');
    return { changed: true, school_name: school.school_name, status: input.status };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function listPlatformAdmins() {
  const result = await registryPool.query<PlatformAdminIdentity & { disabled_at: string | null }>(
    `SELECT id, email, full_name, role, disabled_at, last_login_at, created_at
       FROM platform_admins
      ORDER BY disabled_at NULLS FIRST, created_at DESC`
  );
  return result.rows.map((row) => ({
    id: row.id,
    email: row.email,
    full_name: row.full_name,
    role: row.role,
    active: row.disabled_at === null,
    last_login_at: row.last_login_at,
    created_at: row.created_at,
  }));
}

export async function createPlatformAdmin(input: {
  email: string;
  fullName: string;
  passwordHash: string;
  role: PlatformAdminRole;
  actorId: string;
  actorEmail: string;
}) {
  const client = await registryPool.connect();
  const id = randomUUID();
  try {
    await client.query('BEGIN');
    const inserted = await client.query<PlatformAdminIdentity>(
      `INSERT INTO platform_admins (id, email, full_name, password_hash, role, created_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, email, full_name, role, must_change_password, last_login_at, created_at`,
      [id, input.email, input.fullName, input.passwordHash, input.role, input.actorId]
    );
    const admin = inserted.rows[0];
    if (!admin) throw new Error('Platform admin account was not created.');
    await client.query(
      `INSERT INTO platform_admin_audit_log
         (id, admin_id, actor_email, action, target_type, target_id, details)
       VALUES ($1, $2, $3, 'admin.created', 'platform_admin', $4, $5::jsonb)`,
      [randomUUID(), input.actorId, input.actorEmail, id, JSON.stringify({ email: input.email, role: input.role })]
    );
    await client.query('COMMIT');
    return admin;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function updatePlatformAdminStatus(input: {
  targetAdminId: string;
  active: boolean;
  actorId: string;
  actorEmail: string;
}) {
  if (input.targetAdminId === input.actorId && !input.active) {
    throw new HttpError(400, 'You cannot deactivate your own account.');
  }
  const client = await registryPool.connect();
  try {
    await client.query('BEGIN');
    const current = await client.query<{ email: string; role: PlatformAdminRole; disabled_at: string | null }>(
      'SELECT email, role, disabled_at FROM platform_admins WHERE id = $1 FOR UPDATE',
      [input.targetAdminId]
    );
    const target = current.rows[0];
    if (!target) throw new HttpError(404, 'Platform admin not found.');
    const wasActive = target.disabled_at === null;
    if (wasActive === input.active) {
      await client.query('COMMIT');
      return { changed: false, email: target.email, active: input.active };
    }
    if (!input.active && target.role === 'super_admin') {
      await client.query("SELECT pg_advisory_xact_lock(hashtext('platform-admin-superadmin-disable'))");
      const activeCount = await client.query<{ count: number }>(
        `SELECT count(*)::int AS count
           FROM platform_admins
          WHERE role = 'super_admin' AND disabled_at IS NULL`
      );
      if ((activeCount.rows[0]?.count ?? 0) <= 1) {
        throw new HttpError(409, 'The last active super-admin cannot be deactivated.');
      }
    }
    await client.query(
      'UPDATE platform_admins SET disabled_at = $2, updated_at = now() WHERE id = $1',
      [input.targetAdminId, input.active ? null : new Date()]
    );
    if (!input.active) {
      await client.query('DELETE FROM platform_admin_sessions WHERE admin_id = $1', [input.targetAdminId]);
    }
    await client.query(
      `INSERT INTO platform_admin_audit_log
         (id, admin_id, actor_email, action, target_type, target_id, details)
       VALUES ($1, $2, $3, $4, 'platform_admin', $5, $6::jsonb)`,
      [
        randomUUID(),
        input.actorId,
        input.actorEmail,
        input.active ? 'admin.activated' : 'admin.deactivated',
        input.targetAdminId,
        JSON.stringify({ email: target.email, role: target.role }),
      ]
    );
    await client.query('COMMIT');
    return { changed: true, email: target.email, active: input.active };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function resetPlatformAdminPassword(input: {
  targetAdminId: string;
  passwordHash: string;
  actorId: string;
  actorEmail: string;
}) {
  const client = await registryPool.connect();
  try {
    await client.query('BEGIN');
    const target = await client.query<{ email: string; disabled_at: string | null }>(
      'SELECT email, disabled_at FROM platform_admins WHERE id = $1 FOR UPDATE',
      [input.targetAdminId]
    );
    if (!target.rows[0]) throw new HttpError(404, 'Platform admin not found.');
    await client.query(
      `UPDATE platform_admins
          SET password_hash = $2, must_change_password = true, updated_at = now()
        WHERE id = $1`,
      [input.targetAdminId, input.passwordHash]
    );
    await client.query('DELETE FROM platform_admin_sessions WHERE admin_id = $1', [input.targetAdminId]);
    await client.query(
      `INSERT INTO platform_admin_audit_log
         (id, admin_id, actor_email, action, target_type, target_id, details)
       VALUES ($1, $2, $3, 'admin.password_reset', 'platform_admin', $4, $5::jsonb)`,
      [
        randomUUID(),
        input.actorId,
        input.actorEmail,
        input.targetAdminId,
        JSON.stringify({ email: target.rows[0].email }),
      ]
    );
    await client.query('COMMIT');
    return { email: target.rows[0].email, active: target.rows[0].disabled_at === null };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function listPlatformAudit(input: { page: number; pageSize: number }) {
  const offset = (input.page - 1) * input.pageSize;
  const [items, count] = await Promise.all([
    registryPool.query(
      `SELECT id, admin_id, actor_email, action, target_type, target_id, details, created_at
         FROM platform_admin_audit_log
        ORDER BY created_at DESC, id DESC
        LIMIT $1 OFFSET $2`,
      [input.pageSize, offset]
    ),
    registryPool.query<{ total: number }>('SELECT count(*)::int AS total FROM platform_admin_audit_log'),
  ]);
  return {
    items: items.rows,
    total: count.rows[0]?.total ?? 0,
    page: input.page,
    pageSize: input.pageSize,
  };
}

export async function setPlatformAdminAudit(
  adminId: string,
  actorEmail: string,
  action: string,
  targetId: string
) {
  await recordPlatformAdminAudit({
    adminId,
    actorEmail,
    action,
    targetType: 'platform_admin',
    targetId,
  });
}
