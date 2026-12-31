import pg from 'pg';
import { env } from '../config/env.js';
import { registryConnectionUrl } from './tenant-credentials.js';

const { Pool } = pg;

export const registryPool = new Pool({
  connectionString: registryConnectionUrl(env.DATABASE_URL),
  ssl: env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : false,
  max: 5,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 5_000,
});

registryPool.on('error', (error) => {
  console.error('Unexpected tenant registry database pool error', error);
});
