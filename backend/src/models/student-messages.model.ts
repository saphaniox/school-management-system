import { pool, inTransaction } from '../database/pool.js';
import { HttpError } from '../utils/http-error.js';
import { writeAudit } from './audit.model.js';
import { createUserNotifications } from '../services/notifications.service.js';

export async function listMessageStudents(schoolId: string, userId: string, role: string) {
  const result = await pool.query(
    `SELECT DISTINCT st.id, st.first_name, st.last_name, st.admission_no, st.class_id
       FROM students st
      WHERE st.school_id = $1 AND st.status = 'active' AND (
        ($3 IN ('parent','student') AND EXISTS (SELECT 1 FROM student_portal_access spa WHERE spa.school_id = st.school_id AND spa.student_id = st.id AND spa.user_id = $2))
        OR ($3 IN ('school_owner','school_admin','headteacher'))
        OR ($3 = 'teacher' AND EXISTS (SELECT 1 FROM classes c JOIN staff sf ON sf.id = c.class_teacher_id AND sf.school_id = c.school_id WHERE c.id = st.class_id AND c.school_id = st.school_id AND sf.user_id = $2))
      ) ORDER BY st.last_name, st.first_name`, [schoolId, userId, role]
  );
  return result.rows;
}

export async function messageRecipients(schoolId: string, userId: string, role: string, studentId: string) {
  const canSee = await listMessageStudents(schoolId, userId, role);
  if (!canSee.some((student) => student.id === studentId)) throw new HttpError(404, 'Student not found or not available to your account.');
  const result = role === 'parent' || role === 'student'
    ? await pool.query(
        `SELECT DISTINCT u.id, u.full_name, u.role FROM users u WHERE u.school_id = $1 AND u.disabled_at IS NULL AND (
           u.role IN ('school_owner','school_admin','headteacher') OR (u.role = 'teacher' AND EXISTS (
             SELECT 1 FROM students st JOIN classes c ON c.id = st.class_id AND c.school_id = st.school_id JOIN staff sf ON sf.id = c.class_teacher_id AND sf.school_id = c.school_id
              WHERE st.school_id = $1 AND st.id = $2 AND sf.user_id = u.id))) ORDER BY u.full_name`, [schoolId, studentId]
      )
    : await pool.query(
        `SELECT u.id, u.full_name, u.role FROM users u JOIN student_portal_access spa ON spa.user_id = u.id AND spa.school_id = u.school_id
          WHERE u.school_id = $1 AND spa.student_id = $2 AND u.disabled_at IS NULL AND u.role IN ('parent','student') ORDER BY u.full_name`, [schoolId, studentId]
      );
  return result.rows;
}

export async function listStudentMessages(schoolId: string, userId: string, studentId: string) {
  const result = await pool.query(
    `SELECT m.id, m.student_id, m.sender_id, m.recipient_id, m.body, m.read_at, m.created_at,
            sender.full_name AS sender_name, recipient.full_name AS recipient_name
       FROM student_messages m JOIN users sender ON sender.id = m.sender_id AND sender.school_id = m.school_id
       JOIN users recipient ON recipient.id = m.recipient_id AND recipient.school_id = m.school_id
      WHERE m.school_id = $1 AND m.student_id = $2 AND (m.sender_id = $3 OR m.recipient_id = $3)
      ORDER BY m.created_at`, [schoolId, studentId, userId]
  );
  await pool.query('UPDATE student_messages SET read_at = now() WHERE school_id = $1 AND student_id = $2 AND recipient_id = $3 AND read_at IS NULL', [schoolId, studentId, userId]);
  return result.rows;
}

export async function sendStudentMessage(schoolId: string, senderId: string, role: string, studentId: string, recipientId: string, body: string) {
  const students = await listMessageStudents(schoolId, senderId, role);
  if (!students.some((student) => student.id === studentId)) throw new HttpError(404, 'Student not found or not available to your account.');
  const recipients = await messageRecipients(schoolId, senderId, role, studentId);
  if (!recipients.some((recipient) => recipient.id === recipientId)) throw new HttpError(403, 'This account cannot receive messages for the selected student.');
  const message = await inTransaction(async (client) => {
    const result = await client.query(
      `INSERT INTO student_messages (school_id, student_id, sender_id, recipient_id, body)
       VALUES ($1,$2,$3,$4,$5) RETURNING id, student_id, sender_id, recipient_id, body, read_at, created_at`, [schoolId, studentId, senderId, recipientId, body]
    );
    const row = result.rows[0];
    if (!row) throw new Error('Message could not be sent.');
    await writeAudit(client, { schoolId, actorId: senderId, action: 'send', entity: 'student_message', entityId: row.id });
    return row;
  });
  try {
    const sender = await pool.query<{ full_name: string }>('SELECT full_name FROM users WHERE id = $1 AND school_id = $2', [senderId, schoolId]);
    await createUserNotifications([recipientId], {
      category: 'message',
      title: 'New family message',
      body: `${sender.rows[0]?.full_name ?? 'A school contact'} sent you a message.`,
      href: '/#/messages',
    });
  } catch {
    console.error('A family inbox notification could not be saved.');
  }
  return message;
}
