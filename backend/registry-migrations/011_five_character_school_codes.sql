ALTER TABLE tenants
  DROP CONSTRAINT IF EXISTS tenants_school_code_check;

ALTER TABLE tenants
  ADD CONSTRAINT tenants_school_code_check
  CHECK (school_code ~ '^([A-HJ-NP-Z2-9]{5}|[A-F0-9]{10}|[A-F0-9]{16})$');
