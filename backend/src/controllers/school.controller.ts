import type { RequestHandler } from 'express';
import { clearSchoolAuditHistory, getSchoolDashboard, getSchoolAuditHistory, getSchoolDataExport, saveSchool } from '../services/school.service.js';
import { updateSchoolSchema } from '../validators/school.validators.js';
import { HttpError } from '../utils/http-error.js';
import { requireTenantContext } from '../database/tenant-context.js';
import { createSchoolDataCsvBundle } from '../services/school-data-export.service.js';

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

export const auditHistory: RequestHandler = async (req, res) => {
  if (!req.user || !['school_owner', 'school_admin'].includes(req.user.role)) {
    throw new HttpError(403, 'You do not have permission to view school activity history.');
  }
  const page = Number(req.query.page ?? 1);
  const limit = Number(req.query.limit ?? 50);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new HttpError(400, 'Invalid page or page size.');
  }
  res.json(await getSchoolAuditHistory(page, limit));
};

export const clearAuditHistory: RequestHandler = async (req, res) => {
  if (!req.user || !['school_owner', 'school_admin'].includes(req.user.role)) {
    throw new HttpError(403, 'You do not have permission to clear school updates.');
  }
  const deleted = await clearSchoolAuditHistory();
  res.json({ deleted });
};

export const exportSchoolData: RequestHandler = async (req, res) => {
  if (!req.user || !['school_owner', 'school_admin'].includes(req.user.role)) {
    throw new HttpError(403, 'You do not have permission to export school records.');
  }
  const date = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="sapsms-school-export-${date}.json"`);
  res.setHeader('Cache-Control', 'no-store');
  res.json(await getSchoolDataExport(req.user.school_id, req.user.id));
};

export const exportSchoolDataTables: RequestHandler = async (req, res) => {
  if (!req.user || !['school_owner', 'school_admin'].includes(req.user.role)) {
    throw new HttpError(403, 'You do not have permission to export school records.');
  }
  const date = new Date().toISOString().slice(0, 10);
  const archive = await createSchoolDataCsvBundle(
    await getSchoolDataExport(req.user.school_id, req.user.id)
  );
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="sapsms-school-export-${date}.zip"`);
  res.setHeader('Cache-Control', 'no-store');
  res.send(archive);
};
