ALTER TABLE tenants
  DROP CONSTRAINT IF EXISTS tenants_database_name_check;

ALTER TABLE tenants
  ADD CONSTRAINT tenants_database_name_check
  CHECK (
    database_name ~ '^school_([a-z0-9_]{1,20}_)?[a-f0-9]{32}$'
    AND right(database_name, 32) = replace(id::text, '-', '')
  );
