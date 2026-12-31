import type { ResourceDefinition } from './resource-definitions.js';
import { listResource, createResource, updateResource, deleteResource } from '../models/resource.model.js';
import { isUuid, parseResourceQuery } from './resource-query.js';
import { HttpError } from '../utils/http-error.js';
import { notifyAnnouncementCreated, notifyInvoiceCreated } from './student-notifications.service.js';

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
  );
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
    const announcement = created as { title: string; body: string };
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
