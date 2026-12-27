import bcrypt from 'bcryptjs';
import { HttpError } from '../utils/http-error.js';
import {
  createPlatformAdmin,
  findPlatformSchoolOrThrow,
  getPlatformOverview,
  getTenantDatabaseUsage,
  listPlatformAdmins,
  listPlatformAudit,
  listPlatformSchools,
  resetPlatformAdminPassword,
  updatePlatformAdminStatus,
  updatePlatformSchoolStatus,
  type PlatformAdminRole,
} from '../models/platform-admin.model.js';
import type { PlatformAdminIdentity } from '../models/platform-admin.model.js';

function requireActor(admin: PlatformAdminIdentity | undefined) {
  if (!admin) throw new HttpError(401, 'Platform admin authentication required.');
  return admin;
}

export async function getPlatformDashboardOverview() {
  return getPlatformOverview();
}

export async function getPlatformSchools(input: {
  search: string;
  status: string;
  page: number;
  pageSize: number;
}) {
  const result = await listPlatformSchools(input);
  const usage = await getTenantDatabaseUsage(
    result.items
      .filter((school) => school.status !== 'provisioning')
      .map((school) => `school_${school.id.replace(/-/g, '')}`)
  );
  return {
    ...result,
    items: result.items.map((school) => ({
      ...school,
      database: school.status === 'provisioning'
        ? { available: null, size_bytes: null }
        : {
            available: usage.get(`school_${school.id.replace(/-/g, '')}`)?.available ?? false,
            size_bytes: usage.get(`school_${school.id.replace(/-/g, '')}`)?.sizeBytes ?? null,
          },
    })),
  };
}

export async function getPlatformSchoolDetail(id: string) {
  const school = await findPlatformSchoolOrThrow(id);
  const usage = await getTenantDatabaseUsage(
    school.status === 'provisioning' ? [] : [school.database_name]
  );
  const database = usage.get(school.database_name);
  return {
    id: school.id,
    school_code: school.school_code,
    school_name: school.school_name,
    country: school.country,
    contact_email: school.contact_email,
    owner_email: school.owner_email,
    plan: school.plan,
    status: school.status,
    created_at: school.created_at,
    database: school.status === 'provisioning'
      ? { available: null, size_bytes: null }
      : { available: database?.available ?? false, size_bytes: database?.sizeBytes ?? null },
  };
}

export async function setPlatformSchoolStatus(
  admin: PlatformAdminIdentity | undefined,
  schoolId: string,
  status: 'active' | 'suspended'
) {
  const actor = requireActor(admin);
  if (actor.role !== 'super_admin') throw new HttpError(403, 'Super-admin permission is required.');
  return updatePlatformSchoolStatus({
    schoolId,
    status,
    adminId: actor.id,
    adminEmail: actor.email,
  });
}

export async function getPlatformAdminAccounts(admin: PlatformAdminIdentity | undefined) {
  const actor = requireActor(admin);
  if (actor.role !== 'super_admin') throw new HttpError(403, 'Super-admin permission is required.');
  return listPlatformAdmins();
}

export async function addPlatformAdmin(
  admin: PlatformAdminIdentity | undefined,
  input: { email: string; full_name: string; password: string; role: PlatformAdminRole }
) {
  const actor = requireActor(admin);
  if (actor.role !== 'super_admin') throw new HttpError(403, 'Super-admin permission is required.');
  const passwordHash = await bcrypt.hash(input.password, 12);
  return createPlatformAdmin({
    email: input.email,
    fullName: input.full_name,
    passwordHash,
    role: input.role,
    actorId: actor.id,
    actorEmail: actor.email,
  });
}

export async function setPlatformAdminActive(
  admin: PlatformAdminIdentity | undefined,
  targetAdminId: string,
  active: boolean
) {
  const actor = requireActor(admin);
  if (actor.role !== 'super_admin') throw new HttpError(403, 'Super-admin permission is required.');
  return updatePlatformAdminStatus({
    targetAdminId,
    active,
    actorId: actor.id,
    actorEmail: actor.email,
  });
}

export async function resetPlatformAdminAccess(
  admin: PlatformAdminIdentity | undefined,
  targetAdminId: string,
  password: string
) {
  const actor = requireActor(admin);
  if (actor.role !== 'super_admin') throw new HttpError(403, 'Super-admin permission is required.');
  if (actor.id === targetAdminId) throw new HttpError(400, 'Use your own account password-change page to update this password.');
  const passwordHash = await bcrypt.hash(password, 12);
  return resetPlatformAdminPassword({
    targetAdminId,
    passwordHash,
    actorId: actor.id,
    actorEmail: actor.email,
  });
}

export async function getPlatformAuditLog(
  admin: PlatformAdminIdentity | undefined,
  input: { page: number; pageSize: number }
) {
  requireActor(admin);
  return listPlatformAudit(input);
}
