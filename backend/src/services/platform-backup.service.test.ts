import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, utimes, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';

const root = await mkdtemp(path.join(os.tmpdir(), 'sapsms-platform-backup-test-'));
const jobsDirectory = path.join(root, 'jobs');
process.env.DATABASE_URL = 'postgresql://test:test@127.0.0.1:5432/postgres';
process.env.TENANT_RUNTIME_SECRET = 'test-secret-with-at-least-thirty-two-characters';
process.env.RESTORE_JOBS_DIR = jobsDirectory;
process.env.BACKUP_STATUS_DIR = path.join(root, 'backups');
process.env.BACKUP_RESTORE_ENABLED = 'true';

await mkdir(jobsDirectory, { recursive: true });
await writeFile(path.join(jobsDirectory, 'worker-ready'), new Date().toISOString());
const {
  createPlatformRestoreJob,
  getPlatformBackupRestoreEnabled,
  getPlatformRestoreJobStatus,
} = await import('./platform-backup.service.js');
const { HttpError } = await import('../utils/http-error.js');

after(async () => {
  await rm(root, { recursive: true, force: true });
});

test('requires a current restore-worker heartbeat', async () => {
  assert.equal(await getPlatformBackupRestoreEnabled(), true);
  const readyPath = path.join(jobsDirectory, 'worker-ready');
  await writeFile(readyPath, 'stale');
  const staleDate = new Date(Date.now() - 60_000);
  await utimes(readyPath, staleDate, staleDate);
  assert.equal(await getPlatformBackupRestoreEnabled(), false);
  await writeFile(readyPath, new Date().toISOString());
});

test('queues one protected restore and rejects a concurrent upload', async () => {
  const queue = path.join(root, 'jobs');
  await mkdir(queue, { recursive: true });
  const uploadedArchive = path.join(queue, 'first-upload.tmp');
  await writeFile(uploadedArchive, 'backup fixture');

  const job = await createPlatformRestoreJob('merge', uploadedArchive);
  assert.equal(job.state, 'queued');
  const status = await getPlatformRestoreJobStatus(job.job_id, job.status_token);
  assert.equal(status.mode, 'merge');
  assert.equal(status.state, 'queued');

  await assert.rejects(
    getPlatformRestoreJobStatus(job.job_id, 'invalid-status-token'),
    (error: unknown) => error instanceof HttpError && error.status === 404
  );

  const secondUpload = path.join(queue, 'second-upload.tmp');
  await writeFile(secondUpload, 'second fixture');
  await assert.rejects(
    createPlatformRestoreJob('replace', secondUpload),
    (error: unknown) => error instanceof HttpError && error.status === 409
  );
  await assert.rejects(readFile(secondUpload));
});
