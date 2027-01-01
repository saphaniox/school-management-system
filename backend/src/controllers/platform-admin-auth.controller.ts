import type { RequestHandler } from 'express';
import { platformAdminCookieName, platformAdminCookieOptions } from '../middleware/authenticate-platform-admin.js';
import {
  changeOwnPlatformAdminPassword,
  platformAdminLogin,
  platformAdminLogout,
} from '../services/platform-admin-auth.service.js';
import { HttpError } from '../utils/http-error.js';
import { changePlatformAdminPasswordSchema } from '../validators/platform-admin.validators.js';

export const login: RequestHandler = async (req, res) => {
  const result = await platformAdminLogin(req.body.email, req.body.password, {
    ...(req.ip ? { ipAddress: req.ip } : {}),
    ...(req.get('user-agent') ? { device: req.get('user-agent')! } : {}),
  });
  res.cookie(platformAdminCookieName, result.token, platformAdminCookieOptions());
  res.json(result.admin);
};

export const me: RequestHandler = async (req, res) => {
  if (!req.platformAdmin) throw new HttpError(401, 'Platform admin authentication required.');
  res.json(req.platformAdmin);
};

export const logout: RequestHandler = async (req, res) => {
  if (req.platformAdminSessionTokenHash) {
    await platformAdminLogout(req.platformAdminSessionTokenHash);
  }
  res.clearCookie(platformAdminCookieName, platformAdminCookieOptions());
  res.status(204).end();
};

export const changePassword: RequestHandler = async (req, res) => {
  if (!req.platformAdmin || !req.platformAdminSessionTokenHash) {
    throw new HttpError(401, 'Platform admin authentication required.');
  }
  const body = changePlatformAdminPasswordSchema.parse(req.body);
  await changeOwnPlatformAdminPassword(
    req.platformAdmin,
    req.platformAdminSessionTokenHash,
    body.current_password,
    body.new_password
  );
  res.status(204).end();
};
