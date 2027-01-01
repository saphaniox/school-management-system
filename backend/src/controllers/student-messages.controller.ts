import type { RequestHandler } from 'express';
import { HttpError } from '../utils/http-error.js';
import { isUuid } from '../services/resource-query.js';
import * as service from '../services/student-messages.service.js';
import { studentMessageSchema } from '../validators/student-messages.validators.js';
export const students: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  res.json(await service.listStudents(req.user.school_id, req.user.id, req.user.role));
};
export const recipients: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const id = req.params.id;
  if (typeof id !== 'string' || !isUuid(id)) throw new HttpError(400, 'Invalid student ID.');
  res.json(await service.recipients(req.user.school_id, req.user.id, req.user.role, id));
};
export const thread: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const id = req.params.id;
  if (typeof id !== 'string' || !isUuid(id)) throw new HttpError(400, 'Invalid student ID.');
  res.json(await service.thread(req.user.school_id, req.user.id, req.user.role, id));
};
export const send: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const input = studentMessageSchema.parse(req.body);
  res.status(201).json(await service.send(req.user.school_id, req.user.id, req.user.role, input.student_id, input.recipient_id, input.body));
};
