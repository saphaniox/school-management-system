import { pool, inTransaction } from '../database/pool.js';
import { writeAudit } from './audit.model.js';
import { HttpError } from '../utils/http-error.js';

export async function createStudentPortalInvitation(input: {
  schoolId: string;
  studentId: string;
  actorId: string;
  email: string;
  fullName: string;
  role: 'parent' | 'student';
  relationship: string | null;
  guardianAuthorized: boolean;
  tokenHash: string;
}) {
  return inTransaction(async (client) => {
    const student = await client.query<{ first_name: string; last_name: string; school_name: string }>(
      `SELECT st.first_name, st.last_name, sc.name AS school_name
         FROM students st JOIN schools sc ON sc.id = st.school_id
        WHERE st.id = $1 AND st.school_id = $2 AND st.status = 'active'
        FOR SHARE OF st`,
      [input.studentId, input.schoolId]
    );
    if (!student.rows[0]) throw new HttpError(404, 'Student record not found or inactive.');
    const existing = await client.query<{ id: string; role: string }>(
      'SELECT id, role FROM users WHERE school_id = $1 AND lower(email) = lower($2) AND disabled_at IS NULL',
      [input.schoolId, input.email]
    );
    if (existing.rows[0]) {
      if (existing.rows[0].role !== input.role) throw new HttpError(409, 'This email already belongs to a different type of school account.');
      await client.query(
        `INSERT INTO student_portal_access (school_id, student_id, user_id, relationship, guardian_authorized)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (school_id, student_id, user_id) DO UPDATE SET
           relationship = EXCLUDED.relationship, guardian_authorized = EXCLUDED.guardian_authorized`,
        [input.schoolId, input.studentId, existing.rows[0].id, input.relationship, input.guardianAuthorized]
      );
      await writeAudit(client, { schoolId: input.schoolId, actorId: input.actorId, action: 'link_portal_account', entity: 'student_portal_access', entityId: input.studentId });
      return { linked_existing: true, student_name: `${student.rows[0].first_name} ${student.rows[0].last_name}`, school_name: student.rows[0].school_name };
    }
    await client.query(
      `DELETE FROM student_portal_invitations
        WHERE school_id = $1 AND student_id = $2 AND lower(email) = lower($3) AND accepted_at IS NULL`,
      [input.schoolId, input.studentId, input.email]
    );
    const invitation = await client.query<{ expires_at: Date }>(
      `INSERT INTO student_portal_invitations
         (school_id, student_id, email, full_name, role, relationship, guardian_authorized, token_hash, created_by, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, now() + interval '48 hours')
       RETURNING expires_at`,
      [input.schoolId, input.studentId, input.email.toLowerCase(), input.fullName, input.role, input.relationship, input.guardianAuthorized, input.tokenHash, input.actorId]
    );
    const createdInvitation = invitation.rows[0];
    if (!createdInvitation) throw new Error('Portal invitation could not be created.');
    await writeAudit(client, { schoolId: input.schoolId, actorId: input.actorId, action: 'invite_portal_account', entity: 'student_portal_access', entityId: input.studentId });
    return {
      linked_existing: false,
      student_name: `${student.rows[0].first_name} ${student.rows[0].last_name}`,
      school_name: student.rows[0].school_name,
      expires_at: createdInvitation.expires_at,
    };
  });
}

