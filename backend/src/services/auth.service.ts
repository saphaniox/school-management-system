import { createHash, randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { createSchoolAndOwner, createSession, createSchoolPasswordReset, consumeSchoolPasswordReset, deleteSchoolPasswordReset, deleteSession, findUserByEmail, findUserAndSchoolBySession, updatePreferredLanguage, updateUserProfilePhoto } from '../models/auth.model.js';
import { inTransaction } from '../database/pool.js';
import { writeAudit } from '../models/audit.model.js';
import { env } from '../config/env.js';
import { HttpError } from '../utils/http-error.js';
import { acceptInvitationAndCreateUser, changeUserPassword, findUserPassword } from '../models/staff-access.model.js';
import { currentTenantContext, withTenantContext } from '../database/tenant-context.js';
import { createTenantDatabaseName } from '../database/tenant-database-name.js';
import { createSchoolCode } from '../database/school-code.js';
import { activateTenant, createTenantRecord, findTenantBySchoolCode, removeTenantRecord } from '../database/tenant-registry.model.js';
import { dropTenantDatabase, provisionTenantDatabase } from '../database/migrations.js';
import { isEmailDeliveryConfigured, sendInvitationAccepted, sendPasswordChanged, sendSchoolPasswordReset, sendSchoolWelcome } from './email.service.js';
import { notifyFailedSignIn, notifySuccessfulSignIn } from './security-alerts.service.js';
import { notifySuperAdminsOfSchoolRegistration } from './school-registration-alerts.service.js';

const dummyPasswordHash = bcrypt.hashSync(randomBytes(32).toString('hex'), 12);

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function newSessionToken() {
  return randomBytes(32).toString('base64url');
}

function sessionCookieValue(schoolCode: string, token: string) {
  return `${schoolCode}.${token}`;
}

async function persistSession(userId: string) {
  const token = newSessionToken();
  const expiresAt = new Date(Date.now() + env.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
  await createSession(userId, hashToken(token), expiresAt);
  return token;
}

export async function signIn(schoolCode: string, email: string, password: string, requestInfo: { ipAddress?: string; device?: string } = {}) {
  const tenant = await findTenantBySchoolCode(schoolCode);
  const user = tenant
    ? await withTenantContext(tenant, () => findUserByEmail(email))
    : undefined;
  const valid = await bcrypt.compare(password, user?.password_hash ?? dummyPasswordHash);
  if (!tenant || !user || !valid) {
    if (tenant && user && !valid) {
      await notifyFailedSignIn({ email: user.email, fullName: user.full_name, accountType: 'school', schoolCode: tenant.schoolCode, ...requestInfo });
    }
    throw new HttpError(401, 'Invalid school code, email, or password.');
  }
  const result = await withTenantContext(tenant, async () => {
    const token = await persistSession(user.id);
    const context = await findUserAndSchoolBySession(hashToken(token), tenant.schoolCode);
    if (!context) {
      await deleteSession(hashToken(token));
      throw new HttpError(401, 'Your school account is not available.');
    }
    return { token: sessionCookieValue(tenant.schoolCode, token), context };
  });
  await notifySuccessfulSignIn({ email: result.context.profile.email, fullName: result.context.profile.full_name, schoolName: result.context.school.name, accountType: 'school', schoolCode: tenant.schoolCode, ...requestInfo });
  return result;
}

export async function requestSchoolPasswordReset(schoolCode: string, email: string) {
  if (!await isEmailDeliveryConfigured()) {
    throw new HttpError(503, 'Password recovery email is unavailable until a working provider is selected in the platform dashboard.');
  }
  const tenant = await findTenantBySchoolCode(schoolCode);
  if (!tenant) return;
  await withTenantContext(tenant, async () => {
    const user = await findUserByEmail(email);
    if (!user) return;
    const token = randomBytes(32).toString('base64url');
    await createSchoolPasswordReset(user.id, hashToken(token), new Date(Date.now() + 30 * 60 * 1000));
    try {
      await sendSchoolPasswordReset({ email: user.email, fullName: user.full_name, schoolCode: tenant.schoolCode, token });
    } catch (error) {
      await deleteSchoolPasswordReset(user.id, hashToken(token));
      throw error;
    }
  });
}

export async function completeSchoolPasswordReset(schoolCode: string, token: string, password: string) {
  const tenant = await findTenantBySchoolCode(schoolCode);
  if (!tenant) throw new HttpError(400, 'This password reset link is invalid or expired.');
  const passwordHash = await bcrypt.hash(password, 12);
  const changed = await withTenantContext(tenant, () => consumeSchoolPasswordReset(hashToken(token), passwordHash));
  if (!changed) throw new HttpError(400, 'This password reset link is invalid or expired.');
  await sendPasswordChanged({ email: changed.email, fullName: changed.full_name });
}

export async function registerSchool(input: {
  email: string;
  password: string;
  full_name: string;
  school_name: string;
  country: string;
  currency: string;
  timezone: string;
  preferred_language: string;
}) {
  const passwordHash = await bcrypt.hash(input.password, 12);
  const schoolId = randomUUID();
  const tenantBase = {
    id: schoolId,
    databaseName: createTenantDatabaseName(input.school_name, schoolId),
  };
  let tenant: { id: string; schoolCode: string; databaseName: string } | undefined;
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const candidate = { ...tenantBase, schoolCode: createSchoolCode() };
    try {
      await createTenantRecord(candidate, {
        name: input.school_name,
        country: input.country,
        ownerEmail: input.email,
      });
      tenant = candidate;
      break;
    } catch (error) {
      const databaseError = error as { code?: string; constraint?: string };
      if (databaseError.code !== '23505' || databaseError.constraint !== 'tenants_school_code_key' || attempt === 9) {
        throw error;
      }
    }
  }
  if (!tenant) throw new Error('A unique school code could not be generated. Please try again.');
  let provisioned = false;
  try {
    await provisionTenantDatabase(tenant);
    provisioned = true;
    const result = await withTenantContext(tenant, async () => {
      const created = await inTransaction(async (client) => {
        const ownerContext = await createSchoolAndOwner(client, {
          schoolId,
          email: input.email,
          passwordHash,
          fullName: input.full_name,
          schoolName: input.school_name,
          country: input.country,
          currency: input.currency,
          timezone: input.timezone,
          preferredLanguage: input.preferred_language,
        });
        await writeAudit(client, {
          schoolId,
          actorId: ownerContext.profile.id,
          action: 'create',
          entity: 'school',
          entityId: schoolId,
        });
        return ownerContext;
      });
      const token = await persistSession(created.profile.id);
      const context = await findUserAndSchoolBySession(hashToken(token), tenant.schoolCode);
      if (!context) throw new HttpError(500, 'The school account could not be initialized.');
      return { token: sessionCookieValue(tenant.schoolCode, token), context };
    });
    await activateTenant(schoolId);
    await sendSchoolWelcome({ email: input.email, fullName: input.full_name, schoolName: input.school_name, schoolCode: tenant.schoolCode });
    await notifySuperAdminsOfSchoolRegistration({
      schoolName: input.school_name,
      schoolCode: tenant.schoolCode,
      country: input.country,
      ownerEmail: input.email,
    });
    return result;
  } catch (error) {
    if (provisioned) await dropTenantDatabase(tenant.databaseName);
    await removeTenantRecord(schoolId);
    throw error;
  }
}

export async function acceptStaffInvitation(schoolCode: string, token: string, password: string) {
  const tenant = await findTenantBySchoolCode(schoolCode);
  if (!tenant) throw new HttpError(410, 'This invitation is invalid, expired, or already used.');
  const passwordHash = await bcrypt.hash(password, 12);
  return withTenantContext(tenant, async () => {
    const created = await acceptInvitationAndCreateUser(hashToken(token), passwordHash);
    const sessionToken = await persistSession(created.userId);
    const context = await findUserAndSchoolBySession(hashToken(sessionToken), tenant.schoolCode);
    if (!context) {
      await deleteSession(hashToken(sessionToken));
      throw new HttpError(401, 'Your school account is not available.');
    }
    await sendInvitationAccepted({
      email: context.profile.email,
      fullName: context.profile.full_name,
      schoolName: context.school.name,
      schoolCode: tenant.schoolCode,
    });
    return {
      token: sessionCookieValue(tenant.schoolCode, sessionToken),
      context,
    };
  });
}

export async function changeOwnPassword(
  userId: string,
  sessionTokenHash: string,
  currentPassword: string,
  newPassword: string
) {
  const user = await findUserPassword(userId);
  if (!user || !(await bcrypt.compare(currentPassword, user.password_hash))) {
    throw new HttpError(400, 'Current password is incorrect.');
  }
  const passwordHash = await bcrypt.hash(newPassword, 12);
  await changeUserPassword(userId, sessionTokenHash, passwordHash);
  const tenant = currentTenantContext();
  if (!tenant) throw new Error('Password changes require an authenticated tenant context.');
  const context = await findUserAndSchoolBySession(sessionTokenHash, tenant.schoolCode);
  if (!context) throw new HttpError(401, 'Your account is no longer available.');
  await sendPasswordChanged({ email: context.profile.email, fullName: context.profile.full_name, schoolName: context.school.name });
  return context;
}

export async function signOut(tokenHash: string) {
  await deleteSession(tokenHash);
}

export async function getSessionContext(tokenHash: string) {
  const tenant = currentTenantContext();
  if (!tenant) throw new Error('Session lookups require an authenticated tenant context.');
  return findUserAndSchoolBySession(tokenHash, tenant.schoolCode);
}

export async function updateLanguagePreference(userId: string, tokenHash: string, language: string) {
  await updatePreferredLanguage(userId, language);
  const tenant = currentTenantContext();
  if (!tenant) throw new Error('Language updates require an authenticated tenant context.');
  const context = await findUserAndSchoolBySession(tokenHash, tenant.schoolCode);
  if (!context) throw new HttpError(401, 'Your account is no longer available.');
  return context;
}

export async function updateProfilePhoto(userId: string, tokenHash: string, photoUrl: string | null) {
  await updateUserProfilePhoto(userId, photoUrl);
  const tenant = currentTenantContext();
  if (!tenant) throw new Error('Profile picture updates require a school context.');
  const context = await findUserAndSchoolBySession(tokenHash, tenant.schoolCode);
  if (!context) throw new HttpError(401, 'Your account is no longer available.');
  return context;
}

export { hashToken };
