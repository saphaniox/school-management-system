import type { RequestHandler } from 'express';
import { getDefinition, parseResourceBody } from '../services/resource-definitions.js';
import { createRecord, deleteRecord, getResources, updateRecord } from '../services/resource.service.js';
import { HttpError } from '../utils/http-error.js';

function definitionFor(resource: string) {
  const definition = getDefinition(resource);
  if (!definition) throw new HttpError(404, 'Resource not found.');
  return definition;
}

function routeParam(req: Parameters<RequestHandler>[0], name: string) {
  const value = req.params[name];
  if (typeof value !== 'string') throw new HttpError(404, 'Resource not found.');
  return value;
}

export const list: RequestHandler = async (req, res) => {
  const resource = routeParam(req, 'resource');
  const definition = definitionFor(resource);
  if (!req.user || !definition.readRoles.includes(req.user.role)) {
    throw new HttpError(403, 'You do not have permission to view this data.');
  }
  res.json(await getResources(definition, req.user.school_id, req.query, {
    id: req.user.id,
    role: req.user.role,
  }));
};

export const create: RequestHandler = async (req, res) => {
  const resource = routeParam(req, 'resource');
  const definition = definitionFor(resource);
  if (!definition.writable || !req.user || !definition.writeRoles.includes(req.user.role)) {
    throw new HttpError(403, 'You do not have permission to create this record.');
  }
  const payload = parseResourceBody(resource, req.body, true);
  if (!payload) throw new HttpError(404, 'Resource not found.');
  res.status(201).json(
    await createRecord(definition, req.user.school_id, req.user.id, req.user.role, payload)
  );
};

export const update: RequestHandler = async (req, res) => {
  const resource = routeParam(req, 'resource');
  const id = routeParam(req, 'id');
  const definition = definitionFor(resource);
  if (!definition.writable || !req.user || !definition.writeRoles.includes(req.user.role)) {
    throw new HttpError(403, 'You do not have permission to update this record.');
  }
  const payload = parseResourceBody(resource, req.body, false);
  if (!payload) throw new HttpError(404, 'Resource not found.');
  const result = await updateRecord(
    definition,
    req.user.school_id,
    req.user.id,
    req.user.role,
    id,
    payload
  );
  if (!result) throw new HttpError(404, 'Record not found.');
  res.json(result);
};

export const remove: RequestHandler = async (req, res) => {
  const resource = routeParam(req, 'resource');
  const id = routeParam(req, 'id');
  const definition = definitionFor(resource);
  if (!definition.writable || !req.user || !definition.deleteRoles.includes(req.user.role)) {
    throw new HttpError(403, 'You do not have permission to delete this record.');
  }
  const deleted = await deleteRecord(
    definition,
    req.user.school_id,
    req.user.id,
    id
  );
  if (!deleted) throw new HttpError(404, 'Record not found.');
  res.status(204).end();
};
