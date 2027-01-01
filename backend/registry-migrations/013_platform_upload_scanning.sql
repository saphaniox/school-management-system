CREATE TABLE platform_upload_scanning_settings (
  id smallint PRIMARY KEY CHECK (id = 1),
  enabled boolean NOT NULL DEFAULT true,
  updated_by uuid REFERENCES platform_admins(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO platform_upload_scanning_settings (id, enabled)
VALUES (1, true)
ON CONFLICT (id) DO NOTHING;
