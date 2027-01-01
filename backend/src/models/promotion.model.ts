import { inTransaction } from '../database/pool.js';
import { writeAudit } from './audit.model.js';
import { HttpError } from '../utils/http-error.js';

export async function promoteStudents(schoolId: string, actorId: string, studentIds: string[], targetClassId: string | null, graduate: boolean) {
  return inTransaction(async (client) => {
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1), hashtext('student_promotion'))", [schoolId]);
    if (!graduate && targetClassId) {
      const target = await client.query('SELECT id FROM classes WHERE school_id = $1 AND id = $2', [schoolId, targetClassId]);
      if (!target.rowCount) throw new HttpError(404, 'Target class not found in this school.');
    }
    const found = await client.query<{ id: string; class_id: string | null; status: string }>(
      'SELECT id, class_id, status FROM students WHERE school_id = $1 AND id = ANY($2::uuid[]) ORDER BY id FOR UPDATE', [schoolId, studentIds]
    );
    if (found.rowCount !== studentIds.length) throw new HttpError(404, 'One or more students were not found in this school.');
    if (found.rows.some((row) => row.status !== 'active')) throw new HttpError(409, 'Only active students can be promoted or graduated.');
    for (const student of found.rows) {
      const status = graduate ? 'graduated' : 'active';
      const classId = graduate ? null : targetClassId;
      await client.query('UPDATE students SET class_id = $3, status = $4 WHERE school_id = $1 AND id = $2', [schoolId, student.id, classId, status]);
      if (student.class_id !== classId) {
        await client.query(
          `INSERT INTO student_lifecycle_events (school_id, student_id, event_type, from_class_id, to_class_id, from_status, to_status, details, recorded_by)
           VALUES ($1,$2,'class_changed',$3,$4,$5,$6,$7,$8)`,
          [schoolId, student.id, student.class_id, classId, student.status, status, graduate ? 'Graduated through batch promotion.' : 'Moved through batch promotion.', actorId]
        );
      }
      if (graduate) await client.query(
        `INSERT INTO student_lifecycle_events (school_id, student_id, event_type, from_status, to_status, details, recorded_by)
         VALUES ($1,$2,'status_changed','active','graduated','Graduated through batch promotion.',$3)`, [schoolId, student.id, actorId]
      );
    }
    await writeAudit(client, { schoolId, actorId, action: graduate ? 'graduate_batch' : 'promote_batch', entity: 'students', details: { count: found.rows.length, target_class_id: targetClassId } });
    return { updated: found.rows.length, graduated: graduate };
  });
}
