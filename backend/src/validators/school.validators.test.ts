import assert from 'node:assert/strict';
import test from 'node:test';
import { updateSchoolSchema } from './school.validators.js';

test('school regional settings accept a custom grading scheme', () => {
  const result = updateSchoolSchema.safeParse({
    country: 'Kenya',
    currency: 'kes',
    timezone: 'Africa/Nairobi',
    week_start_day: 1,
    grading_scale: 'letter',
    grading_bands: [
      { label: 'Distinction', min_percent: 80 },
      { label: 'Pass', min_percent: 50 },
      { label: 'Needs support', min_percent: 0 },
    ],
  });
  assert.equal(result.success, true);
  if (result.success) assert.equal(result.data.currency, 'KES');
});

test('school regional settings reject duplicate grade labels or thresholds', () => {
  const result = updateSchoolSchema.safeParse({
    grading_bands: [
      { label: 'Pass', min_percent: 50 },
      { label: 'pass', min_percent: 0 },
    ],
  });
  assert.equal(result.success, false);
});
