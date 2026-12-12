ALTER TABLE app_users
  ADD COLUMN IF NOT EXISTS mfa_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS mfa_configured boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS mfa_secret text;
