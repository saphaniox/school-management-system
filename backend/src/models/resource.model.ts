import type { PoolClient } from 'pg';
import { pool } from '../database/pool.js';
import { writeAudit } from './audit.model.js';
import type { ResourceDefinition } from '../services/resource-definitions.js';
import { teacherResourceScope } from '../services/resource-access.js';
import { inTransaction } from '../database/pool.js';
import { calculateTax } from '../utils/money.js';
import { HttpError } from '../utils/http-error.js';
import { canEditStaffNumber } from '../utils/staff-number.js';
import { allocateStudentId } from './student-id.model.js';
import { resolveStaffNumber } from './staff-number.model.js';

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
    if (definition.table === 'class_timetable_entries') {
      await assertTimetableSlotAvailable(client, schoolId, payload);
    }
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
    let createPayload = payload;
    if (definition.table === 'students') {
      createPayload = { ...payload, admission_no: await allocateStudentId(client, schoolId) };
    } else if (definition.table === 'staff') {
      createPayload = { ...payload, staff_no: await resolveStaffNumber(client, schoolId) };
    }
    const fields = Object.keys(createPayload);
    const columns = ['school_id', ...fields];
    const values = [schoolId, ...fields.map((field) => createPayload[field])];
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
    if (definition.table === 'students') {
      const student = row as { class_id?: string | null; status?: string };
      await client.query(
        `INSERT INTO student_lifecycle_events (school_id, student_id, event_type, to_class_id, to_status, recorded_by)
         VALUES ($1, $2, 'admitted', $3, $4, $5)`,
        [schoolId, row.id, student.class_id ?? null, student.status ?? 'active', actorId]
      );
    }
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
    let updatePayload = payload;
    if (definition.table === 'staff' && Object.hasOwn(payload, 'staff_no')) {
      if (!canEditStaffNumber(actorRole)) {
        throw new HttpError(403, 'Only school directors and admins can edit staff numbers.');
      }
      updatePayload = {
        ...payload,
        staff_no: await resolveStaffNumber(client, schoolId, payload.staff_no as string | null, id),
      };
    }
    let previousStudent: { class_id: string | null; status: string } | undefined;
    if (definition.table === 'students') {
      const existing = await client.query<{ class_id: string | null; status: string }>(
        'SELECT class_id, status FROM students WHERE id = $1 AND school_id = $2 FOR UPDATE',
        [id, schoolId]
      );
      previousStudent = existing.rows[0];
    }
    if (definition.table === 'class_timetable_entries') {
      const existing = await client.query<Record<string, unknown>>(
        'SELECT class_id, staff_id, day_of_week, starts_at, ends_at FROM class_timetable_entries WHERE id = $1 AND school_id = $2 FOR UPDATE',
        [id, schoolId]
      );
      if (existing.rows[0]) await assertTimetableSlotAvailable(client, schoolId, { ...existing.rows[0], ...payload }, id);
    }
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
    const fields = Object.keys(updatePayload);
    const assignments = fields.map((field, index) => `${field} = $${index + 1}`);
    const values = [...fields.map((field) => updatePayload[field]), id, schoolId];
    const result = await client.query(
      `UPDATE ${definition.table}
          SET ${assignments.join(', ')}
        WHERE id = $${fields.length + 1} AND school_id = $${fields.length + 2}
        RETURNING ${definition.select}`,
      values
    );
    const row = result.rows[0] as { id?: string } | undefined;
    if (!row) return null;
    if (previousStudent) {
      const updatedStudent = row as { class_id: string | null; status: string };
      if (previousStudent.class_id !== updatedStudent.class_id) {
        await client.query(
          `INSERT INTO student_lifecycle_events (school_id, student_id, event_type, from_class_id, to_class_id, from_status, to_status, recorded_by)
           VALUES ($1, $2, 'class_changed', $3, $4, $5, $6, $7)`,
          [schoolId, id, previousStudent.class_id, updatedStudent.class_id, previousStudent.status, updatedStudent.status, actorId]
        );
      }
      if (previousStudent.status !== updatedStudent.status) {
        await client.query(
          `INSERT INTO student_lifecycle_events (school_id, student_id, event_type, from_class_id, to_class_id, from_status, to_status, recorded_by)
           VALUES ($1, $2, 'status_changed', $3, $4, $5, $6, $7)`,
          [schoolId, id, previousStudent.class_id, updatedStudent.class_id, previousStudent.status, updatedStudent.status, actorId]
        );
      }
    }
    await writeAudit(client, {
      schoolId,
      actorId,
      action: 'update',
      entity: definition.table,
      entityId: id,
      ...(definition.table === 'students' ? { details: { fields: Object.keys(updatePayload) } } : {}),
    });
    return row;
  });
}

