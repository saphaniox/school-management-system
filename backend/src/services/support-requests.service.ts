import { registryPool } from '../database/registry-pool.js';
import { HttpError } from '../utils/http-error.js';

const requestSelect = `SELECT r.id, r.school_id, t.school_name, r.school_code, r.requester_id,
       r.requester_name, r.requester_email, r.subject, r.category, r.message, r.status,
       r.created_at, r.updated_at, r.resolved_at,
       COALESCE((SELECT json_agg(json_build_object(
         'id', reply.id, 'author_id', reply.author_id, 'author_name', reply.author_name,
         'author_role', reply.author_role, 'message', reply.message, 'created_at', reply.created_at
       ) ORDER BY reply.created_at)
         FROM support_request_replies reply WHERE reply.request_id = r.id), '[]'::json) AS replies
  FROM support_requests r LEFT JOIN tenants t ON t.id = r.school_id`;

export type SupportRequestCategory = 'account' | 'data' | 'billing' | 'technical' | 'other';

export async function createSupportRequest(input: {
  schoolId: string; schoolCode: string; userId: string; userName: string; userEmail: string;
  subject: string; category: SupportRequestCategory; message: string;
}) {
  const result = await registryPool.query(
    `INSERT INTO support_requests (school_id, school_code, requester_id, requester_name, requester_email, subject, category, message)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [input.schoolId, input.schoolCode, input.userId, input.userName, input.userEmail, input.subject, input.category, input.message]
  );
  const row = result.rows[0] as { id: string } | undefined;
  if (!row) throw new Error('Support request could not be created.');
  return getSchoolSupportRequest(row.id, input.schoolId, input.userId, true);
}

export async function listSchoolSupportRequests(input: { schoolId: string; userId: string; canSeeSchoolQueue: boolean }) {
  const result = await registryPool.query(
    `${requestSelect}
      WHERE r.school_id = $1 AND ($3::boolean OR r.requester_id = $2)
      ORDER BY r.updated_at DESC LIMIT 200`,
    [input.schoolId, input.userId, input.canSeeSchoolQueue]
  );
  return result.rows;
}

export async function getSchoolSupportRequest(id: string, schoolId: string, userId: string, canSeeSchoolQueue: boolean) {
  const result = await registryPool.query(
    `${requestSelect}
      WHERE r.id = $1 AND r.school_id = $2 AND ($4::boolean OR r.requester_id = $3)`,
    [id, schoolId, userId, canSeeSchoolQueue]
  );
  const request = result.rows[0];
  if (!request) throw new HttpError(404, 'Support request not found.');
  return request;
}

export async function replyToSchoolSupportRequest(input: {
  id: string; schoolId: string; userId: string; userName: string; message: string; canSeeSchoolQueue: boolean;
}) {
  const access = await registryPool.query(
    'SELECT id FROM support_requests WHERE id = $1 AND school_id = $2 AND ($4::boolean OR requester_id = $3)',
    [input.id, input.schoolId, input.userId, input.canSeeSchoolQueue]
  );
  if (!access.rowCount) throw new HttpError(404, 'Support request not found.');
  await registryPool.query(
    `INSERT INTO support_request_replies (request_id, author_id, author_name, author_role, message)
     VALUES ($1, $2, $3, 'school_user', $4)`,
    [input.id, input.userId, input.userName, input.message]
  );
  await registryPool.query(
    `UPDATE support_requests SET status = 'in_progress', updated_at = now(), resolved_at = NULL WHERE id = $1`,
    [input.id]
  );
  return getSchoolSupportRequest(input.id, input.schoolId, input.userId, input.canSeeSchoolQueue);
}

export async function listPlatformSupportRequests(input: { status: string; search: string; page: number; pageSize: number }) {
  const conditions: string[] = [];
  const values: unknown[] = [];
  if (input.status !== 'all') { values.push(input.status); conditions.push(`r.status = $${values.length}`); }
  if (input.search) {
    values.push(`%${input.search}%`);
    const parameter = values.length;
    conditions.push(`(r.subject ILIKE $${parameter} OR r.requester_email ILIKE $${parameter} OR r.school_code ILIKE $${parameter} OR t.school_name ILIKE $${parameter})`);
  }
  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const count = await registryPool.query<{ total: string }>(
    `SELECT count(*)::text AS total FROM support_requests r LEFT JOIN tenants t ON t.id = r.school_id ${where}`,
    values
  );
  const pageValues = [...values, input.pageSize, (input.page - 1) * input.pageSize];
  const result = await registryPool.query(
    `${requestSelect} ${where}
      ORDER BY CASE r.status WHEN 'open' THEN 0 WHEN 'in_progress' THEN 1 WHEN 'waiting_on_school' THEN 2 ELSE 3 END,
               r.updated_at DESC
      LIMIT $${pageValues.length - 1} OFFSET $${pageValues.length}`,
    pageValues
  );
  return { items: result.rows, total: Number(count.rows[0]?.total ?? 0), page: input.page, pageSize: input.pageSize };
}

export async function updatePlatformSupportRequestStatus(id: string, status: 'open' | 'in_progress' | 'waiting_on_school' | 'resolved') {
  const result = await registryPool.query(
    `UPDATE support_requests
        SET status = $2, updated_at = now(), resolved_at = CASE WHEN $2 = 'resolved' THEN now() ELSE NULL END
      WHERE id = $1 RETURNING id`,
    [id, status]
  );
  if (!result.rowCount) throw new HttpError(404, 'Support request not found.');
}

export async function replyAsPlatformAdmin(input: { id: string; adminId: string; adminName: string; message: string }) {
  const result = await registryPool.query('SELECT id FROM support_requests WHERE id = $1', [input.id]);
  if (!result.rowCount) throw new HttpError(404, 'Support request not found.');
  await registryPool.query(
    `INSERT INTO support_request_replies (request_id, author_id, author_name, author_role, message)
     VALUES ($1, $2, $3, 'platform_admin', $4)`,
    [input.id, input.adminId, input.adminName, input.message]
  );
  await updatePlatformSupportRequestStatus(input.id, 'waiting_on_school');
}
