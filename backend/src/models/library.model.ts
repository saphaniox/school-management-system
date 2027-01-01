import { pool, inTransaction } from '../database/pool.js';
import { writeAudit } from './audit.model.js';
import { HttpError } from '../utils/http-error.js';

export type LibraryBookInput = {
  title: string; author?: string | null | undefined; isbn?: string | null | undefined; publisher?: string | null | undefined;
  category?: string | null | undefined; published_year?: number | null | undefined; shelf_location?: string | null | undefined;
  total_copies?: number | undefined; is_active?: boolean | undefined;
};

export async function listLibraryBooks(schoolId: string, search = '', includeInactive = false) {
  const result = await pool.query(
    `SELECT b.id, b.school_id, b.title, b.author, b.isbn, b.publisher, b.category,
            b.published_year, b.shelf_location, b.total_copies, b.is_active, b.created_at, b.updated_at,
            count(l.id) FILTER (WHERE l.returned_at IS NULL)::int AS checked_out,
            (b.total_copies - count(l.id) FILTER (WHERE l.returned_at IS NULL))::int AS available_copies
       FROM library_books b
       LEFT JOIN library_loans l ON l.book_id = b.id AND l.school_id = b.school_id
      WHERE b.school_id = $1 AND ($2::boolean OR b.is_active = true)
        AND ($3::text = '' OR b.title ILIKE $4 OR b.author ILIKE $4 OR COALESCE(b.isbn, '') ILIKE $4 OR COALESCE(b.category, '') ILIKE $4)
      GROUP BY b.id
      ORDER BY lower(b.title), lower(b.author)
      LIMIT 1000`,
    [schoolId, includeInactive, search, `%${search}%`]
  );
  return result.rows;
}

