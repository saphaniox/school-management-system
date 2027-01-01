import { inTransaction, pool } from '../database/pool.js';
import { writeAudit } from './audit.model.js';
import { localeForCountry } from '../utils/regional-data.js';
import { HttpError } from '../utils/http-error.js';

const editableColumns = [
  'name', 'short_name', 'country', 'currency', 'timezone', 'week_start_day',
  'grading_scale', 'grading_bands', 'motto', 'address', 'phone', 'email', 'logo_url',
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

export async function getDashboard(schoolId: string, date: string | null, actorRole: string, actorId: string) {
  const dateResult = await pool.query<{ date: string }>(
    `SELECT COALESCE($2::date, (CURRENT_TIMESTAMP AT TIME ZONE timezone)::date)::text AS date
       FROM schools WHERE id = $1`,
    [schoolId, date]
  );
  const dashboardDate = dateResult.rows[0]?.date;
  if (!dashboardDate) throw new HttpError(404, 'School not found.');
  const teacherUserId = actorRole === 'teacher' ? actorId : undefined;
  const includeFinance = ['school_owner', 'school_admin', 'bursar'].includes(actorRole);
  const includeAttendance = ['school_owner', 'school_admin', 'headteacher', 'teacher'].includes(actorRole);
  const includeAcademics = includeAttendance;
  const includeStaff = ['school_owner', 'school_admin', 'headteacher'].includes(actorRole);
  const includeActivity = ['school_owner', 'school_admin'].includes(actorRole);
  const assignedClassIds = (userParameter = '$3') => `SELECT assigned_class.id FROM classes assigned_class
    JOIN staff assigned_staff ON assigned_staff.id = assigned_class.class_teacher_id
      AND assigned_staff.school_id = assigned_class.school_id
    WHERE assigned_class.school_id = $1 AND assigned_staff.user_id = ${userParameter}`;
  const [students, classes, staff, term, attendance, academics, finance, activity] = await Promise.all([
    pool.query<{ active: number; enrolled_30_days: number; without_class: number }>(
      `SELECT count(*) FILTER (WHERE status = 'active')::int AS active,
              count(*) FILTER (WHERE status = 'active' AND created_at >= ($2::date - interval '29 days')
                AND created_at < ($2::date + interval '1 day'))::int AS enrolled_30_days,
              count(*) FILTER (WHERE status = 'active' AND class_id IS NULL)::int AS without_class
         FROM students WHERE school_id = $1
           AND ($3::uuid IS NULL OR class_id IN (${assignedClassIds()}))`,
      [schoolId, dashboardDate, teacherUserId ?? null]
    ),
    pool.query<{ total: number; without_teacher: number }>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE class_teacher_id IS NULL)::int AS without_teacher
         FROM classes WHERE school_id = $1
           AND ($2::uuid IS NULL OR id IN (${assignedClassIds('$2')}))`,
      [schoolId, teacherUserId ?? null]
    ),
    !includeStaff ? Promise.resolve({ rows: [] }) : pool.query<{ total: number; teachers: number }>(
      `SELECT count(*)::int AS total,
              count(*) FILTER (WHERE is_teaching)::int AS teachers
         FROM staff WHERE school_id = $1`,
      [schoolId]
    ),
    pool.query<{ name: string; start_date: string | null; end_date: string | null }>(
      `SELECT name, start_date::text, end_date::text FROM academic_terms
        WHERE school_id = $1 AND is_current = true LIMIT 1`,
      [schoolId]
    ),
    !includeAttendance ? Promise.resolve({ rows: [] }) : pool.query<{ date: string; total: number; present: number; classes_unmarked: number }>(
      `WITH days AS (
         SELECT ($2::date - (6 - day_index))::date AS date
           FROM generate_series(0, 6) AS sequence(day_index)
       ), daily AS (
         SELECT days.date,
                count(a.id)::int AS total,
                count(a.id) FILTER (WHERE a.status IN ('present', 'late'))::int AS present
         FROM days
         LEFT JOIN attendance a ON a.school_id = $1 AND a.date = days.date
           AND ($3::uuid IS NULL OR a.class_id IN (${assignedClassIds()}))
          GROUP BY days.date
       )
       SELECT daily.date::text,
              daily.total,
              daily.present,
              CASE WHEN daily.date = $2::date THEN (
                SELECT count(*)::int FROM classes c
                 WHERE c.school_id = $1 AND ($3::uuid IS NULL OR c.id IN (${assignedClassIds()})) AND NOT EXISTS (
                   SELECT 1 FROM attendance a WHERE a.school_id = $1 AND a.class_id = c.id AND a.date = $2::date
                 )
              ) ELSE 0 END AS classes_unmarked
         FROM daily ORDER BY daily.date`,
      [schoolId, dashboardDate, teacherUserId ?? null]
    ),
    !includeAcademics ? Promise.resolve({ rows: [] }) : pool.query<{ marked: number; average_percent: string | null; classes: { name: string; average_percent: number; marks_count: number }[] }>(
      `SELECT count(*) FILTER (WHERE m.score IS NOT NULL)::int AS marked,
              round(avg(100 * m.score / NULLIF(e.max_marks, 0)) FILTER (WHERE m.score IS NOT NULL), 1)::text AS average_percent,
              COALESCE((
                SELECT json_agg(json_build_object('name', results.name, 'average_percent', results.average_percent,
                                                  'marks_count', results.marks_count) ORDER BY results.average_percent DESC)
                  FROM (
                    SELECT c.name,
                           round(avg(100 * m2.score / NULLIF(e2.max_marks, 0)), 1)::numeric AS average_percent,
                           count(m2.id)::int AS marks_count
                      FROM marks m2
                      JOIN exams e2 ON e2.id = m2.exam_id AND e2.school_id = m2.school_id
                      JOIN students st ON st.id = m2.student_id AND st.school_id = m2.school_id
                      JOIN classes c ON c.id = COALESCE(e2.class_id, st.class_id) AND c.school_id = m2.school_id
                     WHERE m2.school_id = $1 AND m2.score IS NOT NULL
                       AND ($3::uuid IS NULL OR st.class_id IN (${assignedClassIds()}))
                       AND (e2.exam_date IS NULL OR e2.exam_date <= $2::date)
                     GROUP BY c.id, c.name
                     ORDER BY avg(100 * m2.score / NULLIF(e2.max_marks, 0)) DESC
                     LIMIT 5
                  ) results
              ), '[]'::json) AS classes
         FROM marks m
         JOIN exams e ON e.id = m.exam_id AND e.school_id = m.school_id
        WHERE m.school_id = $1 AND (e.exam_date IS NULL OR e.exam_date <= $2::date)
          AND ($3::uuid IS NULL OR m.student_id IN (
            SELECT assigned_student.id FROM students assigned_student
             WHERE assigned_student.school_id = $1 AND assigned_student.class_id IN (${assignedClassIds()})
          ))`,
      [schoolId, dashboardDate, teacherUserId ?? null]
    ),
    includeFinance
      ? pool.query<{
          billed: string;
          collected: string;
          open_invoices: number;
          billed_30_days: string;
          collected_30_days: string;
        }>(
          `SELECT COALESCE(sum(i.total_amount), 0)::text AS billed,
                  COALESCE(sum(i.paid_amount), 0)::text AS collected,
                  count(*) FILTER (WHERE i.status <> 'paid')::int AS open_invoices,
                  COALESCE(sum(i.total_amount) FILTER (WHERE i.created_at >= ($2::date - interval '29 days')
                    AND i.created_at < ($2::date + interval '1 day')), 0)::text AS billed_30_days,
                  COALESCE((SELECT sum(p.amount)::text FROM payments p
                    WHERE p.school_id = $1 AND p.paid_at >= ($2::date - interval '29 days')
                      AND p.paid_at < ($2::date + interval '1 day')), '0') AS collected_30_days
             FROM invoices i WHERE i.school_id = $1`,
          [schoolId, dashboardDate]
        )
      : Promise.resolve({ rows: [] }),
    !includeActivity ? Promise.resolve({ rows: [] }) : pool.query<{ entity: string; action: string; actor: string | null; created_at: string }>(
      `SELECT a.entity, a.action, u.full_name AS actor, a.created_at::text
         FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id AND u.school_id = a.school_id
        WHERE a.school_id = $1 ORDER BY a.created_at DESC LIMIT 6`,
      [schoolId]
    ),
  ]);
  const studentStats = students.rows[0];
  const classStats = classes.rows[0];
  const staffStats = staff.rows[0];
  const academicStats = academics.rows[0];
  const financeStats = finance.rows[0];
  if (!studentStats || !classStats || !staffStats || !academicStats) throw new Error('Dashboard aggregate query returned no result row.');
  const attendanceTrend = attendance.rows.map((row) => ({
    date: row.date,
    total: row.total,
    present: row.present,
    rate: row.total ? Math.round((row.present / row.total) * 100) : null,
    classes_unmarked: row.classes_unmarked,
  }));
  return {
    date: attendanceTrend.at(-1)?.date ?? date,
    students: {
      active: studentStats.active,
      enrolled_30_days: studentStats.enrolled_30_days,
      without_class: studentStats.without_class,
    },
    classes: { total: classStats.total, without_teacher: classStats.without_teacher },
    staff: staffStats ?? null,
    current_term: term.rows[0] ?? null,
    attendance: attendanceTrend,
    academics: academicStats ? {
      marked: academicStats.marked,
      average_percent: academicStats.average_percent === null ? null : Number(academicStats.average_percent),
      top_classes: academicStats.classes,
    } : null,
    finance: financeStats ? {
      billed: Number(financeStats.billed),
      collected: Number(financeStats.collected),
      outstanding: Number(financeStats.billed) - Number(financeStats.collected),
      open_invoices: financeStats.open_invoices,
      billed_30_days: Number(financeStats.billed_30_days),
      collected_30_days: Number(financeStats.collected_30_days),
    } : null,
    activity: includeActivity ? activity.rows : null,
  };
}
