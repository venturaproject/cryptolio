-- Apply before deploying this release with NODE_ENV=production.
CREATE TABLE IF NOT EXISTS portfolio_alert_preferences (
  owner_id uuid PRIMARY KEY REFERENCES app_users(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT true,
  email_enabled boolean NOT NULL DEFAULT false,
  threshold_percent numeric(8, 3) NOT NULL DEFAULT 5,
  above_threshold boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT portfolio_alert_threshold_range
    CHECK (threshold_percent >= 0.1 AND threshold_percent <= 1000)
);

CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  event_key varchar(120) NOT NULL,
  type varchar(40) NOT NULL,
  title varchar(120) NOT NULL,
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT notifications_owner_event_key_unique UNIQUE (owner_id, event_key)
);

CREATE INDEX IF NOT EXISTS notifications_owner_created_at_idx
  ON notifications(owner_id, created_at DESC);