export async function createLibraryBook(schoolId: string, actorId: string, input: LibraryBookInput) {
  return inTransaction(async (client) => {
    const result = await client.query(
      `INSERT INTO library_books (school_id, title, author, isbn, publisher, category, published_year, shelf_location, total_copies)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [schoolId, input.title, input.author ?? null, input.isbn ?? null, input.publisher ?? null, input.category ?? null, input.published_year ?? null, input.shelf_location ?? null, input.total_copies ?? 1]
    );
    const book = result.rows[0];
    if (!book) throw new Error('Library book could not be saved.');
    await writeAudit(client, { schoolId, actorId, action: 'create', entity: 'library_books', entityId: book.id });
    return { ...book, checked_out: 0, available_copies: book.total_copies };
  });
}

export async function updateLibraryBook(schoolId: string, actorId: string, bookId: string, input: Partial<LibraryBookInput>) {
  return inTransaction(async (client) => {
    const existing = await client.query<{ checked_out: number }>(
      `SELECT count(*) FILTER (WHERE returned_at IS NULL)::int AS checked_out
         FROM library_loans WHERE school_id = $1 AND book_id = $2`, [schoolId, bookId]
    );
    if (input.total_copies !== undefined && input.total_copies < (existing.rows[0]?.checked_out ?? 0)) {
      throw new HttpError(409, 'Copies in stock cannot be lower than the number currently checked out.');
    }
    const fields = Object.keys(input);
    if (!fields.length) throw new HttpError(400, 'No book changes were provided.');
    const values = fields.map((field) => input[field as keyof LibraryBookInput] ?? null);
    const assignments = fields.map((field, index) => `${field} = $${index + 1}`);
    values.push(new Date().toISOString(), bookId, schoolId);
    const result = await client.query(
      `UPDATE library_books SET ${assignments.join(', ')}, updated_at = $${fields.length + 1}
        WHERE id = $${fields.length + 2} AND school_id = $${fields.length + 3}
        RETURNING *`, values
    );
    const book = result.rows[0];
    if (!book) throw new HttpError(404, 'Library book not found.');
    await writeAudit(client, { schoolId, actorId, action: 'update', entity: 'library_books', entityId: bookId, details: { fields } });
    return { ...book, checked_out: existing.rows[0]?.checked_out ?? 0, available_copies: book.total_copies - (existing.rows[0]?.checked_out ?? 0) };
  });
}

export async function listLibraryLoans(schoolId: string, status: 'all' | 'checked_out' | 'overdue' | 'returned' = 'all', search = '') {
  const result = await pool.query(
    `SELECT l.id, l.school_id, l.book_id, l.student_id, l.due_date, l.returned_at, l.notes, l.created_at, l.renewal_count, l.fine_amount, l.fine_paid_amount,
            b.title AS book_title, b.author AS book_author, b.isbn,
            st.admission_no, concat_ws(' ', st.first_name, st.last_name) AS student_name,
            CASE WHEN l.returned_at IS NOT NULL THEN 'returned'
                 WHEN l.due_date < CURRENT_DATE THEN 'overdue' ELSE 'checked_out' END AS status
       FROM library_loans l
       JOIN library_books b ON b.id = l.book_id AND b.school_id = l.school_id
       JOIN students st ON st.id = l.student_id AND st.school_id = l.school_id
      WHERE l.school_id = $1
        AND ($2::text = 'all' OR ($2 = 'returned' AND l.returned_at IS NOT NULL)
          OR ($2 = 'checked_out' AND l.returned_at IS NULL AND l.due_date >= CURRENT_DATE)
          OR ($2 = 'overdue' AND l.returned_at IS NULL AND l.due_date < CURRENT_DATE))
        AND ($3::text = '' OR st.first_name ILIKE $4 OR st.last_name ILIKE $4 OR COALESCE(st.admission_no, '') ILIKE $4 OR b.title ILIKE $4)
      ORDER BY CASE WHEN l.returned_at IS NULL AND l.due_date < CURRENT_DATE THEN 0 WHEN l.returned_at IS NULL THEN 1 ELSE 2 END,
               l.due_date ASC, l.created_at DESC
      LIMIT 1000`,
    [schoolId, status, search, `%${search}%`]
  );
  return result.rows;
}

export async function issueLibraryBook(schoolId: string, actorId: string, input: { book_id: string; student_id: string; due_date?: string | undefined; notes?: string | null | undefined }) {
  return inTransaction(async (client) => {
    const bookResult = await client.query<{ total_copies: number; is_active: boolean }>(
      'SELECT total_copies, is_active FROM library_books WHERE id = $1 AND school_id = $2 FOR UPDATE',
      [input.book_id, schoolId]
    );
    const book = bookResult.rows[0];
    if (!book || !book.is_active) throw new HttpError(404, 'This book is unavailable.');
    const studentResult = await client.query(
      "SELECT id FROM students WHERE id = $1 AND school_id = $2 AND status = 'active' FOR SHARE",
      [input.student_id, schoolId]
    );
    if (!studentResult.rowCount) throw new HttpError(404, 'Active student record not found.');
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1), hashtext($2))", [schoolId, `library_student_${input.student_id}`]);
    const activeLoans = await client.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM library_loans WHERE school_id = $1 AND book_id = $2 AND returned_at IS NULL',
      [schoolId, input.book_id]
    );
    if ((activeLoans.rows[0]?.count ?? 0) >= book.total_copies) throw new HttpError(409, 'All copies of this book are currently checked out.');
    const rules = await client.query<{ max_books_per_student: number }>('SELECT max_books_per_student FROM library_settings WHERE school_id = $1', [schoolId]);
    const studentLimit = rules.rows[0]?.max_books_per_student ?? 5;
    const studentLoans = await client.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM library_loans WHERE school_id = $1 AND student_id = $2 AND returned_at IS NULL',
      [schoolId, input.student_id]
    );
    if ((studentLoans.rows[0]?.count ?? 0) >= studentLimit) throw new HttpError(409, `A student can have no more than ${studentLimit} books checked out at once.`);
    const result = await client.query(
      `INSERT INTO library_loans (school_id, book_id, student_id, issued_by, due_date, notes)
       VALUES ($1, $2, $3, $4,
               COALESCE($5::date, CURRENT_DATE + COALESCE((SELECT loan_period_days FROM library_settings WHERE school_id = $1), 14)),
               $6)
       RETURNING id`,
      [schoolId, input.book_id, input.student_id, actorId, input.due_date, input.notes ?? null]
    );
    await client.query(
      `UPDATE library_reservations SET status = 'fulfilled', updated_at = now()
        WHERE id = (SELECT id FROM library_reservations WHERE school_id = $1 AND book_id = $2 AND student_id = $3 AND status IN ('waiting','ready') ORDER BY created_at LIMIT 1)`,
      [schoolId, input.book_id, input.student_id]
    );
    const loan = result.rows[0] as { id: string } | undefined;
    if (!loan) throw new Error('Book checkout could not be recorded.');
    await writeAudit(client, { schoolId, actorId, action: 'issue', entity: 'library_loans', entityId: loan.id });
    return loan;
  });
}

export async function returnLibraryBook(schoolId: string, actorId: string, loanId: string) {
  return inTransaction(async (client) => {
    const result = await client.query(
      `UPDATE library_loans SET returned_at = now(), returned_by = $3,
              fine_amount = COALESCE((SELECT greatest(CURRENT_DATE - due_date, 0) * COALESCE((SELECT daily_fine FROM library_settings WHERE school_id = $2), 0) FROM library_loans WHERE id = $1 AND school_id = $2), 0)
        WHERE id = $1 AND school_id = $2 AND returned_at IS NULL RETURNING id`,
      [loanId, schoolId, actorId]
    );
    const loan = result.rows[0] as { id: string } | undefined;
    if (!loan) throw new HttpError(404, 'Active checkout not found. It may already have been returned.');
    await writeAudit(client, { schoolId, actorId, action: 'return', entity: 'library_loans', entityId: loanId });
    return loan;
  });
}

export async function getLibrarySettings(schoolId: string) {
  const result = await pool.query('SELECT loan_period_days, max_renewals, daily_fine, max_books_per_student FROM library_settings WHERE school_id = $1', [schoolId]);
  return result.rows[0] ?? { loan_period_days: 14, max_renewals: 1, daily_fine: '0', max_books_per_student: 5 };
}

export async function saveLibrarySettings(schoolId: string, actorId: string, input: { loan_period_days: number; max_renewals: number; daily_fine: number; max_books_per_student: number }) {
  return inTransaction(async (client) => {
    const result = await client.query(
      `INSERT INTO library_settings (school_id, loan_period_days, max_renewals, daily_fine, max_books_per_student)
       VALUES ($1,$2,$3,$4,$5) ON CONFLICT (school_id) DO UPDATE SET loan_period_days = EXCLUDED.loan_period_days,
         max_renewals = EXCLUDED.max_renewals, daily_fine = EXCLUDED.daily_fine,
         max_books_per_student = EXCLUDED.max_books_per_student, updated_at = now() RETURNING *`,
      [schoolId, input.loan_period_days, input.max_renewals, input.daily_fine, input.max_books_per_student]
    );
    await writeAudit(client, { schoolId, actorId, action: 'update', entity: 'library_settings', details: input });
    return result.rows[0];
  });
}

export async function renewLibraryLoan(schoolId: string, actorId: string, loanId: string) {
  return inTransaction(async (client) => {
    const loan = await client.query<{ due_date: string; renewal_count: number; book_id: string }>(
      'SELECT due_date, renewal_count, book_id FROM library_loans WHERE school_id = $1 AND id = $2 AND returned_at IS NULL FOR UPDATE', [schoolId, loanId]
    );
    const row = loan.rows[0];
    if (!row) throw new HttpError(404, 'Active book checkout not found.');
    const config = await client.query<{ max_renewals: number; loan_period_days: number }>('SELECT max_renewals, loan_period_days FROM library_settings WHERE school_id = $1', [schoolId]);
    const maxRenewals = config.rows[0]?.max_renewals ?? 1;
    const loanDays = config.rows[0]?.loan_period_days ?? 14;
    if (row.renewal_count >= maxRenewals) throw new HttpError(409, 'The renewal limit has been reached.');
    if (row.due_date < new Date().toISOString().slice(0, 10)) throw new HttpError(409, 'Overdue books must be returned before they can be renewed.');
    const waiting = await client.query("SELECT 1 FROM library_reservations WHERE school_id = $1 AND book_id = $2 AND status = 'waiting' LIMIT 1", [schoolId, row.book_id]);
    if (waiting.rowCount) throw new HttpError(409, 'This book has a waiting reservation and cannot be renewed.');
    const updated = await client.query(
      `UPDATE library_loans SET due_date = greatest(due_date, CURRENT_DATE) + $3::int, renewal_count = renewal_count + 1
        WHERE school_id = $1 AND id = $2 RETURNING id, due_date, renewal_count`, [schoolId, loanId, loanDays]
    );
    await writeAudit(client, { schoolId, actorId, action: 'renew', entity: 'library_loans', entityId: loanId });
    return updated.rows[0];
  });
}

export async function reserveLibraryBook(schoolId: string, actorId: string, bookId: string, studentId: string) {
  return inTransaction(async (client) => {
    const student = await client.query("SELECT 1 FROM students WHERE school_id = $1 AND id = $2 AND status = 'active'", [schoolId, studentId]);
    if (!student.rowCount) throw new HttpError(404, 'Active student record not found.');
    const book = await client.query('SELECT id FROM library_books WHERE school_id = $1 AND id = $2 AND is_active', [schoolId, bookId]);
    if (!book.rowCount) throw new HttpError(404, 'Book not found.');
    const created = await client.query("INSERT INTO library_reservations (school_id, book_id, student_id, requested_by) VALUES ($1,$2,$3,$4) RETURNING *", [schoolId, bookId, studentId, actorId]);
    await writeAudit(client, { schoolId, actorId, action: 'reserve', entity: 'library_reservations', entityId: created.rows[0]?.id });
    return created.rows[0];
  });
}

export async function listLibraryReservations(schoolId: string, studentIds?: string[]) {
  const result = await pool.query(
    `SELECT r.id, r.book_id, r.student_id, r.status, r.created_at, b.title AS book_title,
            concat_ws(' ', s.first_name, s.last_name) AS student_name
       FROM library_reservations r JOIN library_books b ON b.id = r.book_id AND b.school_id = r.school_id
       JOIN students s ON s.id = r.student_id AND s.school_id = r.school_id
      WHERE r.school_id = $1 AND ($2::uuid[] IS NULL OR r.student_id = ANY($2::uuid[]))
      ORDER BY CASE r.status WHEN 'ready' THEN 0 WHEN 'waiting' THEN 1 ELSE 2 END, r.created_at`, [schoolId, studentIds ?? null]
  );
  return result.rows;
}

export async function getLibraryReservationStudentIds(schoolId: string, userId: string) {
  const result = await pool.query<{ id: string }>('SELECT student_id AS id FROM student_portal_access WHERE school_id = $1 AND user_id = $2', [schoolId, userId]);
  return result.rows.map((row) => row.id);
}

export async function cancelLibraryReservation(schoolId: string, actorId: string, reservationId: string, studentIds?: string[]) {
  return inTransaction(async (client) => {
    const result = await client.query(
      `UPDATE library_reservations SET status = 'cancelled', updated_at = now()
        WHERE school_id = $1 AND id = $2 AND status IN ('waiting','ready')
          AND ($3::uuid[] IS NULL OR student_id = ANY($3::uuid[])) RETURNING id`, [schoolId, reservationId, studentIds ?? null]
    );
    if (!result.rowCount) throw new HttpError(404, 'Active reservation not found.');
    await writeAudit(client, { schoolId, actorId, action: 'cancel', entity: 'library_reservations', entityId: reservationId });
    return { id: reservationId, status: 'cancelled' };
  });
}

export async function recordLibraryFinePayment(schoolId: string, actorId: string, loanId: string, amount: number) {
  return inTransaction(async (client) => {
    const loan = await client.query<{ fine_amount: string; fine_paid_amount: string }>('SELECT fine_amount, fine_paid_amount FROM library_loans WHERE school_id = $1 AND id = $2 FOR UPDATE', [schoolId, loanId]);
    const row = loan.rows[0];
    if (!row) throw new HttpError(404, 'Library loan not found.');
    const balance = Number(row.fine_amount) - Number(row.fine_paid_amount);
    if (amount <= 0 || amount > balance) throw new HttpError(400, `Payment must be greater than zero and no more than the outstanding fine (${balance}).`);
    const result = await client.query('UPDATE library_loans SET fine_paid_amount = fine_paid_amount + $3 WHERE school_id = $1 AND id = $2 RETURNING fine_amount, fine_paid_amount', [schoolId, loanId, amount]);
    await writeAudit(client, { schoolId, actorId, action: 'fine_payment', entity: 'library_loans', entityId: loanId, details: { amount } });
    return result.rows[0];
  });
}
