import { z } from 'zod';

const email = z.string().trim().email().max(254).transform((value) => value.toLowerCase());
const page = z.coerce.number().int().min(1).max(1_000_000).default(1);
const pageSize = z.coerce.number().int().min(1).max(100).default(25);

export const platformAdminLoginSchema = z.object({
  email,
  password: z.string().min(1).max(128),
}).strict();

export const changePlatformAdminPasswordSchema = z.object({
  current_password: z.string().min(1).max(128),
  new_password: z.string().min(12, 'Password must be at least 12 characters.').max(128),
}).strict();

export const createPlatformAdminSchema = z.object({
  email,
  full_name: z.string().trim().min(1).max(160),
  password: z.string().min(12, 'Password must be at least 12 characters.').max(128),
  role: z.enum(['super_admin', 'support_admin']),
}).strict();

export const platformSchoolListSchema = z.object({
  search: z.string().trim().max(120).default(''),
  status: z.enum(['all', 'provisioning', 'active', 'suspended']).default('all'),
  page,
  page_size: pageSize,
}).strict();

export const platformAuditListSchema = z.object({
  page,
  page_size: pageSize,
}).strict();

export const platformSchoolIdSchema = z.string().uuid();

export const updatePlatformSchoolStatusSchema = z.object({
  status: z.enum(['active', 'suspended']),
}).strict();

export const platformAdminIdSchema = z.string().uuid();

export const updatePlatformAdminStatusSchema = z.object({
  active: z.boolean(),
}).strict();

export const resetPlatformAdminPasswordSchema = z.object({
  password: z.string().min(12, 'Password must be at least 12 characters.').max(128),
}).strict();
