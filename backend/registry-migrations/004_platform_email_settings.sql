CREATE TABLE platform_email_settings (
  id smallint PRIMARY KEY CHECK (id = 1),
  primary_provider text NOT NULL CHECK (primary_provider IN ('disabled', 'smtp', 'resend', 'brevo')),
  fallback_provider text CHECK (fallback_provider IS NULL OR fallback_provider IN ('smtp', 'resend', 'brevo')),
  updated_by uuid REFERENCES platform_admins(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (fallback_provider IS NULL OR fallback_provider <> primary_provider)
);
