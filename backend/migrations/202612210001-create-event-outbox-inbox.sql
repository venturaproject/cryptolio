CREATE TABLE IF NOT EXISTS event_outbox (
  event_id uuid PRIMARY KEY,
  event_name varchar(120) NOT NULL,
  event_version smallint NOT NULL DEFAULT 1 CHECK (event_version > 0),
  aggregate_id varchar(120) NOT NULL,
  owner_id uuid NULL REFERENCES app_users(id) ON DELETE SET NULL,
  occurred_at timestamptz NOT NULL,
  payload jsonb NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  available_at timestamptz NOT NULL DEFAULT now(),
  locked_until timestamptz NULL,
  processed_at timestamptz NULL,
  failed_at timestamptz NULL,
  last_error varchar(500) NULL,
  CHECK (processed_at IS NULL OR failed_at IS NULL)
);

CREATE INDEX IF NOT EXISTS event_outbox_pending_idx
  ON event_outbox (available_at, occurred_at)
  WHERE processed_at IS NULL AND failed_at IS NULL;

CREATE TABLE IF NOT EXISTS event_inbox (
  consumer_name varchar(120) NOT NULL,
  event_id uuid NOT NULL REFERENCES event_outbox(event_id) ON DELETE CASCADE,
  processed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (consumer_name, event_id)
);
