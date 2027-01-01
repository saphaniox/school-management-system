import { randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import {
  access,
  chmod,
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  unlink,
  writeFile,
} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';

const { Pool } = pg;
const jobsDirectory = path.resolve(process.env.RESTORE_JOBS_DIR ?? '/restore-jobs');
const storageDirectory = path.resolve(process.env.STORAGE_DIR ?? '/private-uploads');
const restoreDatabaseUrl = process.env.RESTORE_DATABASE_URL?.trim() ?? '';
const migrationDatabaseUrl = process.env.DATABASE_URL?.trim() ?? '';
const restoreScript = process.env.RESTORE_SCRIPT ?? '/opt/saptech/restore.sh';
const workerReadyPath = path.join(jobsDirectory, 'worker-ready');
const maxExpandedBytes = Number(process.env.MAX_BACKUP_EXPANDED_GB ?? '100') * 1024 ** 3;
const tenantDatabasePattern = /^school_(?:[a-z0-9_]{1,20}_)?([a-f0-9]{32})$/;
const uploadFilePattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(?:webp|pdf)$/;
const maxArchiveEntries = 200_000;

type RestoreMode = 'replace' | 'merge';
type RestoreState = 'queued' | 'processing' | 'completed' | 'failed';

interface RestoreJob {
  id: string;
  mode: RestoreMode;
}

interface RestoreStatus extends RestoreJob {
  state: RestoreState;
  submitted_at: string;
  started_at?: string;
  completed_at?: string;
  message?: string;
  status_token_hash: string;
}

interface TenantRecord {
  id: string;
  database_name: string;
  school_code: string;
  [column: string]: unknown;
}

async function main() {
  await mkdir(jobsDirectory, { recursive: true, mode: 0o700 });
  await unlink(workerReadyPath).catch(ignoreMissing);
  if (!restoreDatabaseUrl) {
    console.error('Restore worker is waiting for RESTORE_DATABASE_URL configuration.');
  } else {
    try {
      await verifyWorkerConfiguration();
      await recoverInterruptedJobs();
      await updateWorkerHeartbeat();
      const heartbeatTimer = setInterval(() => {
        void updateWorkerHeartbeat().catch((error: unknown) => {
          console.error('Restore worker readiness heartbeat failed.', error);
        });
      }, 5_000);
      heartbeatTimer.unref();
    } catch (error) {
      console.error('Restore worker configuration is incomplete.', error);
    }
  }
  for (;;) {
    if (restoreDatabaseUrl && await exists(workerReadyPath)) {
      try {
        await processNextJob();
      } catch (error) {
        console.error('Restore worker could not process a queued job.', error);
      }
    }
    await delay(3_000);
  }
}

async function verifyWorkerConfiguration() {
  if (!migrationDatabaseUrl) throw new Error('DATABASE_URL is required for post-restore schema migrations.');
  const restoreRoleName = decodeURIComponent(new URL(restoreDatabaseUrl).username);
  const provisionerRoleName = decodeURIComponent(new URL(migrationDatabaseUrl).username);
  if (restoreRoleName === provisionerRoleName) {
    throw new Error('RESTORE_DATABASE_URL must use a separate login from the migration provisioner.');
  }
  await access(restoreScript);
  const restoreRole = await readRoleAccess(restoreDatabaseUrl, provisionerRoleName);
  if (
    restoreRole.rolsuper
    || !restoreRole.rolcreatedb
    || !restoreRole.rolbypassrls
    || !restoreRole.can_assume_provisioner
  ) {
    throw new Error('Restore login must be non-superuser, have CREATEDB/BYPASSRLS, and be a member of the migration provisioner role.');
  }
  const migrationRole = await readRoleAccess(migrationDatabaseUrl, provisionerRoleName);
  if (
    migrationRole.rolsuper
    || !migrationRole.rolcreatedb
    || !migrationRole.rolcreaterole
    || migrationRole.rolbypassrls
  ) {
    throw new Error('Migration DATABASE_URL must use the normal non-superuser provisioner with CREATEDB/CREATEROLE and without BYPASSRLS.');
  }
}

async function readRoleAccess(connectionString: string, provisionerRole: string) {
  const pool = new Pool({ connectionString: databaseUrl(connectionString, 'postgres'), max: 1 });
  try {
    const result = await pool.query<{
      rolsuper: boolean;
      rolcreatedb: boolean;
      rolcreaterole: boolean;
      rolbypassrls: boolean;
      can_assume_provisioner: boolean;
    }>(
      `SELECT role.rolsuper, role.rolcreatedb, role.rolcreaterole, role.rolbypassrls,
              pg_has_role(current_user, $1, 'MEMBER') AS can_assume_provisioner
         FROM pg_roles role
        WHERE role.rolname = current_user`,
      [provisionerRole]
    );
    if (!result.rows[0]) throw new Error('Could not inspect restore database role privileges.');
    return result.rows[0];
  } finally {
    await pool.end();
  }
}

async function updateWorkerHeartbeat() {
  await writeFile(workerReadyPath, new Date().toISOString(), { mode: 0o600 });
}

async function processNextJob() {
  const entries = await readdir(jobsDirectory);
  const pending = entries
    .filter((name) => /^restore-[0-9a-f-]{36}\.pending\.json$/.test(name))
    .sort();
  const pendingPath = pending[0] ? path.join(jobsDirectory, pending[0]) : null;
  if (!pendingPath) return;

  const job = JSON.parse(await readFile(pendingPath, 'utf8')) as RestoreJob;
  if (!isValidJob(job)) {
    await unlink(pendingPath);
    console.error('Ignoring an invalid restore job request.');
    return;
  }
  const processingPath = pendingPath.replace(/\.pending\.json$/, '.processing.json');
  try {
    await rename(pendingPath, processingPath);
  } catch (error) {
    if (isMissing(error)) return;
    throw error;
  }

  const statusPath = path.join(jobsDirectory, `restore-${job.id}.status.json`);
  const status = JSON.parse(await readFile(statusPath, 'utf8')) as RestoreStatus;
  const archivePath = path.join(jobsDirectory, `restore-${job.id}.tar.gz`);
  const workDirectory = await mkdtemp(path.join(os.tmpdir(), 'sapsms-restore-'));
  const maintenancePath = path.join(jobsDirectory, 'maintenance.lock');
  const maintenanceWasAlreadyActive = await exists(maintenancePath);
  let destructiveWorkStarted = false;

  try {
    await writeStatus(statusPath, {
      ...status,
      state: 'processing',
      started_at: new Date().toISOString(),
    });
    const backupDirectory = await validateAndExtractBackup(archivePath, workDirectory);
    await validateDatabaseDumps(backupDirectory);
    const backupTenants = await readBackupTenants(backupDirectory);
    const uploadDirectory = await extractAndValidateUploads(backupDirectory, workDirectory);
    if (job.mode === 'merge') await validateCurrentMergeConflicts(backupTenants);

    await writeFile(maintenancePath, JSON.stringify({ id: job.id }), { mode: 0o600 });
    await delay(3_000);

    if (job.mode === 'replace') {
      destructiveWorkStarted = true;
      await runCommand('/bin/sh', [restoreScript], {
        cwd: backupDirectory,
        env: {
          ...process.env,
          RESTORE_FROM: backupDirectory,
          RESTORE_DATABASE_URL: restoreDatabaseUrl,
          CONFIRM_RESTORE: 'YES',
          UPLOADS_DIR: storageDirectory,
        },
      });
      await transferRestoredOwnership('school_registry');
      for (const tenant of backupTenants) {
        await transferRestoredOwnership(tenant.database_name);
      }
    } else {
      await validateCurrentMergeConflicts(backupTenants);
      destructiveWorkStarted = true;
      await mergeBackup(backupDirectory, backupTenants);
    }
    await applyUploads(uploadDirectory, job.mode);

    await runMigrations();
    await writeStatus(statusPath, {
      ...status,
      state: 'completed',
      started_at: status.started_at ?? new Date().toISOString(),
      completed_at: new Date().toISOString(),
      message: job.mode === 'replace'
        ? 'The full backup was restored. Sign in again using an account from that backup.'
        : 'Backed-up school data was restored. Schools not present in the backup and current platform-admin settings were preserved.',
    });
    await unlink(maintenancePath).catch(ignoreMissing);
    await unlink(path.join(jobsDirectory, 'restore.lock')).catch(ignoreMissing);
    await unlink(archivePath).catch(ignoreMissing);
    await unlink(processingPath).catch(ignoreMissing);
  } catch (error) {
    console.error(`Restore job ${job.id} failed.`, error);
    await writeStatus(statusPath, {
      ...status,
      state: 'failed',
      started_at: status.started_at ?? new Date().toISOString(),
      completed_at: new Date().toISOString(),
      message: destructiveWorkStarted
        ? 'The restore stopped after changing data. Maintenance remains active. Upload a verified full backup and choose Replace to recover, or contact the database operator.'
        : 'The uploaded backup could not be verified or prepared. No school records were changed.',
    });
    if (!destructiveWorkStarted) {
      if (!maintenanceWasAlreadyActive) await unlink(maintenancePath).catch(ignoreMissing);
      await unlink(path.join(jobsDirectory, 'restore.lock')).catch(ignoreMissing);
    }
    await unlink(processingPath).catch(ignoreMissing);
    await unlink(archivePath).catch(ignoreMissing);
  } finally {
    await rm(workDirectory, { recursive: true, force: true });
  }
}

async function recoverInterruptedJobs() {
  if (restoreDatabaseUrl) await cleanupStaleStagingDatabases();
  const entries = await readdir(jobsDirectory);
  for (const name of entries.filter((entry) => /^restore-[0-9a-f-]{36}\.processing\.json$/.test(entry))) {
    const processingPath = path.join(jobsDirectory, name);
    const pendingPath = processingPath.replace(/\.processing\.json$/, '.pending.json');
    const job = JSON.parse(await readFile(processingPath, 'utf8')) as RestoreJob;
    if (!isValidJob(job)) continue;
    const statusPath = path.join(jobsDirectory, `restore-${job.id}.status.json`);
    const status = JSON.parse(await readFile(statusPath, 'utf8')) as RestoreStatus;
    const queuedStatus: RestoreStatus = { ...status, state: 'queued' };
    delete queuedStatus.message;
    await writeStatus(statusPath, queuedStatus);
    await rename(processingPath, pendingPath);
    await writeFile(path.join(jobsDirectory, 'maintenance.lock'), JSON.stringify({ id: job.id }), { mode: 0o600 });
    await writeFile(path.join(jobsDirectory, 'restore.lock'), JSON.stringify({ id: job.id }), { mode: 0o600 });
  }
  const lockPath = path.join(jobsDirectory, 'restore.lock');
  if (await exists(lockPath)) {
    const lock = JSON.parse(await readFile(lockPath, 'utf8')) as { id?: unknown };
    if (typeof lock.id === 'string') {
      const statusPath = path.join(jobsDirectory, `restore-${lock.id}.status.json`);
      if ((await exists(statusPath)) && (JSON.parse(await readFile(statusPath, 'utf8')) as RestoreStatus).state === 'completed') {
        await unlink(lockPath).catch(ignoreMissing);
        await unlink(path.join(jobsDirectory, 'maintenance.lock')).catch(ignoreMissing);
      }
    }
  }
}

async function cleanupStaleStagingDatabases() {
  const controlPool = new Pool({ connectionString: databaseUrl(restoreDatabaseUrl, 'postgres'), max: 1 });
  try {
    const result = await controlPool.query<{ datname: string }>(
      "SELECT datname FROM pg_database WHERE datname ~ '^sapsms_restore_[a-f0-9]{32}$'"
    );
    for (const { datname } of result.rows) {
      await controlPool.query(`DROP DATABASE IF EXISTS ${quoteIdentifier(datname)}`);
    }
  } finally {
    await controlPool.end();
  }
}

async function validateAndExtractBackup(archivePath: string, workDirectory: string) {
  const listing = await captureCommand('tar', ['-tzf', archivePath]);
  const entries = listing.split(/\r?\n/).filter(Boolean);
  if (entries.length > maxArchiveEntries) throw new Error('Backup archive contains too many entries.');
  if (!entries.length) throw new Error('Backup archive is empty.');
  const types = (await captureCommand('tar', ['-tvzf', archivePath])).split(/\r?\n/).filter(Boolean);
  validateArchiveTypesAndSize(types, entries.length);

  let archiveRoot: string | null = null;
  const fileNames = new Set<string>();
  for (const entry of entries) {
    const segments = entry.replace(/\\/g, '/').replace(/\/+$/, '').split('/');
    const rootName = segments[0];
    if (!rootName || !/^\d{8}T\d{6}Z$/.test(rootName)) {
      throw new Error('Backup archive has an invalid directory structure.');
    }
    if (archiveRoot && archiveRoot !== rootName) throw new Error('Backup archive contains more than one backup folder.');
    archiveRoot = rootName;
    if (segments.length === 1) continue;

    const relativePath = segments.slice(1).join('/');
    const valid = relativePath === 'completed-at.txt'
      || relativePath === 'SHA256SUMS'
      || relativePath === 'offsite-uploaded-at.txt'
      || relativePath === 'private-uploads.tar.gz'
      || relativePath === 'databases'
      || relativePath === 'databases/registry.dump'
      || /^databases\/school_(?:[a-z0-9_]{1,20}_)?[a-f0-9]{32}\.dump$/.test(relativePath);
    if (!valid) throw new Error('Backup archive contains an unexpected path.');
    if (!entry.endsWith('/') && fileNames.has(relativePath)) throw new Error('Backup archive contains duplicate paths.');
    fileNames.add(relativePath);
  }
  if (!archiveRoot || !fileNames.has('completed-at.txt') || !fileNames.has('SHA256SUMS') || !fileNames.has('databases/registry.dump')) {
    throw new Error('Backup archive is incomplete.');
  }

  await runCommand('tar', [
    '-xzf', archivePath, '-C', workDirectory, '--strip-components=1',
    '--no-same-owner', '--no-same-permissions',
  ]);
  const backupDirectory = workDirectory;
  await runCommand('sha256sum', ['--check', 'SHA256SUMS'], { cwd: backupDirectory });
  return backupDirectory;
}

async function validateDatabaseDumps(backupDirectory: string) {
  await runCommand('pg_restore', ['--list', path.join(backupDirectory, 'databases', 'registry.dump')]);
  const files = await readdir(path.join(backupDirectory, 'databases'));
  const tenantDumps = files.filter((name) => name !== 'registry.dump');
  for (const name of tenantDumps) {
    if (!/^school_(?:[a-z0-9_]{1,20}_)?[a-f0-9]{32}\.dump$/.test(name)) {
      throw new Error('Backup archive contains an invalid school database name.');
    }
    await runCommand('pg_restore', ['--list', path.join(backupDirectory, 'databases', name)]);
  }
}

async function readBackupTenants(backupDirectory: string) {
  const stageDatabase = `sapsms_restore_${cryptoRandomId()}`;
  const adminDatabaseUrl = databaseUrl(restoreDatabaseUrl, 'postgres');
  const stageUrl = databaseUrl(restoreDatabaseUrl, stageDatabase);
  const controlPool = new Pool({ connectionString: adminDatabaseUrl, max: 1 });
  let stagingPool: pg.Pool | undefined;
  let databaseCreated = false;
  try {
    await controlPool.query(`CREATE DATABASE ${quoteIdentifier(stageDatabase)}`);
    databaseCreated = true;
    await runCommand('pg_restore', [
      '--exit-on-error', '--no-owner', '--no-acl',
      '--dbname', stageUrl,
      path.join(backupDirectory, 'databases', 'registry.dump'),
    ]);
    stagingPool = new Pool({ connectionString: stageUrl, max: 1 });
    const source = await stagingPool.query<TenantRecord>(
      "SELECT * FROM tenants WHERE status IN ('active', 'suspended') ORDER BY created_at"
    );
    await validateTenantSnapshots(source.rows, backupDirectory);
    return source.rows;
  } finally {
    await stagingPool?.end();
    if (databaseCreated) await controlPool.query(`DROP DATABASE IF EXISTS ${quoteIdentifier(stageDatabase)}`);
    await controlPool.end();
  }
}

async function extractAndValidateUploads(backupDirectory: string, workDirectory: string) {
  const archivePath = path.join(backupDirectory, 'private-uploads.tar.gz');
  if (!(await exists(archivePath))) return null;
  const listing = (await captureCommand('tar', ['-tzf', archivePath])).split(/\r?\n/).filter(Boolean);
  if (listing.length > maxArchiveEntries) throw new Error('Private upload archive contains too many files.');
  const types = (await captureCommand('tar', ['-tvzf', archivePath])).split(/\r?\n/).filter(Boolean);
  validateArchiveTypesAndSize(types, listing.length);
  for (const entry of listing) {
    if (entry === './' || entry === '.') continue;
    const fileName = entry.replace(/^\.\//, '').replace(/\/+$/, '');
    if (!uploadFilePattern.test(fileName) || entry.endsWith('/')) {
      throw new Error('Private upload archive contains an invalid file path.');
    }
  }

  const outputDirectory = path.join(workDirectory, 'uploads');
  await mkdir(outputDirectory, { recursive: true, mode: 0o700 });
  await runCommand('tar', [
    '-xzf', archivePath, '-C', outputDirectory, '--no-same-owner', '--no-same-permissions',
  ]);
  for (const entry of await readdir(outputDirectory)) {
    if (!uploadFilePattern.test(entry) || !(await lstat(path.join(outputDirectory, entry))).isFile()) {
      throw new Error('Private upload archive contains an invalid extracted file.');
    }
  }
  return outputDirectory;
}

async function mergeBackup(backupDirectory: string, tenants: TenantRecord[]) {
  const adminDatabaseUrl = databaseUrl(restoreDatabaseUrl, 'postgres');
  const registryPool = new Pool({ connectionString: databaseUrl(migrationDatabaseUrl, 'school_registry'), max: 1 });
  try {
    for (const tenant of tenants) {
      const dumpPath = path.join(backupDirectory, 'databases', `${tenant.database_name}.dump`);
      await ensureTenantDatabase(tenant.database_name, adminDatabaseUrl);
      await runCommand('pg_restore', [
        '--exit-on-error', '--clean', '--if-exists', '--no-owner', '--no-acl',
        '--dbname', databaseUrl(restoreDatabaseUrl, tenant.database_name),
        dumpPath,
      ], {
        env: {
          ...process.env,
          PGOPTIONS: `-c app.school_id=${tenant.id}`,
        },
      });
      await transferRestoredOwnership(tenant.database_name);
    }

    await upsertTenants(tenants, registryPool);
  } finally {
    await registryPool.end();
  }
}

async function validateCurrentMergeConflicts(tenants: TenantRecord[]) {
  const registryPool = new Pool({
    connectionString: databaseUrl(migrationDatabaseUrl, 'school_registry'),
    max: 1,
  });
  try {
    await validateMergeConflicts(tenants, registryPool);
  } finally {
    await registryPool.end();
  }
}

async function transferRestoredOwnership(databaseName: string) {
  const restoreRole = decodeURIComponent(new URL(restoreDatabaseUrl).username);
  const provisionerRole = decodeURIComponent(new URL(migrationDatabaseUrl).username);
  const targetPool = new Pool({ connectionString: databaseUrl(restoreDatabaseUrl, databaseName), max: 1 });
  try {
    // REASSIGN OWNED also transfers databases owned by the restore role.
    await targetPool.query(
      `REASSIGN OWNED BY ${quoteIdentifier(restoreRole)} TO ${quoteIdentifier(provisionerRole)}`
    );
  } finally {
    await targetPool.end();
  }
}

async function validateTenantSnapshots(tenants: TenantRecord[], backupDirectory: string) {
  const databaseDirectory = path.join(backupDirectory, 'databases');
  const expectedDumps = new Set<string>(['registry.dump']);
  const tenantIds = new Set<string>();
  for (const tenant of tenants) {
    const databaseName = tenant.database_name;
    const compactId = tenant.id.replace(/-/g, '');
    const match = tenantDatabasePattern.exec(databaseName);
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(tenant.id)
      || !match
      || match[1] !== compactId
      || tenantIds.has(tenant.id)
    ) {
      throw new Error('The backup registry contains an invalid school database mapping.');
    }
    tenantIds.add(tenant.id);
    const dumpName = `${databaseName}.dump`;
    expectedDumps.add(dumpName);
    if (!(await exists(path.join(databaseDirectory, dumpName)))) {
      throw new Error(`The backup is missing a database file for ${tenant.id}.`);
    }
  }
  const availableDumps = await readdir(databaseDirectory);
  if (availableDumps.some((name) => !expectedDumps.has(name))) {
    throw new Error('The backup contains a school database that is not listed in its registry.');
  }
}

async function validateMergeConflicts(tenants: TenantRecord[], registryPool: pg.Pool) {
  const ids = tenants.map((tenant) => tenant.id);
  const codes = tenants.map((tenant) => tenant.school_code);
  const databaseNames = tenants.map((tenant) => tenant.database_name);
  const current = await registryPool.query<{ id: string; school_code: string; database_name: string }>(
    `SELECT id::text, school_code, database_name
       FROM tenants
      WHERE id = ANY($1::uuid[])
         OR school_code = ANY($2::text[])
         OR database_name = ANY($3::text[])`,
    [ids, codes, databaseNames]
  );
  const sourceById = new Map(tenants.map((tenant) => [tenant.id, tenant]));
  for (const existing of current.rows) {
    const source = sourceById.get(existing.id);
    if (
      !source
      || source.school_code !== existing.school_code
      || source.database_name !== existing.database_name
    ) {
      throw new Error('Merge stopped because a school code or database name belongs to a different live school.');
    }
  }
}

async function upsertTenants(tenants: TenantRecord[], registryPool: pg.Pool) {
  for (const tenant of tenants) {
    const columns = Object.keys(tenant);
    if (!columns.includes('id')) throw new Error('Backup registry tenant records are missing their IDs.');
    const quotedColumns = columns.map(quoteIdentifier).join(', ');
    const placeholders = columns.map((_, index) => `$${index + 1}`).join(', ');
    const updates = columns
      .filter((column) => column !== 'id')
      .map((column) => `${quoteIdentifier(column)} = EXCLUDED.${quoteIdentifier(column)}`)
      .join(', ');
    await registryPool.query(
      `INSERT INTO tenants (${quotedColumns}) VALUES (${placeholders})
       ON CONFLICT (id) DO UPDATE SET ${updates}`,
      columns.map((column) => tenant[column])
    );
  }
}

async function ensureTenantDatabase(databaseName: string, adminDatabaseUrl: string) {
  if (!tenantDatabasePattern.test(databaseName)) throw new Error('Backup has an invalid tenant database name.');
  const controlPool = new Pool({ connectionString: adminDatabaseUrl, max: 1 });
  try {
    const existing = await controlPool.query<{ exists: boolean }>(
      'SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = $1) AS exists',
      [databaseName]
    );
    if (!existing.rows[0]?.exists) {
      await controlPool.query(`CREATE DATABASE ${quoteIdentifier(databaseName)}`);
    }
  } finally {
    await controlPool.end();
  }
}

async function applyUploads(uploadDirectory: string | null, mode: RestoreMode) {
  await mkdir(storageDirectory, { recursive: true, mode: 0o700 });
  const incoming = uploadDirectory ? await readdir(uploadDirectory) : [];
  const incomingSet = new Set(incoming);
  if (mode === 'replace') {
    for (const name of await readdir(storageDirectory)) {
      const existingPath = path.join(storageDirectory, name);
      const metadata = await lstat(existingPath);
      if (!metadata.isFile()) throw new Error('The private upload directory contains an unexpected non-file entry.');
      if (!incomingSet.has(name)) await unlink(existingPath);
    }
  }
  if (!uploadDirectory) return;
  for (const name of incoming) {
    const sourcePath = path.join(uploadDirectory, name);
    const targetPath = path.join(storageDirectory, name);
    await copyFile(sourcePath, targetPath);
    await chmod(targetPath, 0o600);
  }
}

async function runMigrations() {
  const secret = process.env.TENANT_RUNTIME_SECRET;
  if (!migrationDatabaseUrl || !secret || secret.length < 32) {
    throw new Error('The restore worker is missing migration database credentials required to run migrations.');
  }
  await runCommand('node', ['backend/dist/database/migrate.js'], {
    cwd: process.env.APP_DIRECTORY ?? '/app',
    env: {
      ...process.env,
      DATABASE_URL: migrationDatabaseUrl,
      TENANT_RUNTIME_SECRET: secret,
      CLIENT_URL: process.env.CLIENT_URL ?? 'http://localhost:5173',
      NODE_ENV: 'production',
    },
  });
}

async function writeStatus(filePath: string, status: RestoreStatus) {
  const temporaryPath = `${filePath}.tmp`;
  await writeFile(temporaryPath, JSON.stringify(status), { mode: 0o600 });
  await rename(temporaryPath, filePath);
}

async function runCommand(
  command: string,
  args: string[],
  options: { cwd?: string; env?: NodeJS.ProcessEnv } = {}
) {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, { ...options, stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    child.stdout.resume();
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 8_192) stderr += chunk.toString('utf8').slice(0, 8_192 - stderr.length);
    });
    child.once('error', reject);
    child.once('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} exited with code ${code ?? 'unknown'}: ${stderr}`));
    });
  });
}

