import type { PoolClient } from 'pg';
import { HttpError } from '../utils/http-error.js';
import { formatStudentId, schoolInitials } from '../utils/student-id.js';

export async function allocateStudentId(client: PoolClient, schoolId: string): Promise<string> {
  const result = await client.query<{ name: string; student_id_prefix: string | null; student_id_next: string }>(
    'SELECT name, student_id_prefix, student_id_next FROM schools WHERE id = $1 FOR UPDATE',
    [schoolId]
  );
  const school = result.rows[0];
  if (!school) throw new HttpError(404, 'School not found.');

  const prefix = school.student_id_prefix || schoolInitials(school.name);
  const sequence = BigInt(school.student_id_next);
  if (sequence < 1n) throw new Error('The student ID sequence is invalid.');

  await client.query(
    'UPDATE schools SET student_id_prefix = $2, student_id_next = $3 WHERE id = $1',
    [schoolId, prefix, (sequence + 1n).toString()]
  );
  return formatStudentId(prefix, sequence);
}
