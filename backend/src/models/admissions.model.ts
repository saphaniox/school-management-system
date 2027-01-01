import { randomUUID } from 'node:crypto';
import { pool, inTransaction } from '../database/pool.js';
import { writeAudit } from './audit.model.js';
import { HttpError } from '../utils/http-error.js';
import { allocateStudentId } from './student-id.model.js';

export async function listApplications(schoolId: string, status: string, search: string) {
  const result = await pool.query(
    `SELECT a.*, c.name AS desired_class_name, u.full_name AS reviewer_name,
            s.admission_no AS enrolled_admission_no,
            (SELECT count(*)::int FROM admission_application_documents d WHERE d.school_id = a.school_id AND d.application_id = a.id) AS document_count,
            COALESCE((SELECT json_agg(json_build_object('id', d.id, 'file_id', d.file_id, 'document_type', d.document_type, 'created_at', d.created_at) ORDER BY d.created_at)
                        FROM admission_application_documents d WHERE d.school_id = a.school_id AND d.application_id = a.id), '[]'::json) AS documents
       FROM admission_applications a
       LEFT JOIN classes c ON c.id = a.desired_class_id AND c.school_id = a.school_id
       LEFT JOIN users u ON u.id = a.reviewed_by AND u.school_id = a.school_id
       LEFT JOIN students s ON s.id = a.converted_student_id AND s.school_id = a.school_id
      WHERE a.school_id = $1 AND ($2 = 'all' OR a.status = $2)
        AND ($3 = '' OR a.first_name ILIKE $4 OR a.last_name ILIKE $4 OR a.application_no ILIKE $4 OR COALESCE(a.guardian_name, '') ILIKE $4)
      ORDER BY a.created_at DESC LIMIT 500`, [schoolId, status, search, `%${search}%`]
  );
  return result.rows;
}

export async function createApplication(schoolId: string, actorId: string, input: Record<string, unknown>) {
  return inTransaction(async (client) => {
    const applicationNo = `APP-${randomUUID().replaceAll('-', '').slice(0, 16).toUpperCase()}`;
    const result = await client.query(
      `INSERT INTO admission_applications (school_id, application_no, first_name, last_name, date_of_birth, gender, guardian_name, guardian_phone, guardian_email, desired_class_id, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
      [schoolId, applicationNo, input.first_name, input.last_name, input.date_of_birth ?? null, input.gender ?? null, input.guardian_name ?? null, input.guardian_phone ?? null, input.guardian_email ?? null, input.desired_class_id ?? null, actorId]
    );
    const row = result.rows[0];
    if (!row) throw new Error('Application could not be created.');
    await writeAudit(client, { schoolId, actorId, action: 'create', entity: 'admission_application', entityId: row.id });
    return row;
  });
}

export async function updateApplication(schoolId: string, actorId: string, id: string, status: string, notes: string | null) {
  return inTransaction(async (client) => {
    const result = await client.query(
      `UPDATE admission_applications SET status = $3, review_notes = $4,
              reviewed_by = $5, reviewed_at = now(), updated_at = now()
        WHERE school_id = $1 AND id = $2 AND status <> 'enrolled' RETURNING *`, [schoolId, id, status, notes, actorId]
    );
    const row = result.rows[0];
    if (!row) throw new HttpError(404, 'Application not found or already enrolled.');
    await writeAudit(client, { schoolId, actorId, action: 'review', entity: 'admission_application', entityId: id, details: { status } });
    return row;
  });
}

export async function enrollApplication(schoolId: string, actorId: string, id: string) {
  return inTransaction(async (client) => {
    const found = await client.query<Record<string, unknown>>('SELECT * FROM admission_applications WHERE school_id = $1 AND id = $2 FOR UPDATE', [schoolId, id]);
    const application = found.rows[0];
    if (!application) throw new HttpError(404, 'Application not found.');
    if (application.status === 'enrolled') throw new HttpError(409, 'This application has already been enrolled.');
    if (application.status !== 'accepted') throw new HttpError(409, 'Accept the application before enrolling the student.');
    const studentId = await allocateStudentId(client, schoolId);
    const inserted = await client.query(
      `INSERT INTO students (school_id, admission_no, first_name, last_name, date_of_birth, gender, class_id, guardian_name, guardian_phone, guardian_email, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'active') RETURNING *`,
      [schoolId, studentId, application.first_name, application.last_name, application.date_of_birth, application.gender, application.desired_class_id, application.guardian_name, application.guardian_phone, application.guardian_email]
    );
    const student = inserted.rows[0];
    if (!student) throw new Error('Student enrollment did not return a record.');
    await client.query(
      `INSERT INTO student_lifecycle_events (school_id, student_id, event_type, effective_date, to_class_id, to_status, details, recorded_by)
       VALUES ($1,$2,'admitted',CURRENT_DATE,$3,'active',$4,$5)`, [schoolId, student.id, student.class_id, `Enrolled from application ${application.application_no}`, actorId]
    );
    await client.query('UPDATE admission_applications SET status = \'enrolled\', converted_student_id = $3, reviewed_by = $4, reviewed_at = now(), updated_at = now() WHERE school_id = $1 AND id = $2', [schoolId, id, student.id, actorId]);
    await writeAudit(client, { schoolId, actorId, action: 'enroll', entity: 'admission_application', entityId: id, details: { student_id: student.id } });
    return student;
  });
}

export async function addApplicationDocument(schoolId: string, actorId: string, applicationId: string, fileId: string, documentType: string) {
  return inTransaction(async (client) => {
    const application = await client.query('SELECT id FROM admission_applications WHERE school_id = $1 AND id = $2', [schoolId, applicationId]);
    if (!application.rowCount) throw new HttpError(404, 'Admission application not found.');
    const file = await client.query('SELECT id FROM stored_files WHERE school_id = $1 AND id = $2', [schoolId, fileId]);
    if (!file.rowCount) throw new HttpError(404, 'Uploaded file not found in this school.');
    const inserted = await client.query(
      `INSERT INTO admission_application_documents (school_id, application_id, file_id, document_type)
       VALUES ($1,$2,$3,$4) RETURNING *`, [schoolId, applicationId, fileId, documentType]
    );
    const row = inserted.rows[0];
    if (!row) throw new Error('Application document could not be attached.');
    await writeAudit(client, { schoolId, actorId, action: 'attach_document', entity: 'admission_application', entityId: applicationId });
    return row;
  });
}
