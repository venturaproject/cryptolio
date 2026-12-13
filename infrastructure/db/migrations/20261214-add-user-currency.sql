ALTER TABLE app_users
  ADD COLUMN IF NOT EXISTS currency varchar(3) NOT NULL DEFAULT 'EUR';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'app_users_currency_check'
  ) THEN
    ALTER TABLE app_users
      ADD CONSTRAINT app_users_currency_check
      CHECK (currency IN ('EUR', 'USD'));
  END IF;
END $$;