export async function acceptStudentPortalInvitation(tokenHash: string, passwordHash: string) {
  return inTransaction(async (client) => {
    const result = await client.query<{
      id: string; school_id: string; student_id: string; email: string; full_name: string;
      role: 'parent' | 'student'; relationship: string | null; guardian_authorized: boolean;
    }>(
      `SELECT id, school_id, student_id, email, full_name, role, relationship, guardian_authorized
         FROM student_portal_invitations
        WHERE token_hash = $1 AND accepted_at IS NULL AND expires_at > now()
        FOR UPDATE`,
      [tokenHash]
    );
    const invitation = result.rows[0];
    if (!invitation) throw new HttpError(410, 'This portal invitation is invalid, expired, or already used.');
    const existing = await client.query('SELECT 1 FROM users WHERE school_id = $1 AND lower(email) = lower($2)', [invitation.school_id, invitation.email]);
    if (existing.rowCount) throw new HttpError(409, 'An account with this email already exists. Sign in and ask the school administrator to link the student record.');
    const user = await client.query<{ id: string }>(
      `INSERT INTO users (school_id, email, password_hash, full_name, role, must_change_password, preferred_language)
       VALUES ($1, $2, $3, $4, $5, false, 'en') RETURNING id`,
      [invitation.school_id, invitation.email, passwordHash, invitation.full_name, invitation.role]
    );
    const account = user.rows[0];
    if (!account) throw new Error('Portal account could not be created.');
    await client.query(
      `INSERT INTO student_portal_access (school_id, student_id, user_id, relationship, guardian_authorized)
       VALUES ($1, $2, $3, $4, $5)`,
      [invitation.school_id, invitation.student_id, account.id, invitation.relationship, invitation.guardian_authorized]
    );
    await client.query('UPDATE student_portal_invitations SET accepted_at = now() WHERE id = $1', [invitation.id]);
    await writeAudit(client, { schoolId: invitation.school_id, actorId: account.id, action: 'accept_portal_invitation', entity: 'student_portal_access', entityId: invitation.student_id });
    return { userId: account.id, schoolId: invitation.school_id };
  });
}

