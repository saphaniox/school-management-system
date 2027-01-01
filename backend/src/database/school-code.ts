import { randomBytes } from 'node:crypto';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function createSchoolCode() {
  return Array.from(randomBytes(5), (value) => alphabet[value & 31]).join('');
}
