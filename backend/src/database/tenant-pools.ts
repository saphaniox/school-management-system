import pg from 'pg';
import type { QueryResult, QueryResultRow } from 'pg';
import { env } from '../config/env.js';
import { requireTenantContext } from './tenant-context.js';
import { tenantConnectionUrl } from './tenant-credentials.js';
import { HttpError } from '../utils/http-error.js';

const { Pool } = pg;
const pools = new Map<string, { pool: pg.Pool; databaseName: string; lastUsed: number }>();
const maxCachedPools = 24;

function getTenantPool(tenant: ReturnType<typeof requireTenantContext>) {
  const cached = pools.get(tenant.id);
  if (cached) {
    if (cached.databaseName !== tenant.databaseName) throw new Error('Tenant database context mismatch.');
    cached.lastUsed = Date.now();
    return cached.pool;
  }

  if (pools.size >= maxCachedPools) {
    const idle = [...pools.entries()]
      .filter(([, entry]) => entry.pool.idleCount === entry.pool.totalCount)
      .sort((a, b) => a[1].lastUsed - b[1].lastUsed)[0];
    if (idle) {
      pools.delete(idle[0]);
      void idle[1].pool.end().catch((error: unknown) => {
        console.error('Failed to close an idle school database pool', error);
      });
    } else {
      throw new HttpError(503, 'School database capacity is temporarily busy. Please retry.');
    }
  }

  const pool = new Pool({
    connectionString: tenantConnectionUrl(env.TENANT_DATABASE_URL, tenant),
    ssl: env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : false,
    max: 2,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });
  pool.on('error', (error) => {
    console.error('Unexpected school database pool error', error);
  });
  pools.set(tenant.id, { pool, databaseName: tenant.databaseName, lastUsed: Date.now() });
  return pool;
}

async function queryWithTenant<Row extends QueryResultRow = QueryResultRow>(
  tenant: ReturnType<typeof requireTenantContext>,
  text: string,
  values: unknown[] = []
): Promise<QueryResult<Row>> {
  const client = await getTenantPool(tenant).connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.school_id', $1, true)", [tenant.id]);
    const result = await client.query<Row>(text, values);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function queryTenant<Row extends QueryResultRow = QueryResultRow>(
  text: string,
  values: unknown[] = []
): Promise<QueryResult<Row>> {
  return queryWithTenant(requireTenantContext(), text, values);
}

export async function withTenantTransaction<T>(
  work: (client: pg.PoolClient) => Promise<T>
): Promise<T> {
  const tenant = requireTenantContext();
  const client = await getTenantPool(tenant).connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.school_id', $1, true)", [tenant.id]);
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

export async function closeTenantPools() {
  const activePools = [...pools.values()].map(({ pool }) => pool);
  pools.clear();
  await Promise.all(activePools.map((pool) => pool.end()));
}
