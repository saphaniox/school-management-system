CREATE TABLE email_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL CHECK (provider IN ('resend', 'brevo', 'smtp')),
  provider_message_id text NOT NULL,
  recipient_hash char(64),
  status text NOT NULL CHECK (status IN ('accepted', 'delivered', 'deferred', 'bounced', 'complained', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, provider_message_id)
);
CREATE INDEX email_deliveries_created_idx ON email_deliveries (created_at DESC);

CREATE TABLE email_delivery_events (
  provider text NOT NULL CHECK (provider IN ('resend', 'brevo')),
  event_key text NOT NULL,
  provider_message_id text NOT NULL,
  event_type text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider, event_key)
);
CREATE INDEX email_delivery_events_message_idx ON email_delivery_events (provider, provider_message_id);
