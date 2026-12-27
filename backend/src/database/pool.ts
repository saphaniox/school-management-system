import type { PoolClient, QueryResultRow } from 'pg';
import { queryTenant, withTenantTransaction } from './tenant-pools.js';

export const pool = {
  query: <Row extends QueryResultRow = QueryResultRow>(text: string, values?: unknown[]) =>
    queryTenant<Row>(text, values),
};

export async function inTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  return withTenantTransaction(work);
}
