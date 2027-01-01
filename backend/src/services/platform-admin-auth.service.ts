import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { HttpError } from '../utils/http-error.js';
import { env } from '../config/env.js';
import {
  createPlatformAdminSession,
  changePlatformAdminPassword as savePlatformAdminPassword,
  deletePlatformAdminSession,
  findPlatformAdminByEmail,
  getPlatformAdminSession,
  type PlatformAdminIdentity,
} from '../models/platform-admin.model.js';
import { notifyFailedSignIn, notifySuccessfulSignIn } from './security-alerts.service.js';

const dummyPasswordHash = bcrypt.hashSync(randomBytes(32).toString('hex'), 12);
export const platformAdminSessionDays = env.PLATFORM_ADMIN_SESSION_TTL_DAYS;

export function hashPlatformAdminToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export async function platformAdminLogin(email: string, password: string, requestInfo: { ipAddress?: string; device?: string } = {}) {
  const admin = await findPlatformAdminByEmail(email);
  const valid = await bcrypt.compare(password, admin?.password_hash ?? dummyPasswordHash);
  if (!admin || admin.disabled_at || !valid) {
    if (admin && (!valid || admin.disabled_at)) {
      await notifyFailedSignIn({ email: admin.email, fullName: admin.full_name, accountType: 'platform', ...requestInfo });
    }
    throw new HttpError(401, 'Invalid email or password.');
  }
  const token = randomBytes(32).toString('base64url');
  const tokenHash = hashPlatformAdminToken(token);
  const expiresAt = new Date(Date.now() + platformAdminSessionDays * 24 * 60 * 60 * 1000);
  await createPlatformAdminSession(admin, tokenHash, expiresAt);
  await notifySuccessfulSignIn({ email: admin.email, fullName: admin.full_name, accountType: 'platform', ...requestInfo });
  return { token, admin: toIdentity(admin) };
}

export async function getPlatformAdminByTokenHash(tokenHash: string) {
  return getPlatformAdminSession(tokenHash);
}

export async function platformAdminLogout(tokenHash: string) {
  await deletePlatformAdminSession(tokenHash);
}

function toIdentity(admin: PlatformAdminIdentity): PlatformAdminIdentity {
  return {
    id: admin.id,
    email: admin.email,
    full_name: admin.full_name,
    role: admin.role,
    must_change_password: admin.must_change_password,
    last_login_at: admin.last_login_at,
    created_at: admin.created_at,
  };
}

export async function changeOwnPlatformAdminPassword(
  admin: PlatformAdminIdentity,
  currentTokenHash: string,
  currentPassword: string,
  newPassword: string
) {
  const record = await findPlatformAdminByEmail(admin.email);
  if (!record || record.id !== admin.id || !(await bcrypt.compare(currentPassword, record.password_hash))) {
    throw new HttpError(400, 'Current password is incorrect.');
  }
  const passwordHash = await bcrypt.hash(newPassword, 12);
  await savePlatformAdminPassword({
    adminId: admin.id,
    currentTokenHash,
    expectedPasswordHash: record.password_hash,
    passwordHash,
  });
}
