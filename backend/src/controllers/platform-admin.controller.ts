import type { RequestHandler } from 'express';
import { HttpError } from '../utils/http-error.js';
import { listEmailDeliveries } from '../models/email-delivery.model.js';
import {
  addPlatformAdmin,
  getPlatformAdminAccounts,
  getPlatformAuditLog,
  getPlatformDashboardOverview,
  getPlatformSchoolDetail,
  getPlatformSchools,
  resetPlatformAdminAccess,
  setPlatformAdminActive,
  setPlatformSchoolStatus,
} from '../services/platform-admin.service.js';
import {
  createPlatformAdminSchema,
  platformAdminIdSchema,
  platformAuditListSchema,
  platformSchoolIdSchema,
  platformSchoolListSchema,
  resetPlatformAdminPasswordSchema,
  updatePlatformAdminStatusSchema,
  updatePlatformSchoolStatusSchema,
} from '../validators/platform-admin.validators.js';
import { updatePlatformEmailSettingsSchema } from '../validators/platform-email-settings.validators.js';
import { getPlatformEmailSettings, updatePlatformEmailSettings } from '../services/platform-email-settings.service.js';
import { listPushCampaigns, sendPushCampaign } from '../services/notifications.service.js';
import { sendPushCampaignSchema } from '../validators/web-push.validators.js';
import { webPushSubscriptionSchema, webPushUnsubscribeSchema } from '../validators/web-push.validators.js';
import { removePlatformAdminPushSubscription, savePlatformAdminPushSubscription } from '../models/platform-admin.model.js';
import { isValidPushEndpoint, webPushReady } from '../services/web-push.service.js';
import { EMAIL_TEMPLATE_CATALOG } from '../services/email.service.js';
import { getNewsletterOverview, sendNewsletterCampaign } from '../services/newsletter.service.js';
import { newsletterCampaignSchema } from '../validators/newsletter.validators.js';
import { getPlatformSystemHealth } from '../services/platform-health.service.js';
import { getUploadScanningSettings as readUploadScanningSettings, updateUploadScanningSettings as saveUploadScanningSettings } from '../services/platform-upload-scanning.service.js';
import { updatePlatformUploadScanningSchema } from '../validators/platform-upload-scanning.validators.js';

export const overview: RequestHandler = async (req, res) => {
  if (!req.platformAdmin) throw new HttpError(401, 'Platform admin authentication required.');
  res.json(await getPlatformDashboardOverview());
};

export const systemHealth: RequestHandler = async (_req, res) => {
  res.json(await getPlatformSystemHealth());
};

export const uploadScanningSettings: RequestHandler = async (_req, res) => {
  res.json(await readUploadScanningSettings());
};

export const updateUploadScanningSettings: RequestHandler = async (req, res) => {
  const { enabled } = updatePlatformUploadScanningSchema.parse(req.body);
  res.json(await saveUploadScanningSettings(req.platformAdmin, enabled));
};

export const listSchools: RequestHandler = async (req, res) => {
  if (!req.platformAdmin) throw new HttpError(401, 'Platform admin authentication required.');
  const query = platformSchoolListSchema.parse(req.query);
  res.json(await getPlatformSchools({
    search: query.search,
    status: query.status,
    page: query.page,
    pageSize: query.page_size,
  }));
};

export const getSchool: RequestHandler = async (req, res) => {
  if (!req.platformAdmin) throw new HttpError(401, 'Platform admin authentication required.');
  const id = platformSchoolIdSchema.parse(req.params.id);
  res.json(await getPlatformSchoolDetail(id));
};

export const updateSchoolStatus: RequestHandler = async (req, res) => {
  const admin = req.platformAdmin;
  const id = platformSchoolIdSchema.parse(req.params.id);
  const { status } = updatePlatformSchoolStatusSchema.parse(req.body);
  res.json(await setPlatformSchoolStatus(admin, id, status));
};

export const listAdmins: RequestHandler = async (req, res) => {
  res.json(await getPlatformAdminAccounts(req.platformAdmin));
};

