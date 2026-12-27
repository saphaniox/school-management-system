import type { ResourceDefinition } from './resource-definitions.js';
import { listResource, createResource, updateResource, deleteResource } from '../models/resource.model.js';
import { isUuid, parseResourceQuery } from './resource-query.js';
import { HttpError } from '../utils/http-error.js';

export async function getResources(
  definition: ResourceDefinition,
  schoolId: string,
  query: Record<string, unknown>
) {
  const parsed = parseResourceQuery(definition, query);
  return listResource(
    definition,
    schoolId,
    parsed.filters,
    parsed.orderBy,
    parsed.limit,
    parsed.page,
    parsed.search
  );
}

export async function createRecord(
  definition: ResourceDefinition,
  schoolId: string,
  actorId: string,
  payload: Record<string, unknown>
) {
  return createResource(definition, schoolId, actorId, payload);
}

export async function updateRecord(
  definition: ResourceDefinition,
  schoolId: string,
  actorId: string,
  id: string,
  payload: Record<string, unknown>
) {
  if (!isUuid(id)) throw new HttpError(400, 'Invalid record ID.');
  if (Object.keys(payload).length === 0) throw new HttpError(400, 'No changes were provided.');
  return updateResource(definition, schoolId, actorId, id, payload);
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
