CREATE TABLE school_password_resets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  token_hash char(64) NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (user_id, school_id) REFERENCES users(id, school_id) ON DELETE CASCADE
);
CREATE INDEX school_password_resets_user_idx ON school_password_resets (school_id, user_id);

ALTER TABLE school_password_resets ENABLE ROW LEVEL SECURITY;
ALTER TABLE school_password_resets FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON school_password_resets
  USING (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid);