export const createAdmin: RequestHandler = async (req, res) => {
  const input = createPlatformAdminSchema.parse(req.body);
  const admin = await addPlatformAdmin(req.platformAdmin, input);
  res.status(201).json(admin);
};

export const updateAdminStatus: RequestHandler = async (req, res) => {
  const id = platformAdminIdSchema.parse(req.params.id);
  const { active } = updatePlatformAdminStatusSchema.parse(req.body);
  res.json(await setPlatformAdminActive(req.platformAdmin, id, active));
};

export const resetAdminPassword: RequestHandler = async (req, res) => {
  const id = platformAdminIdSchema.parse(req.params.id);
  const { password } = resetPlatformAdminPasswordSchema.parse(req.body);
  res.json(await resetPlatformAdminAccess(req.platformAdmin, id, password));
};

export const auditLog: RequestHandler = async (req, res) => {
  const query = platformAuditListSchema.parse(req.query);
  res.json(await getPlatformAuditLog(req.platformAdmin, {
    page: query.page,
    pageSize: query.page_size,
  }));
};

export const emailSettings: RequestHandler = async (_req, res) => {
  res.json(await getPlatformEmailSettings());
};

export const emailTemplates: RequestHandler = (_req, res) => {
  res.json(EMAIL_TEMPLATE_CATALOG);
};

export const updateEmailSettings: RequestHandler = async (req, res) => {
  const selection = updatePlatformEmailSettingsSchema.parse(req.body);
  res.json(await updatePlatformEmailSettings(req.platformAdmin, selection));
};

export const emailDeliveryLog: RequestHandler = async (req, res) => {
  const page = Number(req.query.page ?? 1);
  const limit = Number(req.query.limit ?? 50);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1 || limit > 100) {
    throw new HttpError(400, 'Invalid page or page size.');
  }
  res.json(await listEmailDeliveries(page, limit));
};

export const pushCampaigns: RequestHandler = async (_req, res) => {
  res.json(await listPushCampaigns());
};

export const sendPush: RequestHandler = async (req, res) => {
  if (!req.platformAdmin) throw new HttpError(401, 'Platform admin authentication required.');
  const input = sendPushCampaignSchema.parse(req.body);
  res.status(202).json(await sendPushCampaign(req.platformAdmin.id, {
    title: input.title,
    body: input.body,
    url: input.url,
    target_audience: input.target_audience,
    ...(input.school_code ? { school_code: input.school_code } : {}),
  }));
};

export const subscribePlatformAdminPush: RequestHandler = async (req, res) => {
  if (!req.platformAdmin) throw new HttpError(401, 'Platform admin authentication required.');
  if (!webPushReady()) throw new HttpError(503, 'Web push is not configured on the server.');
  const input = webPushSubscriptionSchema.parse(req.body);
  if (!isValidPushEndpoint(input.endpoint)) throw new HttpError(400, 'This browser push endpoint is not supported.');
  await savePlatformAdminPushSubscription(req.platformAdmin.id, {
    endpoint: input.endpoint,
    p256dh: input.keys.p256dh,
    auth: input.keys.auth,
    ...(input.expirationTime !== undefined ? { expirationTime: input.expirationTime } : {}),
  });
  res.status(204).end();
};

export const unsubscribePlatformAdminPush: RequestHandler = async (req, res) => {
  if (!req.platformAdmin) throw new HttpError(401, 'Platform admin authentication required.');
  const input = webPushUnsubscribeSchema.parse(req.body);
  await removePlatformAdminPushSubscription(req.platformAdmin.id, input.endpoint);
  res.status(204).end();
};

export const newsletterOverview: RequestHandler = async (_req, res) => {
  res.json(await getNewsletterOverview());
};

export const sendNewsletter: RequestHandler = async (req, res) => {
  if (!req.platformAdmin) throw new HttpError(401, 'Platform admin authentication required.');
  const input = newsletterCampaignSchema.parse(req.body);
  res.status(202).json(await sendNewsletterCampaign(req.platformAdmin.id, input));
};
