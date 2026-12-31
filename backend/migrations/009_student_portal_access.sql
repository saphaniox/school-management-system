CREATE TABLE student_portal_access (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  student_id uuid NOT NULL,
  user_id uuid NOT NULL,
  relationship text CHECK (relationship IS NULL OR length(trim(relationship)) BETWEEN 1 AND 80),
  guardian_authorized boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (school_id, student_id, user_id),
  FOREIGN KEY (student_id, school_id) REFERENCES students(id, school_id) ON DELETE CASCADE,
  FOREIGN KEY (user_id, school_id) REFERENCES users(id, school_id) ON DELETE CASCADE
);
CREATE INDEX student_portal_access_user_idx ON student_portal_access (school_id, user_id);

CREATE TABLE student_portal_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  student_id uuid NOT NULL,
  email text NOT NULL,
  full_name text NOT NULL CHECK (length(trim(full_name)) BETWEEN 1 AND 120),
  role text NOT NULL CHECK (role IN ('parent', 'student')),
  relationship text CHECK (relationship IS NULL OR length(trim(relationship)) BETWEEN 1 AND 80),
  guardian_authorized boolean NOT NULL DEFAULT false,
  token_hash char(64) NOT NULL UNIQUE,
  created_by uuid NOT NULL,
  expires_at timestamptz NOT NULL,
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (student_id, school_id) REFERENCES students(id, school_id) ON DELETE CASCADE,
  FOREIGN KEY (created_by, school_id) REFERENCES users(id, school_id) ON DELETE CASCADE
);
CREATE INDEX student_portal_invitation_pending_idx
  ON student_portal_invitations (school_id, student_id, lower(email))
  WHERE accepted_at IS NULL;

ALTER TABLE student_portal_access ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_portal_access FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON student_portal_access
  USING (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid);

ALTER TABLE student_portal_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE student_portal_invitations FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON student_portal_invitations
  USING (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid);
