import type { RequestHandler } from 'express';
import { getSchoolDashboard, saveSchool } from '../services/school.service.js';
import { updateSchoolSchema } from '../validators/school.validators.js';
import { HttpError } from '../utils/http-error.js';
import { requireTenantContext } from '../database/tenant-context.js';

export const update: RequestHandler = async (req, res) => {
  if (!req.user || !['school_owner', 'school_admin'].includes(req.user.role)) {
    throw new HttpError(403, 'You do not have permission to change school settings.');
  }
  const body = updateSchoolSchema.parse(req.body);
  const school = await saveSchool(req.user.school_id, req.user.id, body);
  res.json(school ? { ...school, school_code: requireTenantContext().schoolCode } : null);
};

export const dashboard: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  if (req.user.role === 'parent' || req.user.role === 'student') {
    throw new HttpError(403, 'Use the family portal to view linked student records.');
  }
  const rawDate = req.query.date;
  if (rawDate !== undefined && typeof rawDate !== 'string') throw new HttpError(400, 'Invalid date.');
  const date = typeof rawDate === 'string' ? rawDate : null;
  if (date !== null) {
    const parsedDate = new Date(`${date}T00:00:00.000Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsedDate.valueOf()) || parsedDate.toISOString().slice(0, 10) !== date) {
      throw new HttpError(400, 'Invalid date.');
    }
  }
  res.json(await getSchoolDashboard(req.user.school_id, date, req.user.role, req.user.id));
};
