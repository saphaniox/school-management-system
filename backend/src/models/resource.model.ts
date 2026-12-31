import type { PoolClient } from 'pg';
import { pool } from '../database/pool.js';
import { writeAudit } from './audit.model.js';
import type { ResourceDefinition } from '../services/resource-definitions.js';
import { teacherResourceScope } from '../services/resource-access.js';
import { inTransaction } from '../database/pool.js';
import { calculateTax } from '../utils/money.js';
import { HttpError } from '../utils/http-error.js';

export async function listResource(
  definition: ResourceDefinition,
  schoolId: string,
  filters: Record<string, string>,
  orderBy: string,
  limit: number,
  page?: number,
  search?: string,
  teacherUserId?: string,
  selectOverride?: string
) {
  const select = selectOverride ?? definition.select;
  const values: unknown[] = teacherUserId ? [schoolId, teacherUserId] : [schoolId];
  const where = ['school_id = $1'];
  if (teacherUserId) {
    const scope = teacherResourceScope(definition.table);
    if (scope) where.push(scope);
  }
  const stableOrderBy = `${orderBy}, id ASC`;
  for (const [field, value] of Object.entries(filters)) {
    values.push(value);
    where.push(`${field} = $${values.length}`);
  }
  if (search && definition.searchFields?.length) {
    values.push(`%${search}%`);
    const searchParameter = values.length;
    where.push(`(${definition.searchFields.map((field) => `${field} ILIKE $${searchParameter}`).join(' OR ')})`);
  }
  const whereClause = where.join(' AND ');

  if (page === undefined) {
    values.push(limit);
    const result = await pool.query(
      `SELECT ${select} FROM ${definition.table}
        WHERE ${whereClause}
        ORDER BY ${stableOrderBy}
        LIMIT $${values.length}`,
      values
    );
    return result.rows;
  }

  const countValues = [...values];
  const offset = (page - 1) * limit;
  values.push(limit, offset);
  const [result, countResult] = await Promise.all([
    pool.query(
      `SELECT ${select} FROM ${definition.table}
        WHERE ${whereClause}
        ORDER BY ${stableOrderBy}
        LIMIT $${values.length - 1} OFFSET $${values.length}`,
      values
    ),
    pool.query<{ total: number }>(
      `SELECT count(*)::int AS total FROM ${definition.table} WHERE ${whereClause}`,
      countValues
    ),
  ]);
  return {
    items: result.rows,
    total: countResult.rows[0]?.total ?? 0,
    page,
    pageSize: limit,
  };
}

export async function createResource(
  definition: ResourceDefinition,
  schoolId: string,
  actorId: string,
  actorRole: string,
  payload: Record<string, unknown>
) {
  return inTransaction(async (client) => {
    if (definition.table === 'exams' && actorRole === 'teacher') {
      const classId = payload.class_id;
      if (typeof classId !== 'string' || !await teacherOwnsClass(client, schoolId, actorId, classId)) {
        throw new HttpError(403, 'Teachers can only create exams for their assigned classes.');
      }
    }
    if (definition.table === 'academic_terms' && payload.is_current === true) {
      await client.query('UPDATE academic_terms SET is_current = false WHERE school_id = $1', [schoolId]);
    }
    if (definition.table === 'invoices') {
      await client.query('SELECT id FROM schools WHERE id = $1 FOR SHARE', [schoolId]);
      const taxRateId = payload.tax_rate_id as string | null | undefined;
      const taxRateResult = taxRateId
        ? await client.query<{ id: string; name: string; rate: string; is_inclusive: boolean }>(
            `SELECT id, name, rate, is_inclusive
               FROM tax_rates
              WHERE id = $1 AND school_id = $2 AND is_active = true
              FOR SHARE`,
            [taxRateId, schoolId]
          )
        : null;
      if (taxRateId && !taxRateResult?.rows[0]) {
        throw new HttpError(400, 'The selected tax rate is unavailable.');
      }
      const taxRate = taxRateResult?.rows[0];
      const calculated = calculateTax(
        Number(payload.total_amount),
        taxRate ? Number(taxRate.rate) : 0,
        taxRate?.is_inclusive ?? false
      );
      const result = await client.query(
        `INSERT INTO invoices
           (school_id, student_id, term_id, subtotal_amount, tax_amount, total_amount,
            tax_rate_id, tax_name, tax_rate, category)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING *`,
        [
          schoolId,
          payload.student_id,
          payload.term_id ?? null,
          calculated.subtotal,
          calculated.tax,
          calculated.total,
          taxRate?.id ?? null,
          taxRate?.name ?? null,
          taxRate?.rate ?? 0,
          payload.category ?? 'tuition',
        ]
      );
      const row = result.rows[0] as { id?: string };
      if (!row?.id) throw new Error('Database insert did not return a record ID.');
      await writeAudit(client, {
        schoolId,
        actorId,
        action: 'create',
        entity: 'invoices',
        entityId: row.id,
      });
      return row;
    }
    const fields = Object.keys(payload);
    const columns = ['school_id', ...fields];
    const values = [schoolId, ...fields.map((field) => payload[field])];
    const placeholders = values.map((_, index) => `$${index + 1}`);
    const result = await client.query(
      `INSERT INTO ${definition.table} (${columns.join(', ')})
       VALUES (${placeholders.join(', ')}) RETURNING ${definition.select}`,
      values
    );
    const row = result.rows[0] as { id?: string };
    if (!row?.id) throw new Error('Database insert did not return a record ID.');
    await writeAudit(client, {
      schoolId,
      actorId,
      action: 'create',
      entity: definition.table,
      entityId: row.id,
    });
    return row;
  });
}

