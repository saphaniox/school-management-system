import { inTransaction, pool } from '../database/pool.js';
import { writeAudit } from './audit.model.js';
import { localeForCountry } from '../utils/regional-data.js';
import { HttpError } from '../utils/http-error.js';

const editableColumns = [
  'name', 'short_name', 'country', 'currency', 'timezone', 'week_start_day',
  'grading_scale', 'grading_bands', 'motto', 'address', 'phone', 'email',
];

export async function updateSchool(
  schoolId: string,
  actorId: string,
  payload: Record<string, unknown>
) {
  const fields = editableColumns.filter((field) => Object.prototype.hasOwnProperty.call(payload, field));
  if (!fields.length) return null;
  return inTransaction(async (client) => {
    const values = fields.map((field) =>
      field === 'grading_bands' ? JSON.stringify(payload[field]) : payload[field]
    );
    const assignments = fields.map((field, index) => `${field} = $${index + 1}`);
    if (fields.includes('currency')) {
      const currentSchool = await client.query<{ currency: string }>(
        'SELECT currency FROM schools WHERE id = $1 FOR UPDATE',
        [schoolId]
      );
      if (currentSchool.rows[0] && currentSchool.rows[0].currency !== payload.currency) {
        const financialRecords = await client.query(
          `SELECT 1 FROM invoices WHERE school_id = $1
           UNION ALL
           SELECT 1 FROM payments WHERE school_id = $1
           LIMIT 1`,
          [schoolId]
        );
        if (financialRecords.rowCount) {
          throw new HttpError(409, 'School currency cannot be changed after invoices have been recorded.');
        }
      }
    }
    if (fields.includes('country')) {
      values.push(localeForCountry(String(payload.country)));
      assignments.push(`locale = $${values.length}`);
    }
    values.push(schoolId);
    const schoolIdParameter = values.length;
    const result = await client.query(
      `UPDATE schools SET ${assignments.join(', ')}
        WHERE id = $${schoolIdParameter}
        RETURNING id, name, short_name, country, currency, grading_scale, grading_bands, timezone, locale, week_start_day,
                  motto, address, phone, email, logo_url, plan, status, created_at`,
      values
    );
    if (!result.rows[0]) return null;
    await writeAudit(client, {
      schoolId,
      actorId,
      action: 'update',
      entity: 'school',
      entityId: schoolId,
    });
    return result.rows[0];
  });
}

export async function getDashboard(schoolId: string, date: string | null, includeFinance: boolean) {
  const [students, classes, attendance, fees] = await Promise.all([
    pool.query<{ count: number }>(
      "SELECT count(*)::int AS count FROM students WHERE school_id = $1 AND status = 'active'",
      [schoolId]
    ),
    pool.query<{ count: number }>('SELECT count(*)::int AS count FROM classes WHERE school_id = $1', [schoolId]),
    pool.query<{ total: number; present: number }>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE status IN ('present', 'late'))::int AS present
         FROM attendance
        WHERE school_id = $1
          AND date = COALESCE(
            $2::date,
            (SELECT (CURRENT_TIMESTAMP AT TIME ZONE timezone)::date FROM schools WHERE id = $1)
          )`,
      [schoolId, date]
    ),
    includeFinance
      ? pool.query<{ billed: string | null; collected: string | null }>(
          `SELECT COALESCE(sum(total_amount), 0)::numeric AS billed,
                  COALESCE(sum(paid_amount), 0)::numeric AS collected
             FROM invoices WHERE school_id = $1`,
          [schoolId]
        )
      : Promise.resolve({ rows: [{ billed: null, collected: null }] }),
  ]);
  const studentStats = students.rows[0];
  const classStats = classes.rows[0];
  const attendanceStats = attendance.rows[0];
  const feeStats = fees.rows[0];
  if (!studentStats || !classStats || !attendanceStats || !feeStats) {
    throw new Error('Dashboard aggregate query returned no result row.');
  }
  return {
    students: studentStats.count,
    classes: classStats.count,
    attendance_total: attendanceStats.total,
    attendance_present: attendanceStats.present,
    billed: feeStats.billed === null ? null : Number(feeStats.billed),
    collected: feeStats.collected === null ? null : Number(feeStats.collected),
  };
}
