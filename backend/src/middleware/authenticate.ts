import { createHash } from 'node:crypto';
import type { RequestHandler } from 'express';
import { env } from '../config/env.js';
import { pool } from '../database/pool.js';
import { withTenantContext } from '../database/tenant-context.js';
import { findTenantBySchoolCode } from '../database/tenant-registry.model.js';

export const authenticate: RequestHandler = async (req, res, next) => {
  const token = req.cookies?.[env.SESSION_COOKIE_NAME];
  if (typeof token !== 'string' || token.length > 256) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const [schoolCode, rawToken, ...extra] = token.split('.');
  if (!schoolCode || !rawToken || !/^(?:[0-9]{5}|[A-HJ-NP-Z2-9]{5}|[A-F0-9]{10}|[A-F0-9]{16})$/i.test(schoolCode) || extra.length || rawToken.length !== 43) {
    res.clearCookie(env.SESSION_COOKIE_NAME, cookieOptions());
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  const tenant = await findTenantBySchoolCode(schoolCode);
  if (!tenant) {
    res.clearCookie(env.SESSION_COOKIE_NAME, cookieOptions());
    res.status(401).json({ error: 'Session expired. Please sign in again.' });
    return;
  }

  await withTenantContext(tenant, async () => {
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');
    const result = await pool.query<NonNullable<Express.Request['user']>>(
      `SELECT u.id, u.school_id, u.email, u.full_name, u.phone, u.photo_url, u.role,
              u.must_change_password, u.preferred_language
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         JOIN schools sc ON sc.id = u.school_id
        WHERE s.token_hash = $1
          AND u.school_id = $2
          AND s.expires_at > now()
          AND u.disabled_at IS NULL
          AND sc.status = 'active'`,
      [tokenHash, tenant.id]
    );
    const user = result.rows[0];
    if (!user) {
      res.clearCookie(env.SESSION_COOKIE_NAME, cookieOptions());
      res.status(401).json({ error: 'Session expired. Please sign in again.' });
      return;
    }

    req.user = user;
    req.sessionTokenHash = tokenHash;
    next();
  });
};

export function cookieOptions() {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'strict' as const,
    path: '/',
    maxAge: env.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
  };
}
