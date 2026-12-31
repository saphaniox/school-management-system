import { inTransaction, pool } from '../database/pool.js';
import type { PoolClient } from 'pg';
import { writeAudit } from './audit.model.js';
import { HttpError } from '../utils/http-error.js';
import type { Role } from '../utils/roles.js';

type StaffAccountRole = Extract<Role, 'school_admin' | 'headteacher' | 'bursar' | 'teacher'>;

interface StaffRecord {
  id: string;
  school_id: string;
  full_name: string;
  email: string | null;
  phone: string | null;
  user_id: string | null;
}

async function lockStaff(client: PoolClient, schoolId: string, staffId: string) {
  const result = await client.query<StaffRecord>(
    `SELECT id, school_id, full_name, email, phone, user_id
       FROM staff
      WHERE id = $1 AND school_id = $2
      FOR UPDATE`,
    [staffId, schoolId]
  );
  const staff = result.rows[0];
  if (!staff) throw new HttpError(404, 'Staff member not found.');
  if (!staff.email) throw new HttpError(400, 'Add an email address to this staff member first.');
  if (staff.user_id) throw new HttpError(409, 'This staff member already has a login account.');
  return { ...staff, email: staff.email.trim().toLowerCase() };
}

export async function listStaffAccess(schoolId: string) {
  const result = await pool.query(
    `SELECT s.id AS staff_id,
            u.role,
            u.must_change_password,
            (i.id IS NOT NULL) AS invitation_pending,
            i.expires_at AS invitation_expires_at
       FROM staff s
       LEFT JOIN users u ON u.id = s.user_id AND u.school_id = s.school_id
       LEFT JOIN LATERAL (
         SELECT id, expires_at
           FROM staff_invitations
          WHERE school_id = s.school_id
            AND staff_id = s.id
            AND accepted_at IS NULL
            AND expires_at > now()
          ORDER BY created_at DESC
          LIMIT 1
       ) i ON true
      WHERE s.school_id = $1`,
    [schoolId]
  );
  return result.rows;
}

export async function createStaffAccount(input: {
  schoolId: string;
  actorId: string;
  staffId: string;
  role: StaffAccountRole;
  passwordHash: string;
}) {
  return inTransaction(async (client) => {
    const staff = await lockStaff(client, input.schoolId, input.staffId);
    await client.query(
      'DELETE FROM staff_invitations WHERE lower(email) = $1 AND accepted_at IS NULL AND expires_at <= now()',
      [staff.email]
    );
    await client.query(
      'DELETE FROM staff_invitations WHERE school_id = $1 AND staff_id = $2 AND accepted_at IS NULL',
      [input.schoolId, input.staffId]
    );
    const existingAccount = await client.query(
      'SELECT 1 FROM users WHERE lower(email) = $1',
      [staff.email]
    );
    if (existingAccount.rowCount) {
      throw new HttpError(409, 'An account already uses this email address.');
    }
    const result = await client.query(
      `INSERT INTO users (school_id, email, password_hash, full_name, phone, role, must_change_password)
       VALUES ($1, $2, $3, $4, $5, $6, true)
       RETURNING id, role, must_change_password`,
      [input.schoolId, staff.email, input.passwordHash, staff.full_name, staff.phone, input.role]
    );
    const account = result.rows[0] as { id: string; role: StaffAccountRole; must_change_password: boolean };
    await client.query(
      'UPDATE staff SET user_id = $1 WHERE id = $2 AND school_id = $3',
      [account.id, input.staffId, input.schoolId]
    );
    await writeAudit(client, {
      schoolId: input.schoolId,
      actorId: input.actorId,
      action: 'create',
      entity: 'staff_account',
      entityId: account.id,
    });
    return { role: account.role, must_change_password: account.must_change_password };
  });
}

