ALTER TABLE operations
  ADD COLUMN IF NOT EXISTS price_quoted_at timestamptz,
  ADD COLUMN IF NOT EXISTS price_quote_source varchar(32);

ALTER TABLE operations
  ALTER COLUMN unit_price_eur TYPE numeric(24, 12);
