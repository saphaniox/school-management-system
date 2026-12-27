import type { RequestHandler } from 'express';

export const requirePasswordChanged: RequestHandler = (req, res, next) => {
  if (req.user?.must_change_password) {
    res.status(403).json({ error: 'Change your temporary password before continuing.' });
    return;
  }
  next();
};
