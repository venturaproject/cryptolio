CREATE TABLE IF NOT EXISTS user_audit_events (
  audit_id uuid PRIMARY KEY,
  subject_user_id uuid NOT NULL,
  actor_user_id uuid NULL,
  action varchar(80) NOT NULL,
  resource_type varchar(80) NOT NULL,
  resource_id varchar(120) NULL,
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  previous_hash char(64) NULL,
  event_hash char(64) NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_audit_event_hash_format CHECK (event_hash ~ '^[0-9a-f]{64}$'),
  CONSTRAINT user_audit_previous_hash_format
    CHECK (previous_hash IS NULL OR previous_hash ~ '^[0-9a-f]{64}$')
);

CREATE INDEX IF NOT EXISTS user_audit_subject_created_idx
  ON user_audit_events (subject_user_id, created_at, audit_id);

CREATE OR REPLACE FUNCTION reject_user_audit_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'user_audit_events is append-only';
END;
$$;

DROP TRIGGER IF EXISTS user_audit_events_append_only ON user_audit_events;
CREATE TRIGGER user_audit_events_append_only
  BEFORE UPDATE OR DELETE ON user_audit_events
  FOR EACH ROW EXECUTE FUNCTION reject_user_audit_mutation();
