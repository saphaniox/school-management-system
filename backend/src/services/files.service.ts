import { createWriteStream } from 'node:fs';
import { mkdir, rm } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { fileTypeFromBuffer } from 'file-type';
import { env } from '../config/env.js';
import { pool, inTransaction } from '../database/pool.js';
import { writeAudit } from '../models/audit.model.js';
import { HttpError } from '../utils/http-error.js';
import { adminRoles, type Role } from '../utils/roles.js';

const storageDirectory = path.resolve(env.STORAGE_DIR);
const allowedTypes = new Map([
  ['image/jpeg', 'jpg'],
  ['image/png', 'png'],
  ['image/webp', 'webp'],
  ['application/pdf', 'pdf'],
]);

export async function saveUploadedFile(schoolId: string, actorId: string, file: Express.Multer.File) {
  const detected = await fileTypeFromBuffer(file.buffer);
  const extension = detected ? allowedTypes.get(detected.mime) : undefined;
  if (!detected || !extension) throw new HttpError(415, 'Only JPEG, PNG, WebP images and PDF files are allowed.');

  const id = randomUUID();
  const storageKey = `${id}.${extension}`;
  const filePath = path.join(storageDirectory, storageKey);
  const originalName = path.basename(file.originalname)
    .split('')
    .filter((character) => character.charCodeAt(0) >= 32 && character.charCodeAt(0) !== 127)
    .join('')
    .slice(0, 255);
  await mkdir(storageDirectory, { recursive: true, mode: 0o700 });
  try {
    await pipeline(
      Readable.from(file.buffer),
      createWriteStream(filePath, { flags: 'wx', mode: 0o600 })
    );
    const saved = await inTransaction(async (client) => {
      const result = await client.query(
        `INSERT INTO stored_files (id, school_id, uploaded_by, storage_key, original_name, mime_type, size_bytes)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, original_name, mime_type, size_bytes, created_at`,
        [id, schoolId, actorId, storageKey, originalName || `upload.${extension}`, detected.mime, file.size]
      );
      await writeAudit(client, {
        schoolId,
        actorId,
        action: 'upload',
        entity: 'file',
        entityId: id,
      });
      return result.rows[0];
    });
    return { ...saved, url: `/api/files/${id}` };
  } catch (error) {
    await rm(filePath, { force: true });
    throw error;
  }
}

export async function getDownloadableFile(id: string, schoolId: string, userId: string, role: Role) {
  const result = await pool.query<{ storage_key: string; original_name: string; mime_type: string }>(
    `SELECT storage_key, original_name, mime_type
       FROM stored_files WHERE id = $1 AND school_id = $2
         AND (uploaded_by = $3 OR $4 = ANY($5::text[]))`,
    [id, schoolId, userId, role, adminRoles]
  );
  const file = result.rows[0];
  if (!file) throw new HttpError(404, 'File not found.');
  return {
    ...file,
    filePath: path.join(storageDirectory, file.storage_key),
    extension: path.extname(file.storage_key),
  };
}

export async function removeStoredFile(id: string, schoolId: string, actorId: string, role: Role) {
  const file = await inTransaction(async (client) => {
    const result = await client.query(
      `SELECT storage_key, uploaded_by FROM stored_files
        WHERE id = $1 AND school_id = $2 FOR UPDATE`,
      [id, schoolId]
    );
    const existing = result.rows[0] as { storage_key: string; uploaded_by: string } | undefined;
    if (!existing || (existing.uploaded_by !== actorId && !adminRoles.includes(role))) return null;
    await client.query('DELETE FROM stored_files WHERE id = $1 AND school_id = $2', [id, schoolId]);
    await writeAudit(client, {
      schoolId,
      actorId,
      action: 'delete',
      entity: 'file',
      entityId: id,
    });
    return existing;
  });
  if (!file) throw new HttpError(404, 'File not found.');
  await rm(path.join(storageDirectory, file.storage_key), { force: true });
}
