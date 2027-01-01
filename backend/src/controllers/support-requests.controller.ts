import type { RequestHandler } from 'express';
import { z } from 'zod';
import { currentTenantContext } from '../database/tenant-context.js';
import { createSupportRequest, listSchoolSupportRequests, replyToSchoolSupportRequest, listPlatformSupportRequests, updatePlatformSupportRequestStatus, replyAsPlatformAdmin } from '../services/support-requests.service.js';
import { HttpError } from '../utils/http-error.js';
import { isUuid } from '../services/resource-query.js';
import { recordPlatformAdminAudit } from '../models/platform-admin.model.js';

const createSchema = z.object({
  subject: z.string().trim().min(4).max(160),
  category: z.enum(['account', 'data', 'billing', 'technical', 'other']),
  message: z.string().trim().min(10).max(8000),
}).strict();
const replySchema = z.object({ message: z.string().trim().min(1).max(8000) }).strict();
const statusSchema = z.object({ status: z.enum(['open', 'in_progress', 'waiting_on_school', 'resolved']) }).strict();

function schoolQueueVisible(role: string) {
  return ['school_owner', 'school_admin', 'headteacher'].includes(role);
}

export const listForSchool: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  res.json(await listSchoolSupportRequests({ schoolId: req.user.school_id, userId: req.user.id, canSeeSchoolQueue: schoolQueueVisible(req.user.role) }));
};

export const createForSchool: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const tenant = currentTenantContext();
  if (!tenant) throw new HttpError(401, 'School account context is unavailable. Sign in again.');
  const input = createSchema.parse(req.body);
  res.status(201).json(await createSupportRequest({
    schoolId: req.user.school_id,
    schoolCode: tenant.schoolCode,
    userId: req.user.id,
    userName: req.user.full_name,
    userEmail: req.user.email,
    ...input,
  }));
};

export const replyForSchool: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const id = req.params.id;
  if (typeof id !== 'string' || !isUuid(id)) throw new HttpError(400, 'Invalid support request ID.');
  const input = replySchema.parse(req.body);
  res.json(await replyToSchoolSupportRequest({ id, schoolId: req.user.school_id, userId: req.user.id, userName: req.user.full_name, message: input.message, canSeeSchoolQueue: schoolQueueVisible(req.user.role) }));
};

export const listForPlatform: RequestHandler = async (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status : 'all';
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const page = Number(req.query.page ?? 1);
  const pageSize = Number(req.query.page_size ?? 25);
  if (!['all', 'open', 'in_progress', 'waiting_on_school', 'resolved'].includes(status) || !Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100 || search.length > 120) throw new HttpError(400, 'Invalid support request filters.');
  res.json(await listPlatformSupportRequests({ status, search, page, pageSize }));
};

export const updatePlatformStatus: RequestHandler = async (req, res) => {
  const id = req.params.id;
  if (typeof id !== 'string' || !isUuid(id)) throw new HttpError(400, 'Invalid support request ID.');
  const input = statusSchema.parse(req.body);
  await updatePlatformSupportRequestStatus(id, input.status);
  if (req.platformAdmin) await recordPlatformAdminAudit({ adminId: req.platformAdmin.id, actorEmail: req.platformAdmin.email, action: 'update_support_request_status', targetType: 'support_request', targetId: id, details: { status: input.status } });
  res.json({ id, status: input.status });
};

export const replyForPlatform: RequestHandler = async (req, res) => {
  if (!req.platformAdmin) throw new HttpError(401, 'Platform admin authentication required.');
  const id = req.params.id;
  if (typeof id !== 'string' || !isUuid(id)) throw new HttpError(400, 'Invalid support request ID.');
  const input = replySchema.parse(req.body);
  await replyAsPlatformAdmin({ id, adminId: req.platformAdmin.id, adminName: req.platformAdmin.full_name, message: input.message });
  await recordPlatformAdminAudit({ adminId: req.platformAdmin.id, actorEmail: req.platformAdmin.email, action: 'reply_support_request', targetType: 'support_request', targetId: id, details: { status: 'waiting_on_school' } });
  res.status(201).json({ id, status: 'waiting_on_school' });
};
