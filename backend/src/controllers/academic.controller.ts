import type { RequestHandler } from 'express';
import { recordAttendance, recordMarks, recordPayment } from '../services/academic.service.js';
import { attendanceBatchSchema, marksBatchSchema, paymentSchema } from '../validators/academic.validators.js';
import { HttpError } from '../utils/http-error.js';

export const attendance: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const body = attendanceBatchSchema.parse(req.body);
  await recordAttendance(req.user.school_id, req.user.id, req.user.role, body);
  res.status(204).end();
};

export const marks: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const body = marksBatchSchema.parse(req.body);
  await recordMarks(req.user.school_id, req.user.id, req.user.role, body);
  res.status(204).end();
};

export const payment: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const body = paymentSchema.parse(req.body);
  res.status(201).json(await recordPayment(req.user.school_id, req.user.id, {
    ...body,
    reference: body.reference,
  }));
};
