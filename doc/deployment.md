# Cryptolio deployment on Serv00

Cryptolio uses a single-origin deployment on Serv00. The browser UI is a Vite
static build served by the NestJS/Express Passenger process, and the API remains
under `/api` on the same origin. This keeps the existing relative API URLs and
same-site session cookies; no API subdomain or CORS allowlist is needed.

| Component | Configuration |
| --- | --- |
| Domain | `crypto.prostiner.serv00.net` |
| Runtime | Node.js 26.15.1 under Passenger |
| Passenger project | `/usr/home/prostiner/domains/crypto.prostiner.serv00.net/public_nodejs` |
| Database | `p8232_cryptolio` on `pgsql16.serv00.com` |
| Remote environment | `backend/.env`, mode `0600`; never copied from CI |
| SSH target | `prostiner@s16.serv00.com` |

## CI

GitHub Actions runs on pull requests and pushes to `main`. It installs the
backend with `npm ci` and the frontend with the versioned pnpm lockfile, then
runs lint, formatting, architecture checks, npm/pnpm dependency audits, backend
tests (including PostgreSQL-backed integration tests), frontend model tests, and
both production builds. The PostgreSQL service image and package manager
versions are pinned.
Dependabot checks npm dependencies and GitHub Actions weekly.

## Production environment

Create `backend/.env` on the Serv00 host and restrict it to mode `0600`. The
deploy script checks these values without printing them:

```dotenv
NODE_ENV=production
DATABASE_URL=postgresql://...
DATABASE_SSL=false
SERV00_PGSQL_TLS_UNSUPPORTED_ACK=true
AUTH_EMAIL=...
AUTH_PASSWORD=...
AUTH_SECRET=...
MCP_PUBLIC_URL=https://crypto.prostiner.serv00.net
COOKIE_SECURE=true
BACKUP_ENCRYPTION_KEY=<at least 32 random characters>
# Optional: enable the portfolio assistant using an OpenAI-compatible API.
AI_CHAT_BASE_URL=
AI_CHAT_API_KEY=
AI_CHAT_MODEL=
```

`AUTH_PASSWORD` is the application's bootstrap secret; it is not used to reset
an existing account password. Generate `AUTH_SECRET` and
`BACKUP_ENCRYPTION_KEY` independently. Do not copy this file into the repository,
GitHub Actions, or a release artifact.
`MCP_PUBLIC_URL` must be the public HTTPS origin (without a path); it is used for
OAuth discovery and callback metadata.
The assistant settings are optional, but if set they must be set together. Keep
the API key only in the backend environment file (mode `0600`); never put it in
frontend variables or a deploy artifact. Configure the provider/model only after
reviewing its financial-data processing and retention terms.

The certificate is issued, but Serv00 currently has Force SSL disabled. Before
the first release, enable it in the panel or run this command over SSH, then
confirm HTTP redirects to HTTPS; deployment preflight rejects plain-HTTP access:

```sh
devil www options crypto.prostiner.serv00.net sslonly on
```

Passenger loads the backend environment before Nest starts. The entrypoint
removes the backup-encryption key from the application process after loading the
environment. Serv00's `pgsql16.serv00.com` PostgreSQL endpoint does not support
TLS. This deployment therefore requires the explicit
`SERV00_PGSQL_TLS_UNSUPPORTED_ACK=true` opt-in and disables SSL only for that
exact host. PostgreSQL traffic between the Passenger app and the provider's
database network is unencrypted; this is a temporary provider limitation, not
the preferred production security posture. The SSH channel protects the local
dump transfer and remote commands, but does not encrypt that internal
app-to-database connection.

## Deployment

`Deploy production` is a manual `workflow_dispatch`, only deploys `main`, and
repeats all CI checks before using the same script as a local deployment:

```bash
make deploy
```

The script:

1. Builds both apps locally using locked dependencies.
2. Checks the remote domain directory, production environment, Node version,
   `MCP_PUBLIC_URL`, database connectivity to the explicitly opted-in Serv00
   PostgreSQL host, and existing base tables.
3. Syncs only build output, backend runtime files, and SQL migrations. It never
   copies `.env*`, `node_modules`, or local database files.
4. Creates a mode-`0600`, AES-encrypted PostgreSQL custom-format backup before
   applying forward-only, idempotent migrations.
5. Installs production dependencies, restarts Passenger, and checks `/api/health`,
   both MCP OAuth metadata documents, and a client-side route over HTTPS.

The global API limit and stricter per-route limits (including five login
requests per minute per client IP) are stored as atomic counters in
`rate_limit_buckets`. This PostgreSQL-backed store is shared across Passenger
workers and survives restarts; a scheduled cleanup removes expired keys.
Production deployment applies its schema migration before restarting the app.

Tracked-asset trends use hourly quote snapshots in `asset_quote_history`, with
30-day retention. The dashboard refreshes its cached quote and trend view over
HTTP once a minute; prices themselves are refreshed by the backend scheduler
hourly or on a user's manual refresh. WebSockets are intentionally not used
until the market-data source provides a genuinely live feed.

External integrations are managed in Administration → Users API. Supported
scopes are `assets:read`, `portfolio:read`, `operations:read`, and
`operations:write`.
Integrations authenticate at `/api/ext/auth/token`, rotate refresh tokens at
`/api/ext/auth/refresh`, and use Bearer tokens for `/api/ext/assets`,
`/api/ext/assets/prices`, `/api/ext/portfolio/summary`, and
`/api/ext/operations`. The deployment migration creates the integration and
token tables; client secrets are shown once and must be stored by the integrator.

The MCP endpoint is `/api/mcp`; OAuth discovery is published at
`/.well-known/oauth-authorization-server` and
`/.well-known/oauth-protected-resource/api/mcp`. OAuth public clients use the
Cryptolio account login and approve `operations:read` and/or `assets:read`.
Migration `202612140001-mcp-oauth.sql` creates the client registration,
authorization-code, and token tables. The server requires
`MCP_PUBLIC_URL=https://crypto.prostiner.serv00.net`; deployment stops at
preflight if this exact HTTPS origin is missing from the remote environment.

The MCP release is deployed. The deploy smoke checks verify the health route,
both OAuth metadata documents, and a client-side route; release verification
also confirms that `/api/mcp` returns a Bearer challenge when called without a
token. There is no automatic rollback; retain encrypted backups and verify a
recovery procedure before relying on them. The original Serv00 placeholder
`public/index.html` is moved outside the web root on the first deploy so that
Passenger can provide SPA route fallback.

## GitHub setup and first release

The workflows assume the public GitHub repository exists with `main` as its
default branch. Add these repository or production-environment secrets:

- `SERV00_SSH_PRIVATE_KEY`
- `SERV00_KNOWN_HOSTS` — verified Serv00 host-key entry, obtained through a
  trusted channel

Protect the `production` environment with required reviewers if desired. Keep
the production `.env` and all database credentials on the server. The first
deployment must wait until the production environment file and admin
credentials have been provisioned and reviewed.

## Schema

Migrations are applied in order from `infrastructure/db/migrations/` and
`backend/migrations/`. Add migrations idempotently and forward-only; never edit
one already applied to production. The deploy script takes the database backup
before applying them. The database is never dropped or recreated.
