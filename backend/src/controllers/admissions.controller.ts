import type { RequestHandler } from 'express';
import { HttpError } from '../utils/http-error.js';
import { isUuid } from '../services/resource-query.js';
import * as service from '../services/admissions.service.js';
import { admissionCreateSchema, admissionDocumentSchema, admissionReviewSchema, admissionSearchSchema, promotionSchema } from '../validators/admissions.validators.js';

export const list: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const query = admissionSearchSchema.parse(req.query);
  res.json(await service.getApplications(req.user.school_id, query.status, query.search));
};
export const create: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  res.status(201).json(await service.submitApplication(req.user.school_id, req.user.id, admissionCreateSchema.parse(req.body)));
};
export const review: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const id = req.params.id;
  if (typeof id !== 'string' || !isUuid(id)) throw new HttpError(400, 'Invalid application ID.');
  const body = admissionReviewSchema.parse(req.body);
  res.json(await service.reviewApplication(req.user.school_id, req.user.id, id, body.status, body.review_notes ?? null));
};
export const enroll: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const id = req.params.id;
  if (typeof id !== 'string' || !isUuid(id)) throw new HttpError(400, 'Invalid application ID.');
  res.status(201).json(await service.enrollApplication(req.user.school_id, req.user.id, id));
};
export const document: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const id = req.params.id;
  if (typeof id !== 'string' || !isUuid(id)) throw new HttpError(400, 'Invalid application ID.');
  const body = admissionDocumentSchema.parse(req.body);
  res.status(201).json(await service.attachApplicationDocument(req.user.school_id, req.user.id, id, body.file_id, body.document_type));
};
export const batchPromote: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const body = promotionSchema.parse(req.body);
  res.json(await service.promoteStudents(req.user.school_id, req.user.id, body.student_ids, body.target_class_id ?? null, body.graduate));
};
