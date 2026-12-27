import { z } from 'zod';
import { hasMaximumCurrencyPrecision, isSupportedCurrency } from '../utils/regional-data.js';

const uuid = z.string().uuid();

export const attendanceBatchSchema = z.object({
  class_id: uuid,
  date: z.string().date(),
  rows: z.array(z.object({
    student_id: uuid,
    status: z.enum(['present', 'absent', 'late', 'excused']),
  }).strict()).min(1).max(1000),
}).strict().refine((value) => new Set(value.rows.map((row) => row.student_id)).size === value.rows.length, {
  message: 'A student may only appear once per attendance register.',
});

export const marksBatchSchema = z.object({
  exam_id: uuid,
  rows: z.array(z.object({
    student_id: uuid,
    score: z.number().finite().min(0),
  }).strict()).min(1).max(1000),
}).strict().refine((value) => new Set(value.rows.map((row) => row.student_id)).size === value.rows.length, {
  message: 'A student may only appear once per mark submission.',
});

export const paymentSchema = z.object({
  invoice_id: uuid,
  amount: z.number().finite().positive().max(1_000_000_000)
    .refine(hasMaximumCurrencyPrecision, 'Amounts may have up to four decimal places.'),
  transaction_currency: z.string().trim().regex(/^[A-Za-z]{3}$/).transform((value) => value.toUpperCase())
    .refine(isSupportedCurrency, 'Choose a supported ISO currency code.'),
  exchange_rate: z.number().finite().positive().max(100_000_000),
  method: z.enum(['cash', 'bank', 'mobile_money', 'card']),
  reference: z.string().trim().max(160).nullable().optional(),
}).strict();
