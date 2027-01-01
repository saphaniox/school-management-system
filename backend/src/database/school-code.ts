import { randomInt } from 'node:crypto';

export function createSchoolCode() {
  return `${randomInt(1, 10)}${Array.from({ length: 4 }, () => randomInt(0, 10)).join('')}`;
}
