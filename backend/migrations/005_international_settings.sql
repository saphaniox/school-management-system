ALTER TABLE schools
  ADD COLUMN timezone text NOT NULL DEFAULT 'Africa/Kampala',
  ADD COLUMN locale text NOT NULL DEFAULT 'en-UG',
  ADD COLUMN week_start_day smallint NOT NULL DEFAULT 1
    CHECK (week_start_day BETWEEN 0 AND 6);

ALTER TABLE users
  ADD COLUMN preferred_language text NOT NULL DEFAULT 'en'
    CHECK (preferred_language IN ('en', 'sw', 'fr', 'ar', 'es', 'pt', 'zh', 'hi', 'bn', 'ur', 'de', 'nl', 'ja', 'ko', 'ru'));

CREATE TABLE tax_rates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 100),
  rate numeric(7,4) NOT NULL CHECK (rate >= 0 AND rate <= 100),
  is_inclusive boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, school_id)
);
CREATE UNIQUE INDEX tax_rates_name_per_school_idx ON tax_rates (school_id, lower(name));
ALTER TABLE tax_rates ENABLE ROW LEVEL SECURITY;
ALTER TABLE tax_rates FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON tax_rates
  USING (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid)
  WITH CHECK (school_id = NULLIF(current_setting('app.school_id', true), '')::uuid);

ALTER TABLE fee_structures
  ADD COLUMN tax_rate_id uuid REFERENCES tax_rates(id) ON DELETE SET NULL;

ALTER TABLE invoices
  ADD COLUMN subtotal_amount numeric(14,4) NOT NULL DEFAULT 0 CHECK (subtotal_amount >= 0),
  ADD COLUMN tax_amount numeric(14,4) NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  ADD COLUMN tax_rate_id uuid REFERENCES tax_rates(id) ON DELETE SET NULL,
  ADD COLUMN tax_name text,
  ADD COLUMN tax_rate numeric(7,4) NOT NULL DEFAULT 0 CHECK (tax_rate >= 0 AND tax_rate <= 100);

UPDATE invoices SET subtotal_amount = total_amount;

ALTER TABLE payments
  ADD COLUMN transaction_amount numeric(14,4),
  ADD COLUMN transaction_currency char(3),
  ADD COLUMN exchange_rate numeric(20,10) NOT NULL DEFAULT 1 CHECK (exchange_rate > 0);

UPDATE payments p
   SET transaction_amount = p.amount,
       transaction_currency = s.currency
  FROM schools s
 WHERE s.id = p.school_id;

ALTER TABLE payments
  ALTER COLUMN transaction_amount SET NOT NULL,
  ALTER COLUMN transaction_currency SET NOT NULL;
