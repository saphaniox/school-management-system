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
import { scanUploadForMalware } from './malware-scanner.service.js';
import { normalizeRasterImage } from './image-safety.service.js';

const storageDirectory = path.resolve(env.STORAGE_DIR);
const allowedTypes = new Map([
  ['image/jpeg', 'webp'],
  ['image/png', 'webp'],
  ['image/webp', 'webp'],
  ['image/gif', 'webp'],
  ['image/tiff', 'webp'],
  ['image/avif', 'webp'],
  ['image/heic', 'webp'],
  ['image/heif', 'webp'],
  ['image/heic-sequence', 'webp'],
  ['image/heif-sequence', 'webp'],
  ['application/pdf', 'pdf'],
]);

export async function saveUploadedFile(schoolId: string, actorId: string, file: Express.Multer.File) {
  const detected = await fileTypeFromBuffer(file.buffer);
  const extension = detected ? allowedTypes.get(detected.mime) : undefined;
  if (!detected || !extension) throw new HttpError(415, 'Upload a supported raster image or PDF file.');

  await scanUploadForMalware(file.buffer);
  let content = file.buffer;
  let mimeType = detected.mime;
  if (detected.mime.startsWith('image/')) {
    try {
      content = await normalizeRasterImage(file.buffer);
      mimeType = 'image/webp';
    } catch {
      throw new HttpError(415, 'This image is damaged or uses an unsupported format. Upload a supported raster image.');
    }
  }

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
      Readable.from(content),
      createWriteStream(filePath, { flags: 'wx', mode: 0o600 })
    );
    const saved = await inTransaction(async (client) => {
      const result = await client.query(
        `INSERT INTO stored_files (id, school_id, uploaded_by, storage_key, original_name, mime_type, size_bytes)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, original_name, mime_type, size_bytes, created_at`,
        [id, schoolId, actorId, storageKey, originalName || `upload.${extension}`, mimeType, content.length]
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
         AND (
           uploaded_by = $3 OR $4 = ANY($5::text[])
           OR (mime_type LIKE 'image/%' AND (
             EXISTS (SELECT 1 FROM schools WHERE id = $2 AND logo_url = '/api/files/' || stored_files.id::text)
             OR EXISTS (SELECT 1 FROM users WHERE school_id = $2 AND id = $3 AND photo_url = '/api/files/' || stored_files.id::text)
             OR ($4 = ANY(ARRAY['headteacher', 'teacher']::text[]) AND EXISTS (
               SELECT 1 FROM students st WHERE st.school_id = $2
                 AND st.photo_url = '/api/files/' || stored_files.id::text
                 AND ($4 <> 'teacher' OR EXISTS (
                   SELECT 1 FROM classes c JOIN staff s ON s.id = c.class_teacher_id AND s.school_id = c.school_id
                    WHERE c.id = st.class_id AND c.school_id = $2 AND s.user_id = $3
                 ))
             ))
             OR ($4 = 'headteacher' AND EXISTS (
               SELECT 1 FROM staff WHERE school_id = $2 AND photo_url = '/api/files/' || stored_files.id::text
             ))
             OR ($4 = ANY(ARRAY['parent', 'student']::text[]) AND EXISTS (
               SELECT 1 FROM student_portal_access spa
                 JOIN students st ON st.id = spa.student_id AND st.school_id = spa.school_id
                WHERE spa.school_id = $2 AND spa.user_id = $3
                  AND st.photo_url = '/api/files/' || stored_files.id::text
             ))
           ))
         )`,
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
    const linked = await client.query(
      `SELECT 1 FROM students WHERE school_id = $1 AND photo_url = $2
       UNION ALL SELECT 1 FROM staff WHERE school_id = $1 AND photo_url = $2
       UNION ALL SELECT 1 FROM users WHERE school_id = $1 AND photo_url = $2
       UNION ALL SELECT 1 FROM schools WHERE id = $1 AND logo_url = $2
       UNION ALL SELECT 1 FROM admission_application_documents WHERE school_id = $1 AND file_id = $3 LIMIT 1`,
      [schoolId, `/api/files/${id}`, id]
    );
    if (linked.rowCount) throw new HttpError(409, 'Remove this image from its profile before deleting the file.');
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
