import { z } from 'zod';

const text = (max: number) => z.string().trim().max(max).nullable().optional();
export const librarySearchSchema = z.object({
  search: z.string().trim().max(120).optional().default(''),
  include_inactive: z.enum(['true', 'false']).optional().default('false'),
  status: z.enum(['all', 'checked_out', 'overdue', 'returned']).optional().default('all'),
});
export const libraryBookSchema = z.object({
  title: z.string().trim().min(1).max(200),
  author: z.string().trim().max(160).nullable().optional(),
  isbn: text(32), publisher: text(160), category: text(100), shelf_location: text(80),
  published_year: z.number().int().min(1000).max(3000).nullable().optional(),
  total_copies: z.number().int().min(1).max(100000).default(1),
  is_active: z.boolean().optional(),
});
export const libraryBookUpdateSchema = libraryBookSchema.partial().refine((value) => Object.keys(value).length > 0, 'Provide at least one change.');
export const libraryIssueSchema = z.object({
  book_id: z.string().uuid(), student_id: z.string().uuid(), due_date: z.string().date().optional(), notes: z.string().trim().max(1000).nullable().optional(),
});
export const librarySettingsSchema = z.object({ loan_period_days: z.number().int().min(1).max(365), max_renewals: z.number().int().min(0).max(10), daily_fine: z.number().finite().min(0).max(1000000), max_books_per_student: z.number().int().min(1).max(50) }).strict();
export const libraryReservationSchema = z.object({ book_id: z.string().uuid(), student_id: z.string().uuid() }).strict();
export const libraryFinePaymentSchema = z.object({ amount: z.number().finite().positive().max(1000000) }).strict();
