-- MCP OAuth public clients, short-lived authorization codes, and revocable tokens.
CREATE TABLE IF NOT EXISTS mcp_oauth_clients (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id varchar(80) NOT NULL UNIQUE,
  client_name varchar(120) NOT NULL,
  redirect_uris jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS mcp_oauth_authorizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id varchar(80) NOT NULL REFERENCES mcp_oauth_clients(client_id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  redirect_uri text NOT NULL,
  scopes jsonb NOT NULL,
  state text NOT NULL,
  code_challenge varchar(128) NOT NULL,
  csrf_hash varchar(64) NOT NULL,
  authorization_code_hash varchar(64) UNIQUE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mcp_oauth_authorizations_expires_at_idx
  ON mcp_oauth_authorizations(expires_at);

CREATE TABLE IF NOT EXISTS mcp_oauth_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id varchar(80) NOT NULL REFERENCES mcp_oauth_clients(client_id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
  scopes jsonb NOT NULL,
  access_token_hash varchar(64) NOT NULL UNIQUE,
  refresh_token_hash varchar(64) NOT NULL UNIQUE,
  access_expires_at timestamptz NOT NULL,
  refresh_expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS mcp_oauth_tokens_user_id_idx ON mcp_oauth_tokens(user_id);
