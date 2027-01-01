CREATE TABLE web_push_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid REFERENCES platform_admins(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (length(title) BETWEEN 3 AND 80),
  body text NOT NULL CHECK (length(body) BETWEEN 4 AND 180),
  target_audience text NOT NULL CHECK (target_audience IN ('all', 'school_owners', 'school_admins', 'teachers', 'parents', 'students', 'visitors')),
  target_school_code text,
  sent_count integer NOT NULL DEFAULT 0,
  failed_count integer NOT NULL DEFAULT 0,
  expired_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX web_push_campaigns_created_idx ON web_push_campaigns (created_at DESC);
