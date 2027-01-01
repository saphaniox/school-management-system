import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { requireTenantContext, withTenantContext } from '../database/tenant-context.js';
import { findTenantBySchoolCode } from '../database/tenant-registry.model.js';
import { acceptStudentPortalInvitation, createStudentPortalInvitation, getStudentPortalSummary, revokeStudentPortalInvitation } from '../models/student-portal.model.js';
import { HttpError } from '../utils/http-error.js';
import { isEmailDeliveryConfigured, sendStudentPortalInvitation } from './email.service.js';
import { findUserAndSchoolBySession, createSession } from '../models/auth.model.js';

function tokenHash(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

function sessionCookieValue(schoolCode: string, token: string) {
  return `${schoolCode}.${token}`;
}

export async function inviteStudentPortalAccess(input: {
  schoolId: string;
  actorId: string;
  actorRole: string;
  studentId: string;
  email: string;
  fullName: string;
  role: 'parent' | 'student';
  relationship: string | null;
  guardianAuthorized: boolean;
}) {
  if (!['school_owner', 'school_admin'].includes(input.actorRole)) {
    throw new HttpError(403, 'Only school directors and administrators can manage family portal access.');
  }
  const token = randomBytes(32).toString('base64url');
  const invitation = await createStudentPortalInvitation({
    schoolId: input.schoolId,
    actorId: input.actorId,
    studentId: input.studentId,
    email: input.email,
    fullName: input.fullName,
    role: input.role,
    relationship: input.relationship,
    guardianAuthorized: input.guardianAuthorized,
    tokenHash: tokenHash(token),
  });
  if (invitation.linked_existing) return { ...invitation, invitation_sent: false };
  if (!await isEmailDeliveryConfigured()) {
    await revokeStudentPortalInvitation(tokenHash(token));
    throw new HttpError(503, 'Portal invitations require a working email provider selected in the platform dashboard.');
  }
  try {
    await sendStudentPortalInvitation({
      email: input.email,
      fullName: input.fullName,
      schoolName: invitation.school_name,
      studentName: invitation.student_name,
      schoolCode: requireTenantContext().schoolCode,
      token,
      role: input.role,
      ...(input.relationship ? { relationship: input.relationship } : {}),
    });
  } catch {
    await revokeStudentPortalInvitation(tokenHash(token));
    throw new HttpError(502, 'The portal invitation could not be sent. Check the email provider and try again.');
  }
  return { ...invitation, invitation_sent: true };
}

export async function acceptStudentPortalAccess(schoolCode: string, token: string, password: string) {
  const tenant = await findTenantBySchoolCode(schoolCode);
  if (!tenant) throw new HttpError(410, 'This portal invitation is invalid, expired, or already used.');
  const passwordHash = await bcrypt.hash(password, 12);
  const sessionToken = randomBytes(32).toString('base64url');
  return withTenantContext(tenant, async () => {
    const accepted = await acceptStudentPortalInvitation(tokenHash(token), passwordHash);
    await createSession(accepted.userId, tokenHash(sessionToken), new Date(Date.now() + env.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000));
    const context = await findUserAndSchoolBySession(tokenHash(sessionToken), tenant.schoolCode);
    if (!context) throw new HttpError(401, 'The portal account could not be initialized.');
    return { token: sessionCookieValue(tenant.schoolCode, sessionToken), context };
  });
}

export async function getStudentPortal(schoolId: string, userId: string, role: string) {
  if (role !== 'parent' && role !== 'student') throw new HttpError(403, 'Student portal access is only available to linked family and student accounts.');
  return getStudentPortalSummary(schoolId, userId);
}
