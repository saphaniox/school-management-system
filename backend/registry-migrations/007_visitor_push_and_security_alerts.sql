ALTER TABLE web_push_campaigns
  DROP CONSTRAINT IF EXISTS web_push_campaigns_target_audience_check;
ALTER TABLE web_push_campaigns
  ADD CONSTRAINT web_push_campaigns_target_audience_check
  CHECK (target_audience IN ('all', 'school_owners', 'school_admins', 'teachers', 'parents', 'students', 'visitors'));

CREATE TABLE visitor_push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  endpoint text NOT NULL UNIQUE CHECK (length(endpoint) <= 2048),
  p256dh text NOT NULL,
  auth text NOT NULL,
  followup_stage smallint NOT NULL DEFAULT 0 CHECK (followup_stage BETWEEN 0 AND 3),
  next_followup_at timestamptz DEFAULT (now() + interval '1 day'),
  claimed_until timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX visitor_push_followups_due_idx
  ON visitor_push_subscriptions (next_followup_at)
  WHERE followup_stage < 3;

CREATE TABLE security_alert_cooldowns (
  alert_key text NOT NULL,
  alert_type text NOT NULL,
  last_sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (alert_key, alert_type)
);
