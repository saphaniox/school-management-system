import type { RequestHandler } from 'express';
import { env } from '../config/env.js';
import { HttpError } from '../utils/http-error.js';
import { removeBrowserPushSubscription, removeVisitorPushSubscription, saveBrowserPushSubscription, saveVisitorPushSubscription } from '../services/notifications.service.js';
import { isValidPushEndpoint, webPushReady } from '../services/web-push.service.js';
import { webPushSubscriptionSchema, webPushUnsubscribeSchema } from '../validators/web-push.validators.js';

export const pushKey: RequestHandler = (_req, res) => {
  res.json({ configured: webPushReady(), public_key: env.WEB_PUSH_VAPID_PUBLIC_KEY ?? null });
};

export const subscribePush: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const subscription = webPushSubscriptionSchema.parse(req.body);
  if (!isValidPushEndpoint(subscription.endpoint)) throw new HttpError(400, 'This browser push endpoint is not supported.');
  await saveBrowserPushSubscription(req.user.id, {
    endpoint: subscription.endpoint,
    keys: subscription.keys,
    ...(subscription.expirationTime !== undefined ? { expirationTime: subscription.expirationTime } : {}),
  });
  res.status(204).end();
};

export const unsubscribePush: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const input = webPushUnsubscribeSchema.parse(req.body);
  await removeBrowserPushSubscription(req.user.id, input.endpoint);
  res.status(204).end();
};

export const subscribeVisitorPush: RequestHandler = async (req, res) => {
  const subscription = webPushSubscriptionSchema.parse(req.body);
  if (!isValidPushEndpoint(subscription.endpoint)) throw new HttpError(400, 'This browser push endpoint is not supported.');
  const result = await saveVisitorPushSubscription({
    endpoint: subscription.endpoint,
    keys: subscription.keys,
    ...(subscription.expirationTime !== undefined ? { expirationTime: subscription.expirationTime } : {}),
  });
  res.status(200).json(result);
};

export const unsubscribeVisitorPush: RequestHandler = async (req, res) => {
  const input = webPushUnsubscribeSchema.parse(req.body);
  await removeVisitorPushSubscription(input.endpoint);
  res.status(204).end();
};
