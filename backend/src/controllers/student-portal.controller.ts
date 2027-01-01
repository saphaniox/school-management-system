import type { RequestHandler } from 'express';
import { HttpError } from '../utils/http-error.js';
import { acceptStaffInvitationSchema } from '../validators/staff-access.validators.js';
import { inviteStudentPortalSchema } from '../validators/student-portal.validators.js';
import { acceptStudentPortalAccess, getStudentPortal, inviteStudentPortalAccess } from '../services/student-portal.service.js';
import { cookieOptions } from '../middleware/authenticate.js';
import { env } from '../config/env.js';

export const summary: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  res.json(await getStudentPortal(req.user.school_id, req.user.id, req.user.role));
};

export const inviteAccess: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const body = inviteStudentPortalSchema.parse(req.body);
  res.status(201).json(await inviteStudentPortalAccess({
    schoolId: req.user.school_id,
    actorId: req.user.id,
    actorRole: req.user.role,
    studentId: body.student_id,
    email: body.email,
    fullName: body.full_name,
    role: body.role,
    relationship: body.relationship ?? null,
    guardianAuthorized: body.guardian_authorized,
  }));
};

export const acceptInvitation: RequestHandler = async (req, res) => {
  const body = acceptStaffInvitationSchema.parse(req.body);
  const result = await acceptStudentPortalAccess(body.school_code, body.token, body.password);
  res.cookie(env.SESSION_COOKIE_NAME, result.token, cookieOptions());
  res.status(201).json(result.context);
};
