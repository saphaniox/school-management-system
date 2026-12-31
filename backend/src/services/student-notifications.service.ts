import { pool } from '../database/pool.js';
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

export async function notifyAttendanceChanges(
  schoolId: string,
  rows: { student_id: string; status: string; date: string }[]
) {
  await safeNotify(async () => {
    const alerts = rows.filter((row) => row.status === 'absent' || row.status === 'late');
    const recipients = uniqueRecipients(await getStudentFamilyRecipients(schoolId, alerts.map((row) => row.student_id)));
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

export async function notifyAnnouncementCreated(schoolId: string, announcement: { title: string; body: string }) {
  await safeNotify(async () => {
    const students = await pool.query<{ id: string }>('SELECT id FROM students WHERE school_id = $1 AND status = $2', [schoolId, 'active']);
    const recipients = uniqueRecipients(await getStudentFamilyRecipients(schoolId, students.rows.map((student) => student.id)));
    await Promise.allSettled(recipients.map((recipient) => sendAnnouncementNotice({
      email: recipient.email,
      fullName: recipient.full_name,
      title: announcement.title,
      body: announcement.body,
    })));
  });
}
