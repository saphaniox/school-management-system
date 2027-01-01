import { randomUUID } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import type { RequestHandler } from 'express';
import multer from 'multer';
import {
  createPlatformBackupArchive,
  createPlatformRestoreJob,
  getBackupRestoreUploadLimitBytes,
  getLatestPlatformBackup,
  getPlatformBackupRestoreEnabled,
  getPlatformRestoreJobStatus,
  restoreJobsPath,
} from '../services/platform-backup.service.js';
import { recordPlatformAdminAudit } from '../models/platform-admin.model.js';
import { HttpError } from '../utils/http-error.js';
import { platformBackupRestoreSchema } from '../validators/platform-backup.validators.js';

export const receivePlatformBackupUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => {
      void mkdir(restoreJobsPath(), { recursive: true, mode: 0o700 })
        .then(() => callback(null, restoreJobsPath()))
        .catch((error: unknown) => callback(error as Error, ''));
    },
    filename: (_req, _file, callback) => callback(null, `upload-${randomUUID()}.tmp`),
  }),
  limits: {
    fileSize: getBackupRestoreUploadLimitBytes(),
    files: 1,
    fields: 1,
    fieldSize: 64,
  },
  fileFilter: (_req, file, callback) => {
    if (!file.originalname.toLowerCase().endsWith('.tar.gz')) {
      callback(new HttpError(415, 'Upload a full Sapsms backup archive with the .tar.gz extension.'));
      return;
    }
    callback(null, true);
  },
}).single('file');

export const requirePlatformRestoreEnabled: RequestHandler = (_req, _res, next) => {
  void getPlatformBackupRestoreEnabled()
    .then((enabled) => {
      if (!enabled) {
        next(new HttpError(503, 'In-app restore is not enabled or the restore worker is unavailable.'));
        return;
      }
      next();
    })
    .catch(next);
};

export const backupInformation: RequestHandler = async (_req, res) => {
  const backup = await getLatestPlatformBackup();
  res.json({
    restore_enabled: await getPlatformBackupRestoreEnabled(),
    latest_backup_at: backup?.exported_at ?? null,
    latest_backup_available: backup !== null,
  });
};

export const downloadLatestPlatformBackup: RequestHandler = async (_req, res, next) => {
  const backup = await getLatestPlatformBackup();
  if (!backup) throw new HttpError(404, 'No completed full-system backup is available to download.');
  const admin = _req.platformAdmin;
  if (!admin) throw new HttpError(401, 'Platform admin authentication required.');
  await recordPlatformAdminAudit({
    adminId: admin.id,
    actorEmail: admin.email,
    action: 'backup.downloaded',
    targetType: 'full_system_backup',
    targetId: backup.name,
    details: { exported_at: backup.exported_at },
  });

  const date = backup.name;
  const archive = createPlatformBackupArchive(backup.directory);
  let stderr = '';
  let errorForwarded = false;
  const fail = (error: Error) => {
    if (errorForwarded) return;
    errorForwarded = true;
    if (!res.headersSent) next(error);
    else res.destroy(error);
  };
  archive.stderr.on('data', (chunk: Buffer) => {
    if (stderr.length < 4096) stderr += chunk.toString('utf8').slice(0, 4096 - stderr.length);
  });
  archive.once('error', fail);
  archive.once('close', (code) => {
    if (code !== 0) {
      fail(new Error(`Could not package the full-system backup archive. ${stderr}`));
    }
  });
  res.setHeader('Content-Type', 'application/gzip');
  res.setHeader('Content-Disposition', `attachment; filename="sapsms-full-backup-${date}.tar.gz"`);
  res.setHeader('Cache-Control', 'no-store');
  archive.stdout.pipe(res);
  res.once('close', () => {
    if (!res.writableEnded) archive.kill();
  });
};

export const queuePlatformRestore: RequestHandler = async (req, res) => {
  if (!req.file) throw new HttpError(400, 'Choose a full-system backup archive to upload.');
  const admin = req.platformAdmin;
  if (!admin) throw new HttpError(401, 'Platform admin authentication required.');
  const { mode } = platformBackupRestoreSchema.parse(req.body);
  await recordPlatformAdminAudit({
    adminId: admin.id,
    actorEmail: admin.email,
    action: 'backup.restore_requested',
    targetType: 'full_system_backup',
    details: { mode },
  });
  const job = await createPlatformRestoreJob(mode, req.file.path);
  res.status(202).json(job);
};

export const platformRestoreJobStatus: RequestHandler = async (req, res) => {
  const id = req.params.id;
  const token = req.get('X-Backup-Status-Token');
  if (typeof id !== 'string' || typeof token !== 'string') {
    throw new HttpError(404, 'Restore job not found.');
  }
  res.json(await getPlatformRestoreJobStatus(id, token));
};
