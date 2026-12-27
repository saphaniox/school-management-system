ALTER TABLE fee_structures
  ALTER COLUMN amount TYPE numeric(14,4) USING amount::numeric(14,4);

ALTER TABLE invoices
  ALTER COLUMN total_amount TYPE numeric(14,4) USING total_amount::numeric(14,4),
  ALTER COLUMN paid_amount TYPE numeric(14,4) USING paid_amount::numeric(14,4);

ALTER TABLE payments
  ALTER COLUMN amount TYPE numeric(14,4) USING amount::numeric(14,4);
