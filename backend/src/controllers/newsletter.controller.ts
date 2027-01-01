import type { RequestHandler } from 'express';
import { confirmNewsletterSubscription, requestNewsletterSubscription, unsubscribeFromNewsletter } from '../services/newsletter.service.js';
import { newsletterSubscribeSchema, newsletterTokenSchema } from '../validators/newsletter.validators.js';

export const subscribe: RequestHandler = async (req, res) => {
  const input = newsletterSubscribeSchema.parse(req.body);
  res.status(202).json(await requestNewsletterSubscription(input.email));
};

export const confirm: RequestHandler = async (req, res) => {
  const input = newsletterTokenSchema.parse(req.body);
  await confirmNewsletterSubscription(input.token);
  res.status(204).end();
};

export const unsubscribe: RequestHandler = async (req, res) => {
  const input = newsletterTokenSchema.parse(req.body);
  await unsubscribeFromNewsletter(input.token);
  res.status(204).end();
};

