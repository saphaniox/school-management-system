ALTER TABLE staff ADD COLUMN photo_url text;

ALTER TABLE students
  DROP CONSTRAINT IF EXISTS students_photo_url_internal_file_check;
ALTER TABLE students
  ADD CONSTRAINT students_photo_url_internal_file_check
  CHECK (photo_url IS NULL OR photo_url ~ '^/api/files/[0-9a-fA-F-]{36}$');

ALTER TABLE staff
  ADD CONSTRAINT staff_photo_url_internal_file_check
  CHECK (photo_url IS NULL OR photo_url ~ '^/api/files/[0-9a-fA-F-]{36}$');

ALTER TABLE schools
  ADD CONSTRAINT schools_logo_url_internal_file_check
  CHECK (logo_url IS NULL OR logo_url ~ '^/api/files/[0-9a-fA-F-]{36}$');
