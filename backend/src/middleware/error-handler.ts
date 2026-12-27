import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import multer from 'multer';
import { HttpError } from '../utils/http-error.js';

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  void _next;
  if (error instanceof ZodError) {
    res.status(400).json({
      error: 'Invalid request.',
      details: error.issues.map(({ path, code, message }) => ({ path, code, message })),
    });
    return;
  }
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  if (error instanceof multer.MulterError) {
    const status = error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    res.status(status).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'File exceeds the upload size limit.' : 'Invalid file upload.' });
    return;
  }

  const dbCode =
    typeof error === 'object' && error !== null && 'code' in error
      ? String(error.code)
      : undefined;
  if (dbCode === '23505') {
    res.status(409).json({ error: 'A record with these details already exists.' });
    return;
  }
  if (dbCode === '23503' || dbCode === '23514' || dbCode === '22P02') {
    res.status(400).json({ error: 'The request references invalid or incompatible data.' });
    return;
  }

  console.error('Unhandled API error', error);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
};
