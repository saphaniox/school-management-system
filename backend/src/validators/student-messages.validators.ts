import { z } from 'zod';
export const studentMessageSchema = z.object({ student_id: z.string().uuid(), recipient_id: z.string().uuid(), body: z.string().trim().min(1).max(8000) }).strict();
