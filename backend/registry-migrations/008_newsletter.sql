CREATE TABLE newsletter_subscribers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(email)),
  full_name text NOT NULL DEFAULT '',
  consented_at timestamptz NOT NULL DEFAULT now(),
  confirmed_at timestamptz,
  confirmation_token_hash text UNIQUE,
  confirmation_expires_at timestamptz,
  unsubscribed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX newsletter_subscribers_active_idx
  ON newsletter_subscribers (created_at DESC)
  WHERE confirmed_at IS NOT NULL AND unsubscribed_at IS NULL;

CREATE TABLE newsletter_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by uuid REFERENCES platform_admins(id) ON DELETE SET NULL,
  subject text NOT NULL CHECK (length(subject) BETWEEN 3 AND 120),
  body text NOT NULL CHECK (length(body) BETWEEN 10 AND 5000),
  attempted_count integer NOT NULL DEFAULT 0,
  sent_count integer NOT NULL DEFAULT 0,
  failed_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX newsletter_campaigns_created_idx ON newsletter_campaigns (created_at DESC);
