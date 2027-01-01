import { z } from 'zod';
import { isValidPushEndpoint } from '../services/web-push.service.js';

export const webPushSubscriptionSchema = z.object({
  endpoint: z.string().url().max(2048).refine(isValidPushEndpoint, 'This browser push endpoint is not supported.'),
  expirationTime: z.number().int().positive().nullable().optional(),
  keys: z.object({
    p256dh: z.string().min(80).max(100),
    auth: z.string().min(20).max(64),
  }).strict(),
}).strict();

export const webPushUnsubscribeSchema = z.object({
  endpoint: z.string().url().max(2048).refine(isValidPushEndpoint, 'This browser push endpoint is not supported.'),
}).strict();

export const sendPushCampaignSchema = z.object({
  title: z.string().trim().min(3).max(80),
  body: z.string().trim().min(4).max(180),
  url: z.string().trim().min(1).max(300).refine((value) => value.startsWith('/') && !value.startsWith('//') && !value.includes('#'), 'Enter a clean path on this app.'),
  target_audience: z.enum(['all', 'school_owners', 'school_admins', 'teachers', 'parents', 'students', 'visitors']),
  school_code: z.string().trim().regex(/^(?:[0-9]{5}|[A-HJ-NP-Z2-9]{5}|[A-F0-9]{10}|[A-F0-9]{16})$/i).transform((value) => value.toUpperCase()).optional(),
}).strict();
