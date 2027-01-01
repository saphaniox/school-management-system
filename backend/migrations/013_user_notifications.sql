CREATE TABLE user_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  user_id uuid NOT NULL,
  category text NOT NULL CHECK (category IN ('announcement', 'attendance', 'finance', 'message', 'system')),
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 1 AND 160),
  body text NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 1000),
  href text NOT NULL DEFAULT '/#/notifications' CHECK (href LIKE '/#/%'),
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (user_id, school_id) REFERENCES users(id, school_id) ON DELETE CASCADE
);
CREATE INDEX user_notifications_inbox_idx ON user_notifications (school_id, user_id, read_at, created_at DESC);
ALTER TABLE user_notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_notifications FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON user_notifications
  USING (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid);