async function captureCommand(command: string, args: string[]) {
  return await new Promise<string>((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const stdout: Buffer[] = [];
    let totalBytes = 0;
    let stderr = '';
    child.stdout.on('data', (chunk: Buffer) => {
      totalBytes += chunk.length;
      if (totalBytes > 32 * 1024 * 1024) {
        child.kill();
        reject(new Error(`${command} output exceeded its validation limit.`));
        return;
      }
      stdout.push(chunk);
    });
    child.stderr.on('data', (chunk: Buffer) => {
      if (stderr.length < 8_192) stderr += chunk.toString('utf8').slice(0, 8_192 - stderr.length);
    });
    child.once('error', reject);
    child.once('close', (code) => {
      if (code === 0) resolve(Buffer.concat(stdout).toString('utf8'));
      else reject(new Error(`${command} exited with code ${code ?? 'unknown'}: ${stderr}`));
    });
  });
}

function validateArchiveTypesAndSize(details: string[], expectedCount: number) {
  if (details.length !== expectedCount) throw new Error('Backup archive metadata is incomplete.');
  let totalSize = 0;
  for (const line of details) {
    if (!['-', 'd'].includes(line[0] ?? '')) {
      throw new Error('Backup archive contains unsupported file types.');
    }
    const size = line.match(/^\S+\s+\S+\s+(\d+)\s/);
    if (!size) throw new Error('Backup archive contains unreadable file metadata.');
    totalSize += Number(size[1]);
    if (!Number.isSafeInteger(totalSize) || totalSize > maxExpandedBytes) {
      throw new Error('Backup archive exceeds the expanded-size limit for this deployment.');
    }
  }
}

function databaseUrl(baseUrl: string, databaseName: string) {
  const url = new URL(baseUrl);
  url.pathname = `/${databaseName}`;
  return url.toString();
}

function quoteIdentifier(identifier: string) {
  return `"${identifier.replace(/"/g, '""')}"`;
}

function cryptoRandomId() {
  return randomUUID().replace(/-/g, '');
}

function isValidJob(value: unknown): value is RestoreJob {
  if (typeof value !== 'object' || value === null) return false;
  const job = value as Partial<RestoreJob>;
  return typeof job.id === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(job.id)
    && (job.mode === 'replace' || job.mode === 'merge');
}

async function exists(filePath: string) {
  try {
    await lstat(filePath);
    return true;
  } catch (error) {
    if (isMissing(error)) return false;
    throw error;
  }
}

function isMissing(error: unknown): error is NodeJS.ErrnoException {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
}

function ignoreMissing(error: unknown) {
  if (!isMissing(error)) throw error;
}

void main();
