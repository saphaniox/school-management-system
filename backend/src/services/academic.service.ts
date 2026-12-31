import { createPayment, saveAttendance, saveMarks } from '../models/academic.model.js';
import type { attendanceBatchSchema, marksBatchSchema, paymentSchema } from '../validators/academic.validators.js';
import type { z } from 'zod';
import { notifyAttendanceChanges, notifyPaymentRecorded } from './student-notifications.service.js';

type AttendanceInput = z.infer<typeof attendanceBatchSchema>;
type MarksInput = z.infer<typeof marksBatchSchema>;
type PaymentInput = z.infer<typeof paymentSchema>;

export function recordAttendance(schoolId: string, actorId: string, actorRole: string, input: AttendanceInput) {
  return saveAttendance(schoolId, actorId, actorRole, input).then(async (changed) => {
    await notifyAttendanceChanges(schoolId, changed);
  });
}

export function recordMarks(schoolId: string, actorId: string, actorRole: string, input: MarksInput) {
  return saveMarks(schoolId, actorId, actorRole, input);
}

export async function recordPayment(schoolId: string, actorId: string, input: PaymentInput) {
  const payment = await createPayment(schoolId, actorId, input);
  await notifyPaymentRecorded(schoolId, payment);
  return payment;
}
