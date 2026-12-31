import { z } from 'zod';
import {
  isSupportedCountry,
  isSupportedCurrency,
  isSupportedTimeZone,
  isValidPhoneNumber,
} from '../utils/regional-data.js';

const gradingBand = z.object({
  label: z.string().trim().min(1).max(32),
  min_percent: z.number().finite().min(0).max(100),
}).strict();

export const updateSchoolSchema = z.object({
  name: z.string().trim().min(1).max(160).optional(),
  short_name: z.string().trim().max(80).nullable().optional(),
  country: z.string().trim().min(2).max(80).refine(isSupportedCountry, 'Choose a supported country.').optional(),
  currency: z.string().trim().regex(/^[A-Za-z]{3}$/).transform((value) => value.toUpperCase())
    .refine(isSupportedCurrency, 'Choose a supported ISO currency code.').optional(),
  timezone: z.string().trim().min(1).max(100).refine(isSupportedTimeZone, 'Choose a valid time zone.').optional(),
  week_start_day: z.number().int().min(0).max(6).optional(),
  grading_scale: z.enum(['letter', 'percentage', 'numeric']).optional(),
  grading_bands: z.array(gradingBand).min(1).max(20)
    .refine((bands) => new Set(bands.map((band) => band.label.toLowerCase())).size === bands.length, {
      message: 'Grading band labels must be unique.',
    })
    .refine((bands) => new Set(bands.map((band) => band.min_percent)).size === bands.length, {
      message: 'Grading band thresholds must be unique.',
    })
    .refine((bands) => bands.some((band) => band.min_percent === 0), {
      message: 'Include a fallback grading band starting at 0 percent.',
    })
    .optional(),
  motto: z.string().trim().max(500).nullable().optional(),
  address: z.string().trim().max(500).nullable().optional(),
  phone: z.string().trim().max(40).refine(isValidPhoneNumber, 'Enter a valid phone number with country code when applicable.')
    .nullable().optional(),
  email: z.string().email().max(254).nullable().optional(),
  logo_url: z.string().regex(/^\/api\/files\/[0-9a-fA-F-]{36}$/).nullable().optional(),
}).strict();
