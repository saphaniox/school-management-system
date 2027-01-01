import type { PoolClient } from 'pg';

export async function writeAudit(
  client: PoolClient,
  input: { schoolId: string; actorId: string; action: string; entity: string; entityId?: string; details?: Record<string, unknown> }
) {
  await client.query(
    `INSERT INTO audit_logs (school_id, actor_id, action, entity, entity_id, details)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
    [input.schoolId, input.actorId, input.action, input.entity, input.entityId ?? null, JSON.stringify(input.details ?? {})]
  );
}
