#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TARGET="${SERV00_SSH_TARGET:-prostiner-serv00}"
DOMAIN="${SERV00_DOMAIN:-crypto.prostiner.serv00.net}"
REMOTE_USER="${SERV00_REMOTE_USER:-prostiner}"
DOMAIN_HOME="/usr/home/${REMOTE_USER}/domains/${DOMAIN}"
REMOTE_ROOT="${SERV00_DEPLOY_DIR:-${DOMAIN_HOME}/public_nodejs}"
NODE_BIN="${SERV00_NODE_BIN:-/usr/local/bin/node26}"
SSH_ARGS=(-o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=yes)

if [[ ! "$DOMAIN" =~ ^[a-zA-Z0-9.-]+$ || ! "$REMOTE_USER" =~ ^[a-zA-Z0-9_-]+$ ]]; then
  echo "Invalid Serv00 domain or user." >&2
  exit 2
fi

if [[ -n "${SERV00_SSH_KEY_FILE:-}" ]]; then
  SSH_ARGS+=(-i "$SERV00_SSH_KEY_FILE" -o IdentitiesOnly=yes)
fi

RSYNC_SSH="ssh ${SSH_ARGS[*]}"
REMOTE_ARGS=("$DOMAIN_HOME" "$REMOTE_ROOT" "$NODE_BIN" "$DOMAIN")

cd "$ROOT"
if command -v pnpm >/dev/null 2>&1; then
  PNPM_CMD=(pnpm)
else
  PNPM_CMD=(npx --yes pnpm@12.30.1)
fi
npm ci --prefix backend
"${PNPM_CMD[@]}" --dir frontend install --frozen-lockfile
make lint
make format-check
make architecture-check
make security-check
make test
make build
make build-backend

ssh "${SSH_ARGS[@]}" "$TARGET" \
  "bash -s -- '${REMOTE_ARGS[0]}' '${REMOTE_ARGS[1]}' '${REMOTE_ARGS[2]}' '${REMOTE_ARGS[3]}'" <<'REMOTE'
set -euo pipefail
DOMAIN_HOME="$1"
REMOTE_ROOT="$2"
NODE_BIN="$3"
DOMAIN="$4"
ENV_FILE="$REMOTE_ROOT/backend/.env"

test -d "$REMOTE_ROOT"
test -s "$ENV_FILE" || {
  echo "Missing backend/.env on Serv00; configure production settings first." >&2
  exit 1
}

set -a
. "$ENV_FILE"
set +a

AUTH_SECRET_VALUE="${AUTH_SECRET:-}"
BACKUP_KEY_VALUE="${BACKUP_ENCRYPTION_KEY:-}"
test "${NODE_ENV:-}" = production
test -n "${DATABASE_URL:-}"
test "${DATABASE_SSL:-}" = false
test "${SERV00_PGSQL_TLS_UNSUPPORTED_ACK:-}" = true
test -n "${AUTH_EMAIL:-}"
test -n "${AUTH_PASSWORD:-}"
test "${MCP_PUBLIC_URL:-}" = "https://$DOMAIN"
test "${COOKIE_SECURE:-}" = true
test -n "$AUTH_SECRET_VALUE"
test "${#AUTH_SECRET_VALUE}" -ge 43
test "${#BACKUP_KEY_VALUE}" -ge 32
  test "$("$NODE_BIN" --version)" = v26.15.1
HTTP_REDIRECT="$(
  curl --silent --show-error --output /dev/null --max-time 8 \
    --write-out '%{redirect_url}' "http://$DOMAIN/"
)"
test "$HTTP_REDIRECT" = "https://$DOMAIN/"
test "$(node -p 'new URL(process.env.DATABASE_URL).hostname')" = pgsql16.serv00.com
export PGSSLMODE=disable
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -Atqc \
  "SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='app_users'" |
  grep -q 1
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -Atqc \
  "SELECT 1 FROM information_schema.tables WHERE table_schema='public' AND table_name='operations'" |
  grep -q 1
REMOTE

