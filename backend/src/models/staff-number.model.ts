import type { PoolClient } from 'pg';
import { HttpError } from '../utils/http-error.js';
import { nextStaffNumber } from '../utils/staff-number.js';

export async function resolveStaffNumber(
  client: PoolClient,
  schoolId: string,
  requestedNumber?: string | null,
  excludedStaffId?: string
) {
  const school = await client.query('SELECT id FROM schools WHERE id = $1 FOR UPDATE', [schoolId]);
  if (!school.rowCount) throw new HttpError(404, 'School not found.');

  let staffNumber = requestedNumber?.trim();
  if (!staffNumber) {
    const highest = await client.query<{ staff_no: string }>(
      `SELECT staff_no FROM staff
        WHERE school_id = $1 AND staff_no ~* '^STF-[0-9]+$'
        ORDER BY length(substring(staff_no FROM 5)) DESC,
                 substring(staff_no FROM 5) DESC
        LIMIT 1`,
      [schoolId]
    );
    staffNumber = nextStaffNumber(highest.rows[0]?.staff_no);
  }

  const duplicate = await client.query(
    `SELECT 1 FROM staff
      WHERE school_id = $1 AND lower(staff_no) = lower($2)
        AND ($3::uuid IS NULL OR id <> $3::uuid)
      LIMIT 1`,
    [schoolId, staffNumber, excludedStaffId ?? null]
  );
  if (duplicate.rowCount) throw new HttpError(409, 'This staff number is already in use.');
  return staffNumber;
}
