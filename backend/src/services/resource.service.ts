import type { ResourceDefinition } from './resource-definitions.js';
import { listResource, createResource, updateResource, deleteResource } from '../models/resource.model.js';
import { isUuid, parseResourceQuery } from './resource-query.js';
import { HttpError } from '../utils/http-error.js';
import { notifyAnnouncementCreated, notifyInvoiceCreated } from './student-notifications.service.js';
import { pool } from '../database/pool.js';

export async function getResources(
  definition: ResourceDefinition,
  schoolId: string,
  query: Record<string, unknown>,
  user: { id: string; role: string }
) {
  const bursarStudentView = user.role === 'bursar' && definition.table === 'students';
  const queryDefinition = bursarStudentView
    ? {
        ...definition,
        fields: ['admission_no', 'first_name', 'last_name', 'class_id', 'status'],
        searchFields: ['first_name', 'last_name', 'admission_no'],
      }
    : definition;
  const parsed = parseResourceQuery(queryDefinition, query);
  return listResource(
    queryDefinition,
    schoolId,
    parsed.filters,
    parsed.orderBy,
    parsed.limit,
    parsed.page,
    parsed.search,
    user.role === 'teacher' ? user.id : undefined,
    bursarStudentView
      ? 'id, school_id, admission_no, first_name, last_name, class_id, status, created_at'
      : undefined
  ).then(async (rows) => {
    if ((user.role !== 'parent' && user.role !== 'student') || !['school_events', 'class_timetable_entries', 'announcements'].includes(definition.table)) return rows;
    const linkedClasses = await pool.query<{ class_id: string }>(
      `SELECT DISTINCT st.class_id FROM student_portal_access spa
         JOIN students st ON st.id = spa.student_id AND st.school_id = spa.school_id
        WHERE spa.school_id = $1 AND spa.user_id = $2 AND st.status = 'active' AND st.class_id IS NOT NULL`,
      [schoolId, user.id]
    );
    const allowed = new Set(linkedClasses.rows.map((row) => row.class_id));
    const filter = (items: unknown[]) => (items as Array<{ class_id?: string | null }>).filter((row) => definition.table === 'school_events' || definition.table === 'announcements'
      ? row.class_id === null || allowed.has(row.class_id ?? '')
      : allowed.has(row.class_id ?? ''));
    if (Array.isArray(rows)) return filter(rows);
    if (typeof rows === 'object' && rows !== null && 'items' in rows && Array.isArray(rows.items)) {
      const items = filter(rows.items);
      return { ...rows, items, total: items.length };
    }
    return rows;
  });
}

export async function createRecord(
  definition: ResourceDefinition,
  schoolId: string,
  actorId: string,
  actorRole: string,
  payload: Record<string, unknown>
) {
  const created = await createResource(definition, schoolId, actorId, actorRole, payload);
  if (definition.table === 'invoices') {
    const invoice = created as { student_id?: string; total_amount?: number | string; category?: string };
    if (invoice.student_id && invoice.total_amount !== undefined && invoice.category) {
      await notifyInvoiceCreated(schoolId, { student_id: invoice.student_id, total_amount: invoice.total_amount, category: invoice.category });
    }
  }
  if (definition.table === 'announcements') {
    const announcement = created as { title: string; body: string; class_id?: string | null };
    if (announcement.title && announcement.body) await notifyAnnouncementCreated(schoolId, announcement);
  }
  return created;
}

export async function updateRecord(
  definition: ResourceDefinition,
  schoolId: string,
  actorId: string,
  actorRole: string,
  id: string,
  payload: Record<string, unknown>
) {
  if (!isUuid(id)) throw new HttpError(400, 'Invalid record ID.');
  if (Object.keys(payload).length === 0) throw new HttpError(400, 'No changes were provided.');
  return updateResource(definition, schoolId, actorId, actorRole, id, payload);
}

export async function deleteRecord(
  definition: ResourceDefinition,
  schoolId: string,
  actorId: string,
  id: string
) {
  if (!isUuid(id)) throw new HttpError(400, 'Invalid record ID.');
  return deleteResource(definition, schoolId, actorId, id);
}
