import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { spawn } from 'node:child_process';
import { open, mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import { HttpError } from '../utils/http-error.js';

const backupDirectory = path.resolve(env.BACKUP_STATUS_DIR);
const restoreJobsDirectory = path.resolve(env.RESTORE_JOBS_DIR);
const restoreWorkerReadyPath = path.join(restoreJobsDirectory, 'worker-ready');
const backupNamePattern = /^\d{8}T\d{6}Z$/;
const jobIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type PlatformRestoreMode = 'replace' | 'merge';
export type PlatformRestoreState = 'queued' | 'processing' | 'completed' | 'failed';

interface BackupJobStatus {
  id: string;
  mode: PlatformRestoreMode;
  state: PlatformRestoreState;
  submitted_at: string;
  started_at?: string;
  completed_at?: string;
  message?: string;
  status_token_hash: string;
}

export async function getLatestPlatformBackup() {
  let entries;
  try {
    entries = await readdir(backupDirectory, { withFileTypes: true });
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }

  const completed = await Promise.all(entries
    .filter((entry) => entry.isDirectory() && backupNamePattern.test(entry.name))
    .map(async (entry) => {
      const directory = path.join(backupDirectory, entry.name);
      try {
        const [marker, registryDump, checksums] = await Promise.all([
          stat(path.join(directory, 'completed-at.txt')),
          stat(path.join(directory, 'databases', 'registry.dump')),
          stat(path.join(directory, 'SHA256SUMS')),
        ]);
        if (!marker.isFile() || !registryDump.isFile() || !checksums.isFile()) return null;
        const exportedAt = (await readFile(path.join(directory, 'completed-at.txt'), 'utf8')).trim();
        return { directory, name: entry.name, exported_at: exportedAt };
      } catch (error) {
        if (isMissing(error)) return null;
        throw error;
      }
    }));

  return completed
    .filter((backup): backup is NonNullable<typeof backup> => backup !== null)
    .sort((left, right) => right.name.localeCompare(left.name))[0] ?? null;
}

export function createPlatformBackupArchive(directory: string) {
  return spawn('tar', ['-czf', '-', '-C', backupDirectory, path.basename(directory)], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

export async function getPlatformBackupRestoreEnabled() {
  if (!env.BACKUP_RESTORE_ENABLED) return false;
  try {
    const heartbeat = await stat(restoreWorkerReadyPath);
    const age = Date.now() - heartbeat.mtimeMs;
    return age >= 0 && age < 30_000;
  } catch (error) {
    if (isMissing(error)) return false;
    throw error;
  }
}

export async function createPlatformRestoreJob(
  mode: PlatformRestoreMode,
  uploadedFilePath: string
) {
  if (!(await getPlatformBackupRestoreEnabled())) {
    await unlink(uploadedFilePath).catch(ignoreMissing);
    throw new HttpError(503, 'In-app restore is not enabled for this deployment.');
  }

  await mkdir(restoreJobsDirectory, { recursive: true, mode: 0o700 });
  const lockPath = path.join(restoreJobsDirectory, 'restore.lock');
  let lock;
  try {
    lock = await open(lockPath, 'wx', 0o600);
  } catch (error) {
    if (!isAlreadyExists(error)) throw error;
    const activeId = await readRestoreLock(lockPath);
    const activeStatus = activeId ? await readJobStatus(activeId) : null;
    if (activeStatus?.state === 'failed' && mode !== 'replace') {
      await unlink(uploadedFilePath).catch(ignoreMissing);
      throw new HttpError(409, 'A previous restore stopped after changing data. Choose Replace to recover the system.');
    }
    if (activeStatus?.state !== 'failed' && activeStatus?.state !== 'completed') {
      await unlink(uploadedFilePath).catch(ignoreMissing);
      throw new HttpError(409, 'Another restore is queued or running. Wait for it to finish before starting another.');
    }
    await unlink(lockPath);
    if (activeStatus.state === 'completed') {
      await unlink(path.join(restoreJobsDirectory, 'maintenance.lock')).catch(ignoreMissing);
    }
    lock = await open(lockPath, 'wx', 0o600);
  }

  const id = randomUUID();
  const statusToken = randomBytes(32).toString('base64url');
  const uploadedArchive = path.join(restoreJobsDirectory, `restore-${id}.tar.gz`);
  const status: BackupJobStatus = {
    id,
    mode,
    state: 'queued',
    submitted_at: new Date().toISOString(),
    status_token_hash: createHash('sha256').update(statusToken).digest('hex'),
  };
  try {
    await lock.writeFile(JSON.stringify({ id }), 'utf8');
    await lock.close();
    await rename(uploadedFilePath, uploadedArchive);
    await writeJsonAtomically(jobStatusPath(id), status);
    await writeJsonAtomically(path.join(restoreJobsDirectory, `restore-${id}.pending.json`), { id, mode });
    return { job_id: id, status_token: statusToken, state: status.state };
  } catch (error) {
    await lock.close().catch(() => undefined);
    await unlink(uploadedArchive).catch(ignoreMissing);
    await unlink(uploadedFilePath).catch(ignoreMissing);
    await unlink(lockPath).catch(ignoreMissing);
    throw error;
  }
}

export async function getPlatformRestoreJobStatus(id: string, statusToken: string) {
  if (!jobIdPattern.test(id) || !/^[A-Za-z0-9_-]{43}$/.test(statusToken)) {
    throw new HttpError(404, 'Restore job not found.');
  }
  const job = await readJobStatus(id);
  if (!job || !safeTokenMatch(job.status_token_hash, statusToken)) {
    throw new HttpError(404, 'Restore job not found.');
  }
  return {
    id: job.id,
    mode: job.mode,
    state: job.state,
    submitted_at: job.submitted_at,
    ...(job.started_at ? { started_at: job.started_at } : {}),
    ...(job.completed_at ? { completed_at: job.completed_at } : {}),
    ...(job.message ? { message: job.message } : {}),
  };
}

export function restoreJobsPath() {
  return restoreJobsDirectory;
}

export function getBackupRestoreUploadLimitBytes() {
  return env.MAX_BACKUP_UPLOAD_GB * 1024 ** 3;
}

function jobStatusPath(id: string) {
  return path.join(restoreJobsDirectory, `restore-${id}.status.json`);
}

async function readJobStatus(id: string) {
  if (!jobIdPattern.test(id)) return null;
  try {
    return JSON.parse(await readFile(jobStatusPath(id), 'utf8')) as BackupJobStatus;
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

async function readRestoreLock(lockPath: string) {
  try {
    const lock = JSON.parse(await readFile(lockPath, 'utf8')) as { id?: unknown };
    return typeof lock.id === 'string' && jobIdPattern.test(lock.id) ? lock.id : null;
  } catch (error) {
    if (isMissing(error)) return null;
    throw error;
  }
}

async function writeJsonAtomically(filePath: string, value: unknown) {
  const temporaryPath = `${filePath}.${randomUUID()}.tmp`;
  await writeFile(temporaryPath, JSON.stringify(value), { mode: 0o600, flag: 'wx' });
  await rename(temporaryPath, filePath);
}

function safeTokenMatch(expectedHash: string, token: string) {
  const actualHash = createHash('sha256').update(token).digest('hex');
  const expected = Buffer.from(expectedHash, 'hex');
  const actual = Buffer.from(actualHash, 'hex');
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function isMissing(error: unknown): error is NodeJS.ErrnoException {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
}

function isAlreadyExists(error: unknown): error is NodeJS.ErrnoException {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'EEXIST';
}

function ignoreMissing(error: unknown) {
  if (!isMissing(error)) throw error;
}
