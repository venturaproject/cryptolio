-- Retain rotated refresh-token hashes so token reuse can revoke its token family.
ALTER TABLE mcp_oauth_tokens
  ADD COLUMN IF NOT EXISTS family_id uuid,
  ADD COLUMN IF NOT EXISTS refresh_used_at timestamptz,
  ADD COLUMN IF NOT EXISTS revoked_at timestamptz;

UPDATE mcp_oauth_tokens
SET family_id = id
WHERE family_id IS NULL;

ALTER TABLE mcp_oauth_tokens
  ALTER COLUMN family_id SET NOT NULL;

CREATE INDEX IF NOT EXISTS mcp_oauth_tokens_family_id_idx
  ON mcp_oauth_tokens(family_id);
