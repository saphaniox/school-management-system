import type { RequestHandler } from 'express';
import { HttpError } from '../utils/http-error.js';
import { isUuid } from '../services/resource-query.js';
import { listStudentLifecycleEvents } from '../models/resource.model.js';

export const listLifecycle: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const studentId = req.params.id;
  if (typeof studentId !== 'string' || !isUuid(studentId)) throw new HttpError(400, 'Invalid student ID.');
  const events = await listStudentLifecycleEvents(
    req.user.school_id,
    studentId,
    req.user.role,
    req.user.role === 'teacher' ? req.user.id : undefined
  );
  if (!events) throw new HttpError(404, 'Student record not found.');
  res.json(events);
};
