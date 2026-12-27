ALTER TABLE users
  ADD COLUMN must_change_password boolean NOT NULL DEFAULT false;

CREATE UNIQUE INDEX staff_user_account_idx
  ON staff (school_id, user_id)
  WHERE user_id IS NOT NULL;

CREATE TABLE staff_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  staff_id uuid NOT NULL,
  email text NOT NULL,
  role text NOT NULL CHECK (role IN ('school_admin', 'headteacher', 'bursar', 'teacher')),
  token_hash char(64) NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  created_by uuid NOT NULL,
  accepted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (staff_id, school_id) REFERENCES staff(id, school_id) ON DELETE CASCADE,
  FOREIGN KEY (created_by, school_id) REFERENCES users(id, school_id)
);

CREATE UNIQUE INDEX one_pending_staff_invitation
  ON staff_invitations (school_id, staff_id)
  WHERE accepted_at IS NULL;
CREATE UNIQUE INDEX one_pending_invitation_per_email
  ON staff_invitations (lower(email))
  WHERE accepted_at IS NULL;
CREATE INDEX staff_invitation_expiry_idx ON staff_invitations (expires_at);