export async function getStudentPortalSummary(schoolId: string, userId: string) {
  const students = await pool.query(
      `SELECT st.id, st.first_name, st.last_name, st.admission_no, st.photo_url, st.class_id,
            cl.name AS class_name, spa.relationship
       FROM student_portal_access spa
       JOIN students st ON st.id = spa.student_id AND st.school_id = spa.school_id
       LEFT JOIN classes cl ON cl.id = st.class_id AND cl.school_id = st.school_id
      WHERE spa.school_id = $1 AND spa.user_id = $2 AND st.status = 'active'
      ORDER BY st.last_name, st.first_name`,
    [schoolId, userId]
  );
  const ids = students.rows.map((row) => row.id as string);
  if (!ids.length) return { students: [], attendance: [], marks: [], invoices: [], announcements: [], upcoming_events: [], library_loans: [], library_books: [], library_reservations: [] };
  const classIds = [...new Set(students.rows.map((row) => row.class_id).filter((id): id is string => typeof id === 'string'))];
  const [attendance, marks, invoices, announcements, upcomingEvents, libraryLoans, libraryBooks, libraryReservations] = await Promise.all([
    pool.query(`SELECT student_id, date, status FROM attendance WHERE school_id = $1 AND student_id = ANY($2::uuid[]) ORDER BY date DESC LIMIT 100`, [schoolId, ids]),
    pool.query(`SELECT m.student_id, e.name AS exam_name, s.name AS subject_name, m.score, e.max_marks, e.exam_date
                  FROM marks m JOIN exams e ON e.id = m.exam_id AND e.school_id = m.school_id
                  LEFT JOIN subjects s ON s.id = e.subject_id AND s.school_id = e.school_id
                 WHERE m.school_id = $1 AND m.student_id = ANY($2::uuid[])
                 ORDER BY e.exam_date DESC NULLS LAST, e.created_at DESC LIMIT 100`, [schoolId, ids]),
    pool.query(`SELECT i.id, i.student_id, i.total_amount, i.paid_amount, i.status, i.category, i.created_at,
                       t.name AS term_name
                  FROM invoices i LEFT JOIN academic_terms t ON t.id = i.term_id AND t.school_id = i.school_id
                 WHERE i.school_id = $1 AND i.student_id = ANY($2::uuid[]) ORDER BY i.created_at DESC LIMIT 100`, [schoolId, ids]),
    pool.query(`SELECT id, title, body, pinned, class_id, created_at FROM announcements WHERE school_id = $1 AND (class_id IS NULL OR class_id = ANY($2::uuid[])) ORDER BY pinned DESC, created_at DESC LIMIT 50`, [schoolId, classIds]),
    pool.query(
      `SELECT id, title, start_date, start_time, event_type, class_id
         FROM school_events
        WHERE school_id = $1 AND end_date >= CURRENT_DATE
          AND (class_id IS NULL OR class_id = ANY($2::uuid[]))
       UNION ALL
       SELECT id, name AS title, exam_date AS start_date, NULL::time AS start_time,
              'exam'::text AS event_type, class_id
         FROM exams
        WHERE school_id = $1 AND exam_date >= CURRENT_DATE
          AND (class_id IS NULL OR class_id = ANY($2::uuid[]))
        ORDER BY start_date, start_time NULLS LAST LIMIT 20`,
      [schoolId, classIds]
    ),
    pool.query(
      `SELECT l.id, l.student_id, b.title AS book_title, l.due_date, l.returned_at,
              (l.returned_at IS NULL AND l.due_date < CURRENT_DATE) AS overdue
         FROM library_loans l JOIN library_books b ON b.id = l.book_id AND b.school_id = l.school_id
        WHERE l.school_id = $1 AND l.student_id = ANY($2::uuid[])
        ORDER BY l.returned_at NULLS FIRST, l.due_date, l.created_at DESC LIMIT 100`,
      [schoolId, ids]
    ),
    pool.query(
      `SELECT b.id, b.title, b.author, b.category,
              greatest(b.total_copies - count(l.id) FILTER (WHERE l.returned_at IS NULL), 0)::int AS available_copies
         FROM library_books b LEFT JOIN library_loans l ON l.book_id = b.id AND l.school_id = b.school_id
        WHERE b.school_id = $1 AND b.is_active = true
        GROUP BY b.id ORDER BY lower(b.title) LIMIT 500`, [schoolId]
    ),
    pool.query(
      `SELECT r.id, r.student_id, b.title AS book_title, r.status, r.created_at
         FROM library_reservations r JOIN library_books b ON b.id = r.book_id AND b.school_id = r.school_id
        WHERE r.school_id = $1 AND r.student_id = ANY($2::uuid[]) AND r.status IN ('waiting','ready')
        ORDER BY r.created_at`, [schoolId, ids]
    ),
  ]);
  return { students: students.rows, attendance: attendance.rows, marks: marks.rows, invoices: invoices.rows, announcements: announcements.rows, upcoming_events: upcomingEvents.rows, library_loans: libraryLoans.rows, library_books: libraryBooks.rows, library_reservations: libraryReservations.rows };
}

export async function getStudentFamilyRecipients(schoolId: string, studentIds: string[]) {
  if (!studentIds.length) return [];
  const result = await pool.query<{ student_id: string; student_name: string; school_name: string; email: string; full_name: string; currency: string }>(
    `SELECT DISTINCT st.id AS student_id,
            concat_ws(' ', st.first_name, st.last_name) AS student_name,
            sc.name AS school_name, u.email, u.full_name, sc.currency
       FROM student_portal_access spa
       JOIN students st ON st.id = spa.student_id AND st.school_id = spa.school_id
       JOIN users u ON u.id = spa.user_id AND u.school_id = spa.school_id
       JOIN schools sc ON sc.id = st.school_id
      WHERE spa.school_id = $1 AND spa.student_id = ANY($2::uuid[])
        AND u.role = 'parent' AND u.disabled_at IS NULL AND st.status = 'active'`,
    [schoolId, studentIds]
  );
  return result.rows;
}

export async function revokeStudentPortalInvitation(tokenHash: string) {
  await pool.query('DELETE FROM student_portal_invitations WHERE token_hash = $1 AND accepted_at IS NULL', [tokenHash]);
}
