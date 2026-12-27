import type { RequestHandler } from 'express';
import { getStaffAccess, provisionStaffAccess } from '../services/staff-access.service.js';
import { createStaffAccessSchema } from '../validators/staff-access.validators.js';
import { academicAdminRoles } from '../utils/roles.js';
import { HttpError } from '../utils/http-error.js';

export const list: RequestHandler = async (req, res) => {
  if (!req.user || !academicAdminRoles.includes(req.user.role)) {
    throw new HttpError(403, 'You do not have permission to view staff account status.');
  }
  res.json(await getStaffAccess(req.user.school_id));
};

export const create: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const staffId = req.params.staffId;
  if (typeof staffId !== 'string') throw new HttpError(400, 'Invalid staff ID.');
  const input = createStaffAccessSchema.parse(req.body);
  const result = await provisionStaffAccess(
    req.user.school_id,
    req.user.id,
    req.user.role,
    staffId,
    input
  );
  res.status(result.method === 'email_invitation' ? 202 : 201).json(result);
};
