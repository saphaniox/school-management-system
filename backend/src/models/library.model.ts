import { pool, inTransaction } from '../database/pool.js';
import { writeAudit } from './audit.model.js';
import { HttpError } from '../utils/http-error.js';

export type LibraryBookInput = {
  title: string; author: string; isbn?: string | null | undefined; publisher?: string | null | undefined;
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
      [schoolId, input.title, input.author, input.isbn ?? null, input.publisher ?? null, input.category ?? null, input.published_year ?? null, input.shelf_location ?? null, input.total_copies ?? 1]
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
    `SELECT l.id, l.school_id, l.book_id, l.student_id, l.due_date, l.returned_at, l.notes, l.created_at,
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

export async function issueLibraryBook(schoolId: string, actorId: string, input: { book_id: string; student_id: string; due_date: string; notes?: string | null | undefined }) {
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
    const studentLoans = await client.query<{ count: number }>(
      'SELECT count(*)::int AS count FROM library_loans WHERE school_id = $1 AND student_id = $2 AND returned_at IS NULL',
      [schoolId, input.student_id]
    );
    if ((studentLoans.rows[0]?.count ?? 0) >= 5) throw new HttpError(409, 'A student can have no more than five books checked out at once.');
    const result = await client.query(
      `INSERT INTO library_loans (school_id, book_id, student_id, issued_by, due_date, notes)
       VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [schoolId, input.book_id, input.student_id, actorId, input.due_date, input.notes ?? null]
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
      `UPDATE library_loans SET returned_at = now(), returned_by = $3
        WHERE id = $1 AND school_id = $2 AND returned_at IS NULL RETURNING id`,
      [loanId, schoolId, actorId]
    );
    const loan = result.rows[0] as { id: string } | undefined;
    if (!loan) throw new HttpError(404, 'Active checkout not found. It may already have been returned.');
    await writeAudit(client, { schoolId, actorId, action: 'return', entity: 'library_loans', entityId: loanId });
    return loan;
  });
}
