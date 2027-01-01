import { pool } from '../database/pool.js';
import { createUserNotifications } from './notifications.service.js';
import { getStudentFamilyRecipients } from '../models/student-portal.model.js';
import {
  sendAnnouncementNotice,
  sendAttendanceNotice,
  sendInvoiceNotice,
  sendPaymentReceipt,
} from './email.service.js';

type Recipient = Awaited<ReturnType<typeof getStudentFamilyRecipients>>[number];

async function safeNotify(operation: () => Promise<void>) {
  try {
    await operation();
  } catch {
    console.error('A family notification could not be delivered.');
  }
}

function uniqueRecipients(recipients: Recipient[]) {
  const seen = new Set<string>();
  return recipients.filter((recipient) => {
    const key = `${recipient.student_id}:${recipient.email.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

async function notifyPortalUsers(studentIds: string[], notification: Parameters<typeof createUserNotifications>[1]) {
  if (!studentIds.length) return;
  try {
    const users = await pool.query<{ user_id: string }>(
      `SELECT DISTINCT spa.user_id FROM student_portal_access spa
         JOIN students st ON st.id = spa.student_id AND st.school_id = spa.school_id
         JOIN users u ON u.id = spa.user_id AND u.school_id = spa.school_id
        WHERE spa.school_id = current_setting('app.school_id')::uuid
          AND spa.student_id = ANY($1::uuid[]) AND st.status = 'active'
          AND u.disabled_at IS NULL AND u.role IN ('parent', 'student')`, [studentIds]
    );
    await createUserNotifications(users.rows.map((row) => row.user_id), notification);
  } catch {
    console.error('A family inbox notification could not be saved.');
  }
}

export async function notifyAttendanceChanges(
  schoolId: string,
  rows: { student_id: string; status: string; date: string }[]
) {
  await safeNotify(async () => {
    const alerts = rows.filter((row) => row.status === 'absent' || row.status === 'late');
    const recipients = uniqueRecipients(await getStudentFamilyRecipients(schoolId, alerts.map((row) => row.student_id)));
    await notifyPortalUsers(alerts.map((row) => row.student_id), {
      category: 'attendance', title: 'Attendance update', body: 'A new attendance update is available in your family portal.', href: '/#/notifications',
    });
    const byStudent = new Map(alerts.map((row) => [row.student_id, row]));
    await Promise.allSettled(recipients.map((recipient) => {
      const event = byStudent.get(recipient.student_id);
      if (!event) return Promise.resolve();
      return sendAttendanceNotice({
        email: recipient.email,
        fullName: recipient.full_name,
        studentName: recipient.student_name,
        schoolName: recipient.school_name,
        date: event.date,
        status: event.status as 'absent' | 'late',
      });
    }));
  });
}

export async function notifyInvoiceCreated(schoolId: string, invoice: { student_id: string; total_amount: number | string; category: string }) {
  await safeNotify(async () => {
    const recipients = uniqueRecipients(await getStudentFamilyRecipients(schoolId, [invoice.student_id]));
    await notifyPortalUsers([invoice.student_id], {
      category: 'finance', title: 'New school invoice', body: 'A new invoice is available in your family portal.', href: '/#/notifications',
    });
    await Promise.allSettled(recipients.map((recipient) => sendInvoiceNotice({
      email: recipient.email,
      fullName: recipient.full_name,
      studentName: recipient.student_name,
      schoolName: recipient.school_name,
      category: invoice.category,
      amount: String(invoice.total_amount),
      currency: recipient.currency,
    })));
  });
}

export async function notifyPaymentRecorded(schoolId: string, payment: {
  student_id: string;
  transaction_amount: number | string;
  transaction_currency: string;
  method: string;
  reference: string | null;
}) {
  await safeNotify(async () => {
    const recipients = uniqueRecipients(await getStudentFamilyRecipients(schoolId, [payment.student_id]));
    await notifyPortalUsers([payment.student_id], {
      category: 'finance', title: 'Payment recorded', body: 'A school payment was recorded. View the receipt in your family portal.', href: '/#/notifications',
    });
    await Promise.allSettled(recipients.map((recipient) => sendPaymentReceipt({
      email: recipient.email,
      fullName: recipient.full_name,
      studentName: recipient.student_name,
      schoolName: recipient.school_name,
      amount: String(payment.transaction_amount),
      currency: payment.transaction_currency,
      method: payment.method,
      reference: payment.reference,
    })));
  });
}

export async function notifyAnnouncementCreated(schoolId: string, announcement: { title: string; body: string; class_id?: string | null }) {
  await safeNotify(async () => {
    const students = await pool.query<{ id: string }>(
      'SELECT id FROM students WHERE school_id = $1 AND status = $2 AND ($3::uuid IS NULL OR class_id = $3)',
      [schoolId, 'active', announcement.class_id ?? null]
    );
    const recipients = uniqueRecipients(await getStudentFamilyRecipients(schoolId, students.rows.map((student) => student.id)));
    await notifyPortalUsers(students.rows.map((student) => student.id), {
      category: 'announcement', title: announcement.title, body: announcement.body.slice(0, 1000), href: '/#/notifications',
    });
    await Promise.allSettled(recipients.map((recipient) => sendAnnouncementNotice({
      email: recipient.email,
      fullName: recipient.full_name,
      title: announcement.title,
      body: announcement.body,
    })));
  });
}
