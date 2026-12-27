import type { RequestHandler } from 'express';
import { env } from '../config/env.js';

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

export const requireTrustedOrigin: RequestHandler = (req, res, next) => {
  if (safeMethods.has(req.method)) {
    next();
    return;
  }

  if (req.get('origin') !== env.APP_ORIGIN) {
    res.status(403).json({ error: 'Request origin is not allowed.' });
    return;
  }
  next();
};
