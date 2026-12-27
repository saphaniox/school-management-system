ALTER TABLE tenants
  DROP CONSTRAINT IF EXISTS tenants_status_check;

ALTER TABLE tenants
  ADD CONSTRAINT tenants_status_check
  CHECK (status IN ('provisioning', 'active', 'suspended'));

ALTER TABLE tenants
  ADD COLUMN school_name text,
  ADD COLUMN country text,
  ADD COLUMN contact_email text,
  ADD COLUMN owner_email text,
  ADD COLUMN plan text;

CREATE INDEX tenants_school_name_search_idx ON tenants (lower(school_name) text_pattern_ops);
CREATE INDEX tenants_owner_email_search_idx ON tenants (lower(owner_email) text_pattern_ops);
CREATE INDEX tenants_school_code_search_idx ON tenants (lower(school_code) text_pattern_ops);

CREATE TABLE platform_admins (
  id uuid PRIMARY KEY,
  email text NOT NULL,
  full_name text NOT NULL CHECK (length(trim(full_name)) BETWEEN 1 AND 160),
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('super_admin', 'support_admin')),
  must_change_password boolean NOT NULL DEFAULT true,
  disabled_at timestamptz,
  last_login_at timestamptz,
  created_by uuid REFERENCES platform_admins(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX platform_admins_email_unique ON platform_admins (lower(email));
CREATE INDEX platform_admins_active_role_idx ON platform_admins (role) WHERE disabled_at IS NULL;

CREATE TABLE platform_admin_sessions (
  token_hash char(64) PRIMARY KEY,
  admin_id uuid NOT NULL REFERENCES platform_admins(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX platform_admin_sessions_expiry_idx ON platform_admin_sessions (expires_at);

CREATE TABLE platform_admin_audit_log (
  id uuid PRIMARY KEY,
  admin_id uuid REFERENCES platform_admins(id) ON DELETE SET NULL,
  actor_email text NOT NULL,
  action text NOT NULL,
  target_type text NOT NULL,
  target_id text,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX platform_admin_audit_created_idx ON platform_admin_audit_log (created_at DESC, id DESC);
CREATE INDEX platform_admin_audit_target_idx ON platform_admin_audit_log (target_type, target_id, created_at DESC);
