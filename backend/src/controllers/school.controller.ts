import type { RequestHandler } from 'express';
import { getSchoolDashboard, saveSchool } from '../services/school.service.js';
import { updateSchoolSchema } from '../validators/school.validators.js';
import { HttpError } from '../utils/http-error.js';
import { requireTenantContext } from '../database/tenant-context.js';
import { queryTenant, withTenantTransaction } from '../database/tenant-pools.js';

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
  const result = await queryTenant<{
    id: string; action: string; entity: string; entity_id: string | null;
    created_at: string; actor_name: string | null; actor_email: string | null;
  }>(
    `SELECT a.id, a.action, a.entity, a.entity_id, a.created_at,
            u.full_name AS actor_name, u.email AS actor_email
       FROM audit_logs a LEFT JOIN users u ON u.id = a.actor_id
      ORDER BY a.created_at DESC LIMIT $1 OFFSET $2`,
    [limit, (page - 1) * limit]
  );
  const count = await queryTenant<{ total: string }>('SELECT count(*)::text AS total FROM audit_logs');
  res.json({ items: result.rows, total: Number(count.rows[0]?.total ?? 0), page, pageSize: limit });
};

export const exportSchoolData: RequestHandler = async (req, res) => {
  if (!req.user || !['school_owner', 'school_admin'].includes(req.user.role)) {
    throw new HttpError(403, 'You do not have permission to export school records.');
  }
  const tables = [
    'schools', 'users', 'staff', 'classes', 'students', 'academic_terms', 'subjects',
    'attendance', 'exams', 'marks', 'fee_structures', 'tax_rates', 'invoices', 'payments',
    'announcements', 'staff_invitations', 'student_portal_access', 'student_portal_invitations',
    'audit_logs', 'stored_files',
  ] as const;
  const data = await withTenantTransaction(async (client) => {
    const exported: Record<string, unknown[]> = {};
    for (const table of tables) {
      const result = table === 'users'
        ? await client.query('SELECT id, school_id, email, full_name, phone, role, disabled_at, must_change_password, preferred_language, created_at FROM users ORDER BY created_at')
        : table === 'staff_invitations'
          ? await client.query('SELECT id, school_id, staff_id, email, role, expires_at, created_by, accepted_at, created_at FROM staff_invitations ORDER BY created_at')
          : table === 'student_portal_invitations'
            ? await client.query('SELECT id, school_id, student_id, email, full_name, role, relationship, guardian_authorized, created_by, expires_at, accepted_at, created_at FROM student_portal_invitations ORDER BY created_at')
            : await client.query(`SELECT * FROM ${table} ORDER BY created_at NULLS LAST`);
      exported[table] = result.rows;
    }
    return exported;
  });
  const date = new Date().toISOString().slice(0, 10);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="saptech-school-export-${date}.json"`);
  res.setHeader('Cache-Control', 'no-store');
  res.json({ exported_at: new Date().toISOString(), school_id: req.user.school_id, data });
};
