CREATE TABLE IF NOT EXISTS rate_limit_buckets (
  bucket_key VARCHAR(64) PRIMARY KEY,
  total_hits INTEGER NOT NULL CHECK (total_hits > 0),
  expires_at TIMESTAMPTZ NOT NULL,
  blocked_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS rate_limit_buckets_expires_at_idx
  ON rate_limit_buckets (expires_at);
