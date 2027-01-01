import assert from 'node:assert/strict';
import test from 'node:test';
import { strFromU8, unzipSync } from 'fflate';
import { createSchoolDataCsvBundle } from './school-data-export.service.js';

test('school data bundle exports each table as readable CSV', async () => {
  const buffer = await createSchoolDataCsvBundle({
    exported_at: '2027-01-02T00:00:00.000Z',
    school_id: 'school-1',
    data: {
      students: [{ id: 'student-1', first_name: 'Amina', address: { district: 'Kampala' }, note: '=SUM(A1:A2)' }],
      staff: [],
    },
  });
  const files = unzipSync(buffer);
  const students = strFromU8(files['students.csv']!);
  assert.match(students, /"ID","First Name","Address","Note"/);
  assert.match(students, /"student-1","Amina","\{""district"":""Kampala""\}","'=SUM\(A1:A2\)"/);
  assert.match(strFromU8(files['staff.csv']!), /No records in this table/);
  assert.match(strFromU8(files['export-info.csv']!), /"School ID","school-1"/);
});
