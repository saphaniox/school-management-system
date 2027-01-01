import { z } from 'zod';
import { staffAccountRoles } from '../utils/roles.js';

const staffRole = z.enum(staffAccountRoles);

export const createStaffAccessSchema = z.discriminatedUnion('method', [
  z.object({
    method: z.literal('temporary_password'),
    role: staffRole,
    password: z.string().min(12, 'Password must be at least 12 characters.').max(128),
  }).strict(),
  z.object({
    method: z.literal('email_invitation'),
    role: staffRole,
  }).strict(),
]);

export const acceptStaffInvitationSchema = z.object({
  school_code: z.string().trim().regex(/^(?:[A-Fa-f0-9]{10}|[A-Fa-f0-9]{16})$/).transform((value) => value.toUpperCase()),
  token: z.string().min(32).max(128),
  password: z.string().min(12, 'Password must be at least 12 characters.').max(128),
}).strict();

export const changePasswordSchema = z.object({
  current_password: z.string().min(1).max(128),
  new_password: z.string().min(12, 'Password must be at least 12 characters.').max(128),
}).strict();