async function assertTimetableSlotAvailable(
  client: PoolClient,
  schoolId: string,
  entry: Record<string, unknown>,
  excludeId?: string
) {
  const classId = entry.class_id;
  const day = entry.day_of_week;
  const start = entry.starts_at;
  const end = entry.ends_at;
  if (typeof classId !== 'string' || typeof day !== 'number' || typeof start !== 'string' || typeof end !== 'string') return;
  await client.query("SELECT pg_advisory_xact_lock(hashtext($1), hashtext('school_timetable'))", [schoolId]);
  const collision = await client.query(
    `SELECT 1 FROM class_timetable_entries
      WHERE school_id = $1 AND day_of_week = $2
        AND ($5::uuid IS NULL OR id <> $5::uuid)
        AND starts_at < $4::time AND ends_at > $3::time
        AND (effective_until IS NULL OR $8::date IS NULL OR effective_until >= $8::date)
        AND (effective_from IS NULL OR $9::date IS NULL OR effective_from <= $9::date)
        AND (class_id = $6::uuid OR ($7::uuid IS NOT NULL AND staff_id = $7::uuid)
             OR ($10::text IS NOT NULL AND lower(room) = lower($10::text)))
      LIMIT 1`,
    [schoolId, day, start, end, excludeId ?? null, classId, typeof entry.staff_id === 'string' ? entry.staff_id : null, entry.effective_from ?? null, entry.effective_until ?? null, typeof entry.room === 'string' ? entry.room : null]
  );
  if (collision.rowCount) throw new HttpError(409, 'This time overlaps another class or teacher timetable entry.');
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
    if (definition.table === 'students') {
      const existing = await client.query<{ class_id: string | null; status: string }>(
        'SELECT class_id, status FROM students WHERE id = $1 AND school_id = $2 FOR UPDATE',
        [id, schoolId]
      );
      const student = existing.rows[0];
      if (!student) return false;
      if (student.status !== 'active') throw new HttpError(409, 'Only active students can be withdrawn. Their current status and history must be kept.');
      if (student.class_id) {
        await client.query(
          `INSERT INTO student_lifecycle_events (school_id, student_id, event_type, from_class_id, from_status, to_status, details, recorded_by)
           VALUES ($1, $2, 'class_changed', $3, $4, 'withdrawn', 'Class assignment closed on withdrawal.', $5)`,
          [schoolId, id, student.class_id, student.status, actorId]
        );
      }
      await client.query('UPDATE students SET status = \'withdrawn\', class_id = NULL WHERE id = $1 AND school_id = $2', [id, schoolId]);
      await client.query(
        `INSERT INTO student_lifecycle_events (school_id, student_id, event_type, from_class_id, from_status, to_status, details, recorded_by)
         VALUES ($1, $2, 'status_changed', $3, NULL, 'withdrawn', 'Student withdrawn from the school.', $4)`,
        [schoolId, id, student.class_id, actorId]
      );
      await writeAudit(client, { schoolId, actorId, action: 'withdraw', entity: 'students', entityId: id });
      return true;
    }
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

export async function listStudentLifecycleEvents(schoolId: string, studentId: string, actorRole: string, teacherUserId?: string) {
  const studentResult = await pool.query(
    `SELECT st.id, st.admission_no, st.first_name, st.last_name, st.status, st.created_at,
            st.class_id, c.name AS class_name
       FROM students st LEFT JOIN classes c ON c.id = st.class_id AND c.school_id = st.school_id
      WHERE st.school_id = $1 AND st.id = $2
        AND ($3::uuid IS NULL OR EXISTS (
          SELECT 1 FROM classes owned
          JOIN staff sf ON sf.id = owned.class_teacher_id AND sf.school_id = owned.school_id
          WHERE owned.id = st.class_id AND owned.school_id = st.school_id AND sf.user_id = $3
        ))`,
    [schoolId, studentId, teacherUserId ?? null]
  );
  const student = studentResult.rows[0];
  if (!student) return null;
  const eventQueries = [pool.query(
    `SELECT e.id, e.event_type, e.effective_date, e.from_class_id, e.to_class_id,
            e.from_status, e.to_status, e.details, e.created_at,
            concat_ws(' ', u.full_name) AS recorded_by_name,
            fc.name AS from_class_name, tc.name AS to_class_name
       FROM student_lifecycle_events e
       LEFT JOIN users u ON u.id = e.recorded_by AND u.school_id = e.school_id
       LEFT JOIN classes fc ON fc.id = e.from_class_id AND fc.school_id = e.school_id
       LEFT JOIN classes tc ON tc.id = e.to_class_id AND tc.school_id = e.school_id
      WHERE e.school_id = $1 AND e.student_id = $2
        AND ($3::uuid IS NULL OR EXISTS (
          SELECT 1 FROM students st JOIN classes c ON c.id = st.class_id AND c.school_id = st.school_id
          JOIN staff sf ON sf.id = c.class_teacher_id AND sf.school_id = c.school_id
          WHERE st.id = e.student_id AND st.school_id = e.school_id AND sf.user_id = $3
        ))
      ORDER BY e.effective_date DESC, e.created_at DESC`,
    [schoolId, studentId, teacherUserId ?? null]
  )];
  if (actorRole !== 'bursar') eventQueries.push(pool.query(
    `SELECT id, 'attendance'::text AS event_type, date AS effective_date,
            concat('Attendance marked ', status) AS title, NULL::text AS details, created_at
       FROM attendance WHERE school_id = $1 AND student_id = $2 ORDER BY date DESC LIMIT 500`,
    [schoolId, studentId]
  ));
  if (actorRole !== 'bursar') eventQueries.push(pool.query(
    `SELECT a.id::text AS id, 'record_change'::text AS event_type,
            a.created_at::date AS effective_date, 'Student details updated'::text AS title,
            concat('Updated fields ', COALESCE(a.details->'fields', '[]'::jsonb)::text, ' · by ', COALESCE(u.full_name, 'school administrator')) AS details,
            a.created_at
       FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id AND u.school_id = a.school_id
      WHERE a.school_id = $1 AND a.entity = 'students' AND a.entity_id = $2 AND a.action = 'update'
      ORDER BY a.created_at DESC LIMIT 500`,
    [schoolId, studentId]
  ));
  if (actorRole !== 'bursar') eventQueries.push(pool.query(
    `SELECT m.id, 'result'::text AS event_type, COALESCE(e.exam_date, m.created_at::date) AS effective_date,
            concat('Result: ', e.name) AS title,
            concat(COALESCE(m.score::text, 'Not graded'), ' / ', e.max_marks::text) AS details,
            m.created_at
       FROM marks m JOIN exams e ON e.id = m.exam_id AND e.school_id = m.school_id
      WHERE m.school_id = $1 AND m.student_id = $2 ORDER BY COALESCE(e.exam_date, m.created_at::date) DESC LIMIT 500`,
    [schoolId, studentId]
  ));
  if (['school_owner', 'school_admin', 'bursar'].includes(actorRole)) eventQueries.push(pool.query(
    `SELECT id, 'fee'::text AS event_type, created_at::date AS effective_date,
            concat('Fee statement: ', category) AS title,
            concat(status, ' · ', total_amount::text, ' (paid ', paid_amount::text, ')') AS details,
            created_at
       FROM invoices WHERE school_id = $1 AND student_id = $2 ORDER BY created_at DESC LIMIT 500`,
    [schoolId, studentId]
  ));
  if (actorRole !== 'bursar') eventQueries.push(pool.query(
    `SELECT l.id, 'library'::text AS event_type,
            COALESCE(l.returned_at::date, l.due_date) AS effective_date,
            CASE WHEN l.returned_at IS NULL THEN concat('Library book checked out: ', b.title)
                 ELSE concat('Library book returned: ', b.title) END AS title,
            concat('Due ', l.due_date::text,
                   CASE WHEN l.returned_at IS NULL AND l.due_date < CURRENT_DATE THEN ' · overdue' ELSE '' END) AS details,
            COALESCE(l.returned_at, l.created_at) AS created_at
       FROM library_loans l JOIN library_books b ON b.id = l.book_id AND b.school_id = l.school_id
      WHERE l.school_id = $1 AND l.student_id = $2 ORDER BY l.created_at DESC LIMIT 500`,
    [schoolId, studentId]
  ));
  if (['school_owner', 'school_admin', 'bursar'].includes(actorRole)) eventQueries.push(pool.query(
    `SELECT id, 'payment'::text AS event_type, paid_at::date AS effective_date,
            'Payment recorded'::text AS title,
            concat(transaction_currency, ' ', transaction_amount::text, ' · ', method) AS details,
            created_at
       FROM payments WHERE school_id = $1 AND student_id = $2 ORDER BY paid_at DESC LIMIT 500`,
    [schoolId, studentId]
  ));
  const results = await Promise.all(eventQueries);
  const events = results.flatMap((result) => result.rows).sort((a, b) =>
    String(b.effective_date).localeCompare(String(a.effective_date)) || String(b.created_at).localeCompare(String(a.created_at))
  );
  return { student, events };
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
    await client.query('UPDATE school_events SET class_id = NULL WHERE school_id = $1 AND class_id = $2', [schoolId, id]);
    await client.query('DELETE FROM class_timetable_entries WHERE school_id = $1 AND class_id = $2', [schoolId, id]);
  }
  if (table === 'staff') {
    await client.query('UPDATE classes SET class_teacher_id = NULL WHERE school_id = $1 AND class_teacher_id = $2', [schoolId, id]);
    await client.query('UPDATE class_timetable_entries SET staff_id = NULL WHERE school_id = $1 AND staff_id = $2', [schoolId, id]);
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
    await client.query('UPDATE class_timetable_entries SET subject_id = NULL WHERE school_id = $1 AND subject_id = $2', [schoolId, id]);
  }
}
