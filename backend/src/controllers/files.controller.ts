import type { RequestHandler } from 'express';
import multer from 'multer';
import { env } from '../config/env.js';
import { HttpError } from '../utils/http-error.js';
import { getDownloadableFile, removeStoredFile, saveUploadedFile } from '../services/files.service.js';

function fileIdFromRequest(req: Parameters<RequestHandler>[0]) {
  const id = req.params.id;
  if (typeof id !== 'string') throw new HttpError(400, 'Invalid file ID.');
  return id;
}

export const receiveUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.MAX_UPLOAD_MB * 1024 * 1024, files: 1 },
}).single('file');

export const upload: RequestHandler = async (req, res) => {
  if (!req.user || !req.file) throw new HttpError(400, 'Choose a file to upload.');
  res.status(201).json(await saveUploadedFile(req.user.school_id, req.user.id, req.file));
};

export const download: RequestHandler = async (req, res, next) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const id = fileIdFromRequest(req);
  const file = await getDownloadableFile(id, req.user.school_id, req.user.id, req.user.role);
  const disposition = file.mime_type.startsWith('image/') ? 'inline' : 'attachment';
  res.type(file.mime_type);
  res.setHeader(
    'Content-Disposition',
    `${disposition}; filename="download${file.extension}"`
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(file.filePath, (error) => {
    if (error) next(error);
  });
};

export const remove: RequestHandler = async (req, res) => {
  if (!req.user) throw new HttpError(401, 'Authentication required.');
  const id = fileIdFromRequest(req);
  await removeStoredFile(id, req.user.school_id, req.user.id, req.user.role);
  res.status(204).end();
};
