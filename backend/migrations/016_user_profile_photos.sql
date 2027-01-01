ALTER TABLE users ADD COLUMN photo_url text;

ALTER TABLE users
  ADD CONSTRAINT users_photo_url_internal_file_check
  CHECK (photo_url IS NULL OR photo_url ~ '^/api/files/[0-9a-fA-F-]{36}$');
