CREATE TABLE IF NOT EXISTS api_clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  client_id VARCHAR(40) NOT NULL UNIQUE,
  secret_hash CHAR(64) NOT NULL,
  scopes JSONB NOT NULL,
  active BOOLEAN NOT NULL DEFAULT TRUE,
  last_used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS api_clients_owner_created_idx
  ON api_clients (owner_id, created_at DESC);

CREATE TABLE IF NOT EXISTS api_client_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id VARCHAR(40) NOT NULL REFERENCES api_clients(client_id) ON DELETE CASCADE,
  access_token_hash CHAR(64) NOT NULL UNIQUE,
  refresh_token_hash CHAR(64) NOT NULL UNIQUE,
  scopes JSONB NOT NULL,
  access_expires_at TIMESTAMPTZ NOT NULL,
  refresh_expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS api_client_tokens_client_idx
  ON api_client_tokens (client_id);
CREATE INDEX IF NOT EXISTS api_client_tokens_expiry_idx
  ON api_client_tokens (refresh_expires_at);
