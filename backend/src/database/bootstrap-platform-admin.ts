import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import { z } from 'zod';
import { env } from '../config/env.js';
import { registryConnectionUrl } from './tenant-credentials.js';

const { Pool } = pg;

function readHidden(prompt: string) {
  const input = process.stdin;
  if (!input.isTTY) throw new Error('Run the bootstrap command in an interactive terminal so the password can be entered privately.');
  process.stdout.write(prompt);
  return new Promise<string>((resolve, reject) => {
    let value = '';
    input.setRawMode(true);
    input.resume();
    input.setEncoding('utf8');
    const cleanup = () => {
      input.removeListener('data', onData);
      input.setRawMode(false);
      input.pause();
      process.stdout.write('\n');
    };
    const onData = (chunk: string) => {
      for (const character of chunk) {
        if (character === '\u0003') {
          cleanup();
          reject(new Error('Bootstrap cancelled.'));
          return;
        }
        if (character === '\r' || character === '\n') {
          cleanup();
          resolve(value);
          return;
        }
        if (character === '\u007f' || character === '\b') {
          if (value.length > 0) {
            value = value.slice(0, -1);
            process.stdout.write('\b \b');
          }
          continue;
        }
        if (character >= ' ') {
          value += character;
          process.stdout.write('*');
        }
      }
    };
    input.on('data', onData);
  });
}

async function main() {
  if (!process.stdin.isTTY || !process.stdin.setRawMode) {
    throw new Error('Run the bootstrap command in an interactive terminal.');
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const emailInput = await new Promise<string>((resolve) => rl.question('Super-admin email: ', resolve));
  const fullName = await new Promise<string>((resolve) => rl.question('Full name: ', resolve));
  rl.close();

  const email = z.string().trim().email().max(254).safeParse(emailInput);
  if (!email.success) throw new Error('Enter a valid email address.');
  const normalizedName = z.string().trim().min(1).max(160).safeParse(fullName);
  if (!normalizedName.success) throw new Error('Full name must be between 1 and 160 characters.');
  const password = await readHidden('Password (minimum 4 characters): ');
  const confirmation = await readHidden('Confirm password: ');
  if (password.length < 4 || password.length > 128) {
    throw new Error('Password must be between 4 and 128 characters.');
  }
  if (password !== confirmation) throw new Error('Passwords do not match.');

  const connectionString = registryConnectionUrl(env.DATABASE_URL);
  const pool = new Pool({
    connectionString,
    ssl: env.DATABASE_SSL === 'true' ? { rejectUnauthorized: true } : false,
    max: 1,
  });
  const passwordHash = await bcrypt.hash(password, 12);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtext('platform-admin-superadmin-bootstrap'))");
    const existing = await client.query<{ exists: boolean }>(
      "SELECT EXISTS (SELECT 1 FROM platform_admins WHERE role = 'super_admin')"
    );
    if (existing.rows[0]?.exists) {
      throw new Error('A super-admin has already been bootstrapped. Sign in and create additional admins from the dashboard.');
    }
    const created = await client.query<{ id: string }>(
      `INSERT INTO platform_admins
         (id, email, full_name, password_hash, role, must_change_password)
       VALUES ($1, $2, $3, $4, 'super_admin', false)
       RETURNING id`,
      [randomUUID(), email.data.toLowerCase(), normalizedName.data, passwordHash]
    );
    if (!created.rows[0]) throw new Error('Super-admin account was not created.');
    await client.query(
      `INSERT INTO platform_admin_audit_log
         (id, admin_id, actor_email, action, target_type, target_id)
       VALUES ($1, $2, $3, 'admin.bootstrapped', 'platform_admin', ($2::uuid)::text)`,
      [randomUUID(), created.rows[0].id, email.data.toLowerCase()]
    );
    await client.query('COMMIT');
    console.info('Super-admin account created. Sign in at /#/platform/login.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Platform admin bootstrap failed.');
  process.exitCode = 1;
});
