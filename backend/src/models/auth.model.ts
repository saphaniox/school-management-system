import type { PoolClient } from 'pg';
import { inTransaction, pool } from '../database/pool.js';
import { localeForCountry } from '../utils/regional-data.js';

export interface AuthUser {
  id: string;
  school_id: string;
  email: string;
  password_hash: string;
  full_name: string;
  phone: string | null;
  photo_url: string | null;
  role: string;
  must_change_password: boolean;
  preferred_language: string;
  created_at: string;
}

export async function findUserByEmail(email: string): Promise<AuthUser | undefined> {
  const result = await pool.query<AuthUser>(
    `SELECT users.id, users.school_id, users.email, users.password_hash,
            users.full_name, users.phone, users.photo_url, users.role, users.must_change_password,
            users.preferred_language, users.created_at
       FROM users
       JOIN schools sc ON sc.id = users.school_id
      WHERE lower(users.email) = $1 AND users.disabled_at IS NULL AND sc.status = 'active'`,
    [email]
  );
  return result.rows[0];
}

export async function createSchoolAndOwner(
  client: PoolClient,
  input: {
    schoolId: string;
    email: string;
    passwordHash: string;
    fullName: string;
    schoolName: string;
    country: string;
    currency: string;
    timezone: string;
    preferredLanguage: string;
  }
) {
  const school = await client.query(
    `INSERT INTO schools (id, name, country, currency, timezone, locale, plan)
     VALUES ($1, $2, $3, $4, $5, $6, 'trial')
     RETURNING id, name, short_name, country, currency, grading_scale, grading_bands, motto,
               address, phone, email, logo_url, plan, status, created_at, timezone, locale, week_start_day`
    ,
    [input.schoolId, input.schoolName, input.country, input.currency, input.timezone, localeForCountry(input.country)]
  );
  const createdSchool = school.rows[0];
  const user = await client.query(
    `INSERT INTO users (school_id, email, password_hash, full_name, role, preferred_language)
     VALUES ($1, $2, $3, $4, 'school_owner', $5)
     RETURNING id, school_id, email, full_name, phone, photo_url, role, must_change_password, preferred_language, created_at`,
    [createdSchool.id, input.email, input.passwordHash, input.fullName, input.preferredLanguage]
  );
  return { school: createdSchool, profile: user.rows[0] };
}

export async function createSession(userId: string, tokenHash: string, expiresAt: Date) {
  await pool.query('DELETE FROM sessions WHERE expires_at <= now()');
  await pool.query(
    'INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, $2, $3)',
    [userId, tokenHash, expiresAt]
  );
}

export async function updatePreferredLanguage(userId: string, language: string) {
  const result = await pool.query(
    'UPDATE users SET preferred_language = $1 WHERE id = $2',
    [language, userId]
  );
  if (result.rowCount !== 1) throw new Error('Language preference could not be saved.');
}

export async function updateUserProfilePhoto(userId: string, photoUrl: string | null) {
  const result = await pool.query(
    `UPDATE users u SET photo_url = $1
      WHERE u.id = $2 AND u.disabled_at IS NULL
        AND ($1::text IS NULL OR EXISTS (
          SELECT 1 FROM stored_files f
           WHERE f.school_id = u.school_id AND f.uploaded_by = u.id
             AND f.mime_type LIKE 'image/%' AND '/api/files/' || f.id::text = $1::text
        ))`,
    [photoUrl, userId]
  );
  if (result.rowCount !== 1) throw new Error('Profile picture could not be saved.');
}

export async function findUserAndSchoolBySession(tokenHash: string, schoolCode: string) {
  const result = await pool.query(
    `SELECT u.id, u.school_id, u.email, u.full_name, u.phone, u.photo_url, u.role,
            u.must_change_password, u.preferred_language, u.created_at,
            sc.id AS school_id, sc.name AS school_name, sc.short_name, sc.country,
            sc.currency, sc.grading_scale, sc.grading_bands, sc.timezone, sc.locale, sc.week_start_day,
            sc.motto, sc.address, sc.phone AS school_phone,
            sc.email AS school_email, sc.logo_url, sc.plan, sc.status, sc.created_at AS school_created_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       JOIN schools sc ON sc.id = u.school_id
      WHERE s.token_hash = $1 AND s.expires_at > now()
        AND u.disabled_at IS NULL AND sc.status = 'active'`,
    [tokenHash]
  );
  const row = result.rows[0];
  if (!row) return null;
  return {
    profile: {
      id: row.id,
      school_id: row.school_id,
      email: row.email,
      full_name: row.full_name,
      phone: row.phone,
      photo_url: row.photo_url,
      role: row.role,
      must_change_password: row.must_change_password,
      preferred_language: row.preferred_language,
      created_at: row.created_at,
    },
    school: {
      id: row.school_id,
      school_code: schoolCode,
      name: row.school_name,
      short_name: row.short_name,
      country: row.country,
      currency: row.currency,
      grading_scale: row.grading_scale,
      grading_bands: row.grading_bands,
      timezone: row.timezone,
      locale: row.locale,
      week_start_day: row.week_start_day,
      motto: row.motto,
      address: row.address,
      phone: row.school_phone,
      email: row.school_email,
      logo_url: row.logo_url,
      plan: row.plan,
      status: row.status,
      created_at: row.school_created_at,
    },
  };
}

export async function deleteSession(tokenHash: string) {
  await pool.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash]);
}

export async function createSchoolPasswordReset(userId: string, tokenHash: string, expiresAt: Date) {
  await pool.query('DELETE FROM school_password_resets WHERE user_id = $1', [userId]);
  await pool.query(
    `INSERT INTO school_password_resets (school_id, user_id, token_hash, expires_at)
     SELECT school_id, id, $2, $3 FROM users WHERE id = $1 AND disabled_at IS NULL`,
    [userId, tokenHash, expiresAt]
  );
}

export async function deleteSchoolPasswordReset(userId: string, tokenHash: string) {
  await pool.query('DELETE FROM school_password_resets WHERE user_id = $1 AND token_hash = $2', [userId, tokenHash]);
}

export async function consumeSchoolPasswordReset(tokenHash: string, passwordHash: string) {
  return inTransaction(async (client) => {
    const result = await client.query<{ user_id: string }>(
      `UPDATE school_password_resets
          SET used_at = now()
        WHERE token_hash = $1 AND used_at IS NULL AND expires_at > now()
        RETURNING user_id`,
      [tokenHash]
    );
    const reset = result.rows[0];
    if (!reset) return false;
    const updated = await client.query<{ email: string; full_name: string }>(
      'UPDATE users SET password_hash = $2, must_change_password = false WHERE id = $1 AND disabled_at IS NULL RETURNING email, full_name',
      [reset.user_id, passwordHash]
    );
    if (updated.rowCount !== 1) return false;
    await client.query('DELETE FROM sessions WHERE user_id = $1', [reset.user_id]);
    await client.query('DELETE FROM school_password_resets WHERE user_id = $1', [reset.user_id]);
    return updated.rows[0];
  });
}
