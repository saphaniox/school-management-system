import { inTransaction } from '../database/pool.js';
import { writeAudit } from './audit.model.js';
import { HttpError } from '../utils/http-error.js';
import { convertToBaseCurrency, roundMoney } from '../utils/money.js';

export async function saveAttendance(
  schoolId: string,
  actorId: string,
  actorRole: string,
  input: { class_id: string; date: string; rows: { student_id: string; status: string }[] }
) {
  return inTransaction(async (client) => {
    const classResult = await client.query(
      `SELECT c.id FROM classes c WHERE c.id = $1 AND c.school_id = $2
        AND ($3::text <> 'teacher' OR EXISTS (
          SELECT 1 FROM staff s WHERE s.id = c.class_teacher_id AND s.school_id = c.school_id AND s.user_id = $4
        ))`,
      [input.class_id, schoolId, actorRole, actorId]
    );
    if (!classResult.rowCount) throw new HttpError(404, 'Class not found.');
    const studentIds = input.rows.map((row) => row.student_id);
    const studentResult = await client.query(
      'SELECT id FROM students WHERE school_id = $1 AND class_id = $2 AND status = $3 AND id = ANY($4::uuid[])',
      [schoolId, input.class_id, 'active', studentIds]
    );
    if (studentResult.rowCount !== studentIds.length) {
      throw new HttpError(400, 'The register contains a student outside this active class.');
    }

    const changed = await client.query<{ student_id: string; status: string; date: string }>(
      `INSERT INTO attendance (school_id, student_id, class_id, date, status, recorded_by)
       SELECT $1, submitted.student_id, $2, $3, submitted.status, $6
         FROM unnest($4::uuid[], $5::text[]) AS submitted(student_id, status)
       ON CONFLICT (student_id, date)
       DO UPDATE SET class_id = EXCLUDED.class_id, status = EXCLUDED.status, recorded_by = EXCLUDED.recorded_by
       WHERE attendance.school_id = EXCLUDED.school_id
         AND attendance.status IS DISTINCT FROM EXCLUDED.status
       RETURNING student_id, status, date::text AS date`,
      [
        schoolId,
        input.class_id,
        input.date,
        input.rows.map((row) => row.student_id),
        input.rows.map((row) => row.status),
        actorId,
      ]
    );
    await writeAudit(client, {
      schoolId,
      actorId,
      action: 'upsert',
      entity: 'attendance',
      entityId: `${input.class_id}:${input.date}`,
    });
    return changed.rows;
  });
}

export async function saveMarks(
  schoolId: string,
  actorId: string,
  actorRole: string,
  input: { exam_id: string; rows: { student_id: string; score: number }[] }
) {
  return inTransaction(async (client) => {
    const examResult = await client.query(
      'SELECT id, class_id, max_marks FROM exams WHERE id = $1 AND school_id = $2',
      [input.exam_id, schoolId]
    );
    const exam = examResult.rows[0];
    if (!exam) throw new HttpError(404, 'Exam not found.');
    if (actorRole === 'teacher' && exam.class_id) {
      const assigned = await client.query(
        `SELECT 1 FROM classes c JOIN staff s ON s.id = c.class_teacher_id AND s.school_id = c.school_id
          WHERE c.id = $1 AND c.school_id = $2 AND s.user_id = $3`,
        [exam.class_id, schoolId, actorId]
      );
      if (!assigned.rowCount) throw new HttpError(403, 'You can only enter marks for your assigned classes.');
    }
    const studentIds = input.rows.map((row) => row.student_id);
    const studentResult = await client.query(
      `SELECT id, class_id FROM students
        WHERE school_id = $1 AND status = 'active' AND id = ANY($2::uuid[])
          AND ($3::text <> 'teacher' OR class_id IN (
            SELECT c.id FROM classes c JOIN staff s ON s.id = c.class_teacher_id AND s.school_id = c.school_id
             WHERE c.school_id = $1 AND s.user_id = $4
          ))`,
      [schoolId, studentIds, actorRole, actorId]
    );
    if (studentResult.rowCount !== studentIds.length) {
      throw new HttpError(400, 'The marks contain a student outside this school.');
    }
    const studentsById = new Map(studentResult.rows.map((student) => [student.id, student]));
    for (const row of input.rows) {
      const student = studentsById.get(row.student_id);
      if (
        row.score > Number(exam.max_marks) ||
        (exam.class_id && student?.class_id !== exam.class_id)
      ) {
        throw new HttpError(400, 'A mark is above the maximum score or belongs to another class.');
      }
    }
    await client.query(
      `INSERT INTO marks (school_id, exam_id, student_id, score)
       SELECT $1, $2, submitted.student_id, submitted.score
         FROM unnest($3::uuid[], $4::numeric[]) AS submitted(student_id, score)
       ON CONFLICT (exam_id, student_id) DO UPDATE SET score = EXCLUDED.score
       WHERE marks.school_id = EXCLUDED.school_id`,
      [schoolId, input.exam_id, input.rows.map((row) => row.student_id), input.rows.map((row) => row.score)]
    );
    await writeAudit(client, {
      schoolId,
      actorId,
      action: 'upsert',
      entity: 'marks',
      entityId: input.exam_id,
    });
  });
}

export async function createPayment(
  schoolId: string,
  actorId: string,
  input: {
    invoice_id: string;
    amount: number;
    transaction_currency: string;
    exchange_rate: number;
    method: string;
    reference?: string | null | undefined;
  }
) {
  return inTransaction(async (client) => {
    const schoolResult = await client.query<{ currency: string }>(
      'SELECT currency FROM schools WHERE id = $1 FOR SHARE',
      [schoolId]
    );
    const baseCurrency = schoolResult.rows[0]?.currency;
    if (!baseCurrency) throw new HttpError(404, 'School not found.');
    if (input.transaction_currency === baseCurrency && input.exchange_rate !== 1) {
      throw new HttpError(400, 'The exchange rate must be 1 when payment and school currencies match.');
    }
    const baseAmount = convertToBaseCurrency(input.amount, input.exchange_rate);
    const result = await client.query(
      `SELECT id, student_id, total_amount, paid_amount
         FROM invoices WHERE id = $1 AND school_id = $2 FOR UPDATE`,
      [input.invoice_id, schoolId]
    );
    const invoice = result.rows[0];
    if (!invoice) throw new HttpError(404, 'Invoice not found.');
    const remaining = Number(invoice.total_amount) - Number(invoice.paid_amount);
    if (baseAmount > remaining) throw new HttpError(400, 'Payment exceeds the invoice balance after currency conversion.');

    const payment = await client.query(
      `INSERT INTO payments
         (school_id, invoice_id, student_id, amount, transaction_amount,
          transaction_currency, exchange_rate, method, reference, recorded_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        schoolId,
        invoice.id,
        invoice.student_id,
        baseAmount,
        input.amount,
        input.transaction_currency,
        input.exchange_rate,
        input.method,
        input.reference ?? null,
        actorId,
      ]
    );
    const paidAmount = roundMoney(Number(invoice.paid_amount) + baseAmount);
    await client.query(
      `UPDATE invoices SET paid_amount = $1, status = $2 WHERE id = $3 AND school_id = $4`,
      [paidAmount, paidAmount >= Number(invoice.total_amount) ? 'paid' : 'partial', invoice.id, schoolId]
    );
    await writeAudit(client, {
      schoolId,
      actorId,
      action: 'create',
      entity: 'payment',
      entityId: payment.rows[0].id,
    });
    return payment.rows[0];
  });
}
