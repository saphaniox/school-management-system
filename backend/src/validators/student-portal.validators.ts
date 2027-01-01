import { z } from 'zod';

export const inviteStudentPortalSchema = z.object({
  student_id: z.string().uuid(),
  email: z.string().trim().email().max(254),
  full_name: z.string().trim().min(1).max(120),
  role: z.enum(['parent', 'student']),
  relationship: z.string().trim().min(1).max(80).nullable().optional(),
  guardian_authorized: z.boolean(),
}).strict().refine((input) => input.role !== 'parent' || input.guardian_authorized, {
  message: 'Confirm your authority before inviting a parent or guardian.',
  path: ['guardian_authorized'],
});