ssh "${SSH_ARGS[@]}" "$TARGET" \
  "mkdir -p '${REMOTE_ROOT}/backend/dist' '${REMOTE_ROOT}/backend/migrations' '${REMOTE_ROOT}/frontend/dist' '${REMOTE_ROOT}/infrastructure/db/migrations' '${DOMAIN_HOME}/cryptolio-index-backups' '${DOMAIN_HOME}/backups/cryptolio'"

rsync -az -e "$RSYNC_SSH" frontend/dist/ "$TARGET:$REMOTE_ROOT/frontend/dist/"
rsync -az -e "$RSYNC_SSH" backend/dist/ "$TARGET:$REMOTE_ROOT/backend/dist/"
rsync -az -e "$RSYNC_SSH" \
  backend/package.json backend/package-lock.json \
  "$TARGET:$REMOTE_ROOT/backend/"
rsync -az -e "$RSYNC_SSH" backend/migrations/ "$TARGET:$REMOTE_ROOT/backend/migrations/"
rsync -az -e "$RSYNC_SSH" infrastructure/db/migrations/ \
  "$TARGET:$REMOTE_ROOT/infrastructure/db/migrations/"
rsync -az -e "$RSYNC_SSH" scripts/serv00-app.js "$TARGET:$REMOTE_ROOT/app.js"

ssh "${SSH_ARGS[@]}" "$TARGET" \
  "bash -s -- '${REMOTE_ROOT}' '${DOMAIN_HOME}' '${DOMAIN}'" <<'REMOTE'
set -euo pipefail
REMOTE_ROOT="$1"
DOMAIN_HOME="$2"
DOMAIN="$3"
ENV_FILE="$REMOTE_ROOT/backend/.env"

set -a
. "$ENV_FILE"
set +a

umask 077
test "${DATABASE_SSL:-}" = false
test "${SERV00_PGSQL_TLS_UNSUPPORTED_ACK:-}" = true
export PGSSLMODE=disable
BACKUP_DIR="$DOMAIN_HOME/backups/cryptolio"
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
BACKUP_FILE="$BACKUP_DIR/predeploy-$(date -u +%Y%m%dT%H%M%SZ).dump.enc"
pg_dump --format=custom "$DATABASE_URL" |
  openssl enc -aes-256-cbc -pbkdf2 -salt -md sha256 \
    -pass env:BACKUP_ENCRYPTION_KEY > "$BACKUP_FILE"
chmod 600 "$BACKUP_FILE"
echo "Database backup created before migrations."

for migration in \
  "$REMOTE_ROOT"/infrastructure/db/migrations/*.sql \
  "$REMOTE_ROOT"/backend/migrations/*.sql; do
  [ -f "$migration" ] || continue
  psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f "$migration" >/dev/null
done

cd "$REMOTE_ROOT/backend"
npm ci --omit=dev

if [ -f "$REMOTE_ROOT/public/index.html" ]; then
  mv "$REMOTE_ROOT/public/index.html" \
    "$DOMAIN_HOME/cryptolio-index-backups/serv00-index-$(date -u +%Y%m%dT%H%M%SZ).html"
fi
chmod 600 "$ENV_FILE"
devil www restart "$DOMAIN"

for attempt in $(seq 1 20); do
  if curl --fail --silent --show-error --max-time 8 "https://$DOMAIN/api/health" >/dev/null &&
    curl --fail --silent --show-error --max-time 8 \
      "https://$DOMAIN/.well-known/oauth-authorization-server" |
      grep -Fq "\"authorization_endpoint\":\"https://$DOMAIN/api/oauth/authorize\"" &&
    curl --fail --silent --show-error --max-time 8 \
      "https://$DOMAIN/.well-known/oauth-protected-resource/api/mcp" |
      grep -Fq "\"resource\":\"https://$DOMAIN/api/mcp\"" &&
    curl --fail --silent --show-error --max-time 8 "https://$DOMAIN/settings" |
      grep -qi '<title>Cryptolio</title>'; then
    echo "Deployment smoke checks passed."
    exit 0
  fi
  if [ "$attempt" -eq 20 ]; then
    echo "Cryptolio health or frontend smoke check failed." >&2
    exit 1
  fi
  sleep 3
done
REMOTE

echo "Deployment complete: https://$DOMAIN"
