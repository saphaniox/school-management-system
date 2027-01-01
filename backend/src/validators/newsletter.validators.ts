import { z } from 'zod';

export const newsletterSubscribeSchema = z.object({
  email: z.string().trim().email().max(254).transform((value) => value.toLowerCase()),
  consent: z.literal(true),
}).strict();

export const newsletterTokenSchema = z.object({
  token: z.string().min(40).max(120),
}).strict();

export const newsletterCampaignSchema = z.object({
  subject: z.string().trim().min(3).max(120),
  body: z.string().trim().min(10).max(5000),
}).strict();
