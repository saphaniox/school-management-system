import { z } from 'zod';

export const updatePlatformEmailSettingsSchema = z.object({
  primary_provider: z.enum(['disabled', 'smtp', 'resend', 'brevo']),
  fallback_provider: z.enum(['smtp', 'resend', 'brevo']).nullable(),
}).refine((input) => input.primary_provider !== input.fallback_provider, {
  message: 'Primary and fallback providers must be different.',
  path: ['fallback_provider'],
});
