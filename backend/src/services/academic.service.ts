import { createPayment, saveAttendance, saveMarks } from '../models/academic.model.js';
import type { attendanceBatchSchema, marksBatchSchema, paymentSchema } from '../validators/academic.validators.js';
import type { z } from 'zod';

type AttendanceInput = z.infer<typeof attendanceBatchSchema>;
type MarksInput = z.infer<typeof marksBatchSchema>;
type PaymentInput = z.infer<typeof paymentSchema>;

export function recordAttendance(schoolId: string, actorId: string, input: AttendanceInput) {
  return saveAttendance(schoolId, actorId, input);
}

export function recordMarks(schoolId: string, actorId: string, input: MarksInput) {
  return saveMarks(schoolId, actorId, input);
}

export function recordPayment(schoolId: string, actorId: string, input: PaymentInput) {
  return createPayment(schoolId, actorId, input);
}