export async function createStaffInvitation(input: {
  schoolId: string;
  actorId: string;
  staffId: string;
  role: StaffAccountRole;
  tokenHash: string;
}) {
  return inTransaction(async (client) => {
    const staff = await lockStaff(client, input.schoolId, input.staffId);
    await client.query(
      'DELETE FROM staff_invitations WHERE lower(email) = $1 AND accepted_at IS NULL AND expires_at <= now()',
      [staff.email]
    );
    await client.query(
      'DELETE FROM staff_invitations WHERE school_id = $1 AND staff_id = $2 AND accepted_at IS NULL',
      [input.schoolId, input.staffId]
    );
    const existingAccount = await client.query(
      'SELECT 1 FROM users WHERE lower(email) = $1',
      [staff.email]
    );
    if (existingAccount.rowCount) {
      throw new HttpError(409, 'An account already uses this email address.');
    }
    const result = await client.query(
      `INSERT INTO staff_invitations (school_id, staff_id, email, role, token_hash, expires_at, created_by)
       VALUES ($1, $2, $3, $4, $5, now() + interval '48 hours', $6)
       RETURNING expires_at`,
      [input.schoolId, input.staffId, staff.email, input.role, input.tokenHash, input.actorId]
    );
    const school = await client.query<{ name: string }>('SELECT name FROM schools WHERE id = $1', [input.schoolId]);
    await writeAudit(client, {
      schoolId: input.schoolId,
      actorId: input.actorId,
      action: 'invite',
      entity: 'staff_account',
      entityId: input.staffId,
    });
    return { email: staff.email, full_name: staff.full_name, school_name: school.rows[0]?.name, expires_at: result.rows[0].expires_at };
  });
}

export async function revokeStaffInvitation(tokenHash: string) {
  await pool.query('DELETE FROM staff_invitations WHERE token_hash = $1 AND accepted_at IS NULL', [tokenHash]);
}

export async function acceptInvitationAndCreateUser(tokenHash: string, passwordHash: string) {
  return inTransaction(async (client) => {
    const result = await client.query(
      `SELECT i.id, i.school_id, i.staff_id, i.email, i.role, i.expires_at,
              s.full_name, s.phone, s.email AS staff_email, s.user_id
         FROM staff_invitations i
         JOIN staff s ON s.id = i.staff_id AND s.school_id = i.school_id
        WHERE i.token_hash = $1
          AND i.accepted_at IS NULL
          AND i.expires_at > now()
        FOR UPDATE OF i, s`,
      [tokenHash]
    );
    const invitation = result.rows[0];
    if (!invitation) throw new HttpError(410, 'This invitation is invalid, expired, or already used.');
    if (invitation.user_id) throw new HttpError(409, 'A login account already exists for this staff member.');
    if (!invitation.staff_email || invitation.staff_email.trim().toLowerCase() !== invitation.email) {
      throw new HttpError(410, 'The staff email changed after this invitation was sent. Request a new invitation.');
    }

    const user = await client.query(
      `INSERT INTO users (school_id, email, password_hash, full_name, phone, role)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id`,
      [invitation.school_id, invitation.email, passwordHash, invitation.full_name, invitation.phone, invitation.role]
    );
    const userId = user.rows[0].id as string;
    await client.query(
      'UPDATE staff SET user_id = $1 WHERE id = $2 AND school_id = $3 AND user_id IS NULL',
      [userId, invitation.staff_id, invitation.school_id]
    );
    await client.query('UPDATE staff_invitations SET accepted_at = now() WHERE id = $1', [invitation.id]);
    await writeAudit(client, {
      schoolId: invitation.school_id,
      actorId: userId,
      action: 'accept_invitation',
      entity: 'staff_account',
      entityId: userId,
    });
    return { userId };
  });
}

export async function findUserPassword(userId: string) {
  const result = await pool.query(
    'SELECT password_hash FROM users WHERE id = $1 AND disabled_at IS NULL',
    [userId]
  );
  return result.rows[0] as { password_hash: string } | undefined;
}

export async function changeUserPassword(userId: string, currentSessionHash: string, passwordHash: string) {
  await inTransaction(async (client) => {
    const result = await client.query(
      `UPDATE users
          SET password_hash = $1, must_change_password = false
        WHERE id = $2 AND disabled_at IS NULL
        RETURNING id, school_id`,
      [passwordHash, userId]
    );
    const user = result.rows[0] as { id: string; school_id: string } | undefined;
    if (!user) throw new HttpError(401, 'Your account is no longer available.');
    await client.query(
      'DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2',
      [userId, currentSessionHash]
    );
    await writeAudit(client, {
      schoolId: user.school_id,
      actorId: userId,
      action: 'change_password',
      entity: 'user',
      entityId: userId,
    });
  });
}
