import { createHash, randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { createStaffAccount, createStaffInvitation, listStaffAccess, revokeStaffInvitation } from '../models/staff-access.model.js';
import { isEmailDeliveryConfigured, sendStaffInvitation } from './email.service.js';
import { HttpError } from '../utils/http-error.js';
import type { Role } from '../utils/roles.js';
import type { createStaffAccessSchema } from '../validators/staff-access.validators.js';
import type { z } from 'zod';
import { requireTenantContext } from '../database/tenant-context.js';

type StaffAccessInput = z.infer<typeof createStaffAccessSchema>;

export function getStaffAccess(schoolId: string) {
  return listStaffAccess(schoolId);
}

export async function provisionStaffAccess(
  schoolId: string,
  actorId: string,
  actorRole: Role,
  staffId: string,
  input: StaffAccessInput
) {
  if (!['school_owner', 'school_admin', 'headteacher'].includes(actorRole)) {
    throw new HttpError(403, 'You do not have permission to provision staff accounts.');
  }
  if (actorRole === 'headteacher' && input.role !== 'teacher') {
    throw new HttpError(403, 'Headteachers can only provision teacher accounts.');
  }

  if (input.method === 'temporary_password') {
    const passwordHash = await bcrypt.hash(input.password, 12);
    return {
      method: input.method,
      ...await createStaffAccount({
        schoolId,
        actorId,
        staffId,
        role: input.role,
        passwordHash,
      }),
    };
  }

  if (!await isEmailDeliveryConfigured()) {
    throw new HttpError(503, 'Email invitations are unavailable until a working provider is selected in the platform dashboard.');
  }
  const token = randomBytes(32).toString('base64url');
  const tokenHash = createHash('sha256').update(token).digest('hex');
  const invitation = await createStaffInvitation({
    schoolId,
    actorId,
    staffId,
    role: input.role,
    tokenHash,
  });
  try {
    await sendStaffInvitation({
      email: invitation.email,
      fullName: invitation.full_name,
      ...(invitation.school_name ? { schoolName: invitation.school_name } : {}),
      schoolCode: requireTenantContext().schoolCode,
      token,
    });
  } catch {
    await revokeStaffInvitation(tokenHash);
    console.error('Failed to send staff account invitation.');
    throw new HttpError(502, 'The invitation email could not be sent. Check the email provider configuration and try again.');
  }
  return {
    method: input.method,
    role: input.role,
    invitation_pending: true,
    expires_at: invitation.expires_at,
  };
}