export async function updateResource(
  definition: ResourceDefinition,
  schoolId: string,
  actorId: string,
  actorRole: string,
  id: string,
  payload: Record<string, unknown>
) {
  return inTransaction(async (client) => {
    if (definition.table === 'exams' && actorRole === 'teacher') {
      const existing = await client.query<{ class_id: string | null }>(
        'SELECT class_id FROM exams WHERE id = $1 AND school_id = $2 FOR UPDATE',
        [id, schoolId]
      );
      const oldClassId = existing.rows[0]?.class_id;
      const nextClassId = payload.class_id === undefined ? oldClassId : payload.class_id;
      if (
        !oldClassId || typeof nextClassId !== 'string' ||
        !await teacherOwnsClass(client, schoolId, actorId, oldClassId) ||
        !await teacherOwnsClass(client, schoolId, actorId, nextClassId)
      ) {
        throw new HttpError(403, 'Teachers can only edit exams for their assigned classes.');
      }
    }
    if (definition.table === 'tax_rates' && payload.is_active === false) {
      const assignedFees = await client.query(
        'SELECT 1 FROM fee_structures WHERE school_id = $1 AND tax_rate_id = $2 LIMIT 1',
        [schoolId, id]
      );
      if (assignedFees.rowCount) {
        throw new HttpError(409, 'Reassign this tax rate from fee items before deactivating it.');
      }
    }
    if (definition.table === 'academic_terms' && payload.is_current === true) {
      const target = await client.query(
        'SELECT id FROM academic_terms WHERE id = $1 AND school_id = $2 FOR UPDATE',
        [id, schoolId]
      );
      if (!target.rowCount) return null;
      await client.query(
        'UPDATE academic_terms SET is_current = false WHERE school_id = $1 AND id <> $2',
        [schoolId, id]
      );
    }
    const fields = Object.keys(payload);
    const assignments = fields.map((field, index) => `${field} = $${index + 1}`);
    const values = [...fields.map((field) => payload[field]), id, schoolId];
    const result = await client.query(
      `UPDATE ${definition.table}
          SET ${assignments.join(', ')}
        WHERE id = $${fields.length + 1} AND school_id = $${fields.length + 2}
        RETURNING ${definition.select}`,
      values
    );
    const row = result.rows[0] as { id?: string } | undefined;
    if (!row) return null;
    await writeAudit(client, {
      schoolId,
      actorId,
      action: 'update',
      entity: definition.table,
      entityId: id,
    });
    return row;
  });
}

async function teacherOwnsClass(client: PoolClient, schoolId: string, teacherUserId: string, classId: string) {
  const assigned = await client.query(
    `SELECT 1 FROM classes c JOIN staff s ON s.id = c.class_teacher_id AND s.school_id = c.school_id
      WHERE c.id = $1 AND c.school_id = $2 AND s.user_id = $3`,
    [classId, schoolId, teacherUserId]
  );
  return Boolean(assigned.rowCount);
}

export async function deleteResource(
  definition: ResourceDefinition,
  schoolId: string,
  actorId: string,
  id: string
) {
  return inTransaction(async (client) => {
    await prepareRelatedRecordsForDelete(client, definition.table, schoolId, id);
    const result = await client.query(
      `DELETE FROM ${definition.table} WHERE id = $1 AND school_id = $2 RETURNING id`,
      [id, schoolId]
    );
    if (!result.rowCount) return false;
    await writeAudit(client, {
      schoolId,
      actorId,
      action: 'delete',
      entity: definition.table,
      entityId: id,
    });
    return true;
  });
}

async function prepareRelatedRecordsForDelete(
  client: PoolClient,
  table: string,
  schoolId: string,
  id: string
) {
  if (table === 'classes') {
    await client.query('UPDATE students SET class_id = NULL WHERE school_id = $1 AND class_id = $2', [schoolId, id]);
    await client.query('UPDATE attendance SET class_id = NULL WHERE school_id = $1 AND class_id = $2', [schoolId, id]);
    await client.query('UPDATE exams SET class_id = NULL WHERE school_id = $1 AND class_id = $2', [schoolId, id]);
    await client.query('UPDATE fee_structures SET class_id = NULL WHERE school_id = $1 AND class_id = $2', [schoolId, id]);
  }
  if (table === 'staff') {
    await client.query('UPDATE classes SET class_teacher_id = NULL WHERE school_id = $1 AND class_teacher_id = $2', [schoolId, id]);
    const staff = await client.query(
      'SELECT user_id FROM staff WHERE id = $1 AND school_id = $2 FOR UPDATE',
      [id, schoolId]
    );
    const userId = staff.rows[0]?.user_id as string | null | undefined;
    if (userId) {
      await client.query(
        'UPDATE users SET disabled_at = now() WHERE id = $1 AND school_id = $2',
        [userId, schoolId]
      );
      await client.query('DELETE FROM sessions WHERE user_id = $1', [userId]);
    }
  }
  if (table === 'academic_terms') {
    await client.query('UPDATE exams SET term_id = NULL WHERE school_id = $1 AND term_id = $2', [schoolId, id]);
    await client.query('UPDATE fee_structures SET term_id = NULL WHERE school_id = $1 AND term_id = $2', [schoolId, id]);
    await client.query('UPDATE invoices SET term_id = NULL WHERE school_id = $1 AND term_id = $2', [schoolId, id]);
  }
  if (table === 'subjects') {
    await client.query('UPDATE exams SET subject_id = NULL WHERE school_id = $1 AND subject_id = $2', [schoolId, id]);
  }
}
