CREATE TABLE tenants (
  id uuid PRIMARY KEY,
  school_code text NOT NULL UNIQUE CHECK (school_code ~ '^([A-F0-9]{10}|[A-F0-9]{16})$'),
  database_name text NOT NULL UNIQUE CHECK (database_name ~ '^school_[a-f0-9]{32}$'),
  status text NOT NULL CHECK (status IN ('provisioning', 'active')),
  created_at timestamptz NOT NULL DEFAULT now()
);
