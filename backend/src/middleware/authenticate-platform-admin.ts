import type { RequestHandler } from 'express';
import { env } from '../config/env.js';
import {
  getPlatformAdminByTokenHash,
  hashPlatformAdminToken,
  platformAdminSessionDays,
} from '../services/platform-admin-auth.service.js';

export const platformAdminCookieName = 'saptech_platform_admin';

export function platformAdminCookieOptions() {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    path: '/',
    maxAge: platformAdminSessionDays * 24 * 60 * 60 * 1000,
  };
}

export const authenticatePlatformAdmin: RequestHandler = async (req, res, next) => {
  const token = req.cookies?.[platformAdminCookieName];
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    res.clearCookie(platformAdminCookieName, platformAdminCookieOptions());
    res.status(401).json({ error: 'Platform admin authentication required.' });
    return;
  }
  const tokenHash = hashPlatformAdminToken(token);
  const admin = await getPlatformAdminByTokenHash(tokenHash);
  if (!admin) {
    res.clearCookie(platformAdminCookieName, platformAdminCookieOptions());
    res.status(401).json({ error: 'Platform admin session expired. Please sign in again.' });
    return;
  }
  req.platformAdmin = admin;
  req.platformAdminSessionTokenHash = tokenHash;
  next();
};

export const requirePlatformSuperAdmin: RequestHandler = (req, res, next) => {
  if (req.platformAdmin?.must_change_password) {
    res.status(403).json({ error: 'Change your password before continuing.' });
    return;
  }
  if (req.platformAdmin?.role !== 'super_admin') {
    res.status(403).json({ error: 'Super-admin permission is required.' });
    return;
  }
  next();
};

export const requirePlatformAdminPasswordChanged: RequestHandler = (req, res, next) => {
  if (req.platformAdmin?.must_change_password) {
    res.status(403).json({ error: 'Change your password before continuing.' });
    return;
  }
  next();
};
