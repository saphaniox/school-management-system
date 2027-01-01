import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';
import { env } from '../config/env.js';
import { recordEmailEvent, type DeliveryStatus } from '../models/email-delivery.model.js';

function matchesSecret(received: string | undefined, expected: string | undefined) {
  if (!received || !expected) return false;
  const left = Buffer.from(received);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

function verifyResend(req: Parameters<RequestHandler>[0], rawBody: Buffer) {
  if (!env.RESEND_WEBHOOK_SECRET) return false;
  const id = req.get('svix-id');
  const timestamp = req.get('svix-timestamp');
  const signatureHeader = req.get('svix-signature');
  if (!id || !timestamp || !signatureHeader || !/^\d+$/.test(timestamp)) return false;
  if (Math.abs(Date.now() / 1000 - Number(timestamp)) > 300) return false;
  let secret: Buffer;
  try {
    secret = Buffer.from(env.RESEND_WEBHOOK_SECRET.replace(/^whsec_/, ''), 'base64');
  } catch {
    return false;
  }
  const expected = createHmac('sha256', secret).update(`${id}.${timestamp}.${rawBody.toString('utf8')}`).digest('base64');
  return signatureHeader.split(' ').some((versioned) => {
    const [version, signature] = versioned.split(',', 2);
    return version === 'v1' && matchesSecret(signature, expected);
  });
}

function object(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function stringField(value: unknown, ...keys: string[]) {
  const record = object(value);
  for (const key of keys) if (typeof record?.[key] === 'string' && record[key]) return record[key] as string;
  return null;
}

function mappedStatus(provider: 'resend' | 'brevo', eventType: string): DeliveryStatus | null {
  const event = eventType.toLowerCase().replaceAll('_', '.');
  if (event.includes('delay') || event.includes('soft.bounce')) return 'deferred';
  if (event.includes('deliver')) return 'delivered';
  if (event.includes('complain') || event.includes('spam')) return 'complained';
  if (event.includes('bounce') || event.includes('blocked') || event.includes('invalid')) return 'bounced';
  if (event.includes('fail') || event.includes('error') || event.includes('suppress')) return 'failed';
  if (provider === 'resend' && event === 'email.sent') return 'accepted';
  return null;
}

export const receiveEmailWebhook: RequestHandler = async (req, res) => {
  const provider = req.params.provider;
  if (provider !== 'resend' && provider !== 'brevo') {
    res.status(404).json({ error: 'Webhook provider not found.' });
    return;
  }
  if (!Buffer.isBuffer(req.body)) {
    res.status(400).json({ error: 'Webhook payload must be JSON.' });
    return;
  }
  const rawBody = req.body as Buffer;
  const authorized = provider === 'resend'
    ? verifyResend(req, rawBody)
    : matchesSecret(req.get('x-saptech-webhook-token'), env.BREVO_WEBHOOK_SECRET);
  if (!authorized) {
    res.status(env[provider === 'resend' ? 'RESEND_WEBHOOK_SECRET' : 'BREVO_WEBHOOK_SECRET'] ? 401 : 503)
      .json({ error: 'Webhook authentication failed or is not configured.' });
    return;
  }
  let payload: unknown;
  try {
    payload = JSON.parse(rawBody.toString('utf8'));
  } catch {
    res.status(400).json({ error: 'Invalid JSON webhook payload.' });
    return;
  }
  const data = provider === 'resend' ? object(object(payload)?.data) : object(payload);
  const eventType = stringField(payload, 'type', 'event')?.toLowerCase();
  const messageId = provider === 'resend'
    ? stringField(data, 'email_id', 'id')
    : stringField(data, 'message-id', 'messageId', 'message_id');
  if (!eventType || !messageId) {
    res.status(400).json({ error: 'Webhook event is missing its type or message ID.' });
    return;
  }
  const status = mappedStatus(provider, eventType);
  if (!status) {
    res.status(200).json({ received: true, ignored: true });
    return;
  }
  const recipient = provider === 'resend' ? (Array.isArray(data?.to) ? data.to[0] : data?.to) : data?.email;
  const recipientHash = typeof recipient === 'string'
    ? createHash('sha256').update(recipient.trim().toLowerCase()).digest('hex')
    : null;
  const eventTime = provider === 'resend' ? stringField(payload, 'created_at') : null;
  const brevoTimestamp = object(payload)?.ts_event;
  const occurredAt = eventTime ? new Date(eventTime)
    : typeof brevoTimestamp === 'number' ? new Date(brevoTimestamp * 1000) : new Date();
  const eventKey = createHash('sha256').update(rawBody).digest('hex');
  await recordEmailEvent({ provider, eventKey, messageId, eventType, status, recipientHash, occurredAt: Number.isNaN(occurredAt.valueOf()) ? new Date() : occurredAt });
  res.json({ received: true });
};
