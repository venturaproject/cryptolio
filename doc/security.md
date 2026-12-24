# Security Baseline

Cryptolio stores financial records. Security checks are release requirements,
not optional CI warnings. This document describes the application's baseline;
it is not a penetration-test or compliance certification.

## Application controls

- Operations are owner-scoped. Write requests use validated DTOs and explicit
  field allowlists; identifiers, ownership, and quote provenance are never
  taken from a request body.
- Sessions use signed, `HttpOnly`, `SameSite=Strict` cookies. HTTPS deployments
  must set `COOKIE_SECURE=true`, which enables the `__Host-` cookie prefix and
  `Secure`. The API reloads account status and current roles on each protected
  request and invalidates sessions when the account record changes.
- Login uses bcrypt, constant-work failures for unknown accounts, an 8-hour
  session (24 hours when “remember me” is selected), and a strict per-IP
  attempt limit. All API routes also have a global request limit. Both limits
  use atomic PostgreSQL storage shared by app workers and survive restarts;
  keys are hashed, and expired buckets are periodically deleted.
- TOTP-based MFA is enabled by default for all accounts. Accounts must complete
  enrollment before accessing the application. Users can later disable MFA
  from Settings → Account only after verifying a current TOTP code. TOTP seeds
  are encrypted at rest with AES-256-GCM using a key derived from `AUTH_SECRET`;
  passwords remain one-way bcrypt hashes.
  Apply `infrastructure/db/migrations/20261212-add-user-mfa.sql` before
  deploying this version to an existing database. Rotating `AUTH_SECRET`
  requires users to enroll their authenticator again.
- Mutating requests are checked against `Origin` and Fetch Metadata. API
  responses carrying portfolio data use `Cache-Control: no-store`.
- External API integrations are associated with one Cryptolio owner. Their
  high-entropy client secret is shown only on creation and persisted as a
  SHA-256 hash. Bearer and refresh tokens are also stored only as hashes;
  access tokens expire after 15 minutes and refresh tokens rotate on use.
  Revoking an integration deletes its tokens. Each token carries only the
  integration's allowlisted scopes, and every request checks that the owner
  account remains active. Authenticated external routes reuse the existing
  owner-scoped CQRS handlers rather than accepting an owner ID from the caller.
- MCP clients are separate OAuth public clients; they do not reuse API integration
  secrets or browser session cookies. Authorization Code requires PKCE `S256`,
  validates registered callback URIs, and obtains consent through the existing
  Cryptolio account session with a per-request, user-bound CSRF nonce. OAuth
  state, short-lived one-use authorization
  codes, hashed opaque access/refresh tokens, refresh rotation, resource
  indicators, and RFC 7009 token revocation are enforced. Tokens are associated
  with one user, limited to `operations:read` and/or `assets:read`, and rejected
  when that account is inactive. MCP exposes only read tools for operations,
  assets, and quotes. Public dynamic client registration is rate-limited; client
  names are escaped before display in the consent page.
- The portfolio assistant is session-authenticated and rate-limited. Its
  application tools derive the owner from the session and are read-only; the
  model cannot provide an owner ID or access the database directly. Tool
  arguments are validated and bounded, and assistant context omits operation
  notes and internal identifiers. A user must acknowledge that requested
  financial context is sent to the configured model provider. Cryptolio does
  not persist chat history; provider-side retention is governed by that
  provider's terms and configuration.
- DTO validation rejects unknown fields. Request body sizes, field lengths,
  numeric ranges, dates, and collection sizes are bounded.
- Helmet protects API responses; the static frontend sets a restrictive
  Content Security Policy and browser security headers.
- The local Compose stack uses non-root processes where supported, read-only
  filesystems, dropped Linux capabilities, and `no-new-privileges`. These are
  development/build protections; the remote production target is a native
  (non-containerized) server and must use the host controls below.
- Secrets and production configuration are required at startup. Production
  rejects placeholder credentials and requires a generated session secret,
  a strong bootstrap password, a non-default database password, and secure
  cookies.
- Production database schema synchronization is disabled. Development demo
  records are not seeded in production.
- Market quote history stores hourly public-price snapshots for up to 30 days;
  it does not store portfolio transaction data in the history table.

## Self-managed native production server requirements

1. Run the Node.js API as a dedicated unprivileged service account under
   `systemd` (or an equivalent supervisor); enable `NoNewPrivileges`,
   `ProtectSystem=strict`, `ProtectHome`, and `PrivateTmp`. Keep release files
   non-writable by the service account.
2. Keep the API bound to `127.0.0.1:3001` and expose only Nginx on ports 80/443.
   The production API defaults to loopback; do not override `HOST` to a public
   interface. Restrict SSH and outbound traffic with the host firewall.
3. Terminate TLS at Nginx or a trusted edge, redirect HTTP to HTTPS, and set
   HSTS there. The bundled Compose port is loopback-only and is not a public
   TLS endpoint.
4. Set `COOKIE_SECURE=true`, generate `AUTH_SECRET` with at least 32 random
   bytes, and use unique strong application and PostgreSQL credentials.
5. Store secrets in a root-readable environment file or a secret manager; do
   not commit `.env` files, put secrets in release artifacts, or pass them as
   build arguments.
6. Bind PostgreSQL to loopback/private interfaces. If it is on another host,
   configure verified TLS with `DATABASE_SSL=true`; the application refuses an
   unencrypted remote PostgreSQL connection.
7. Keep one backend replica while scheduled application jobs remain
   process-local. Rate-limit counters use shared PostgreSQL storage and are
   safe across multiple workers.
8. Back up PostgreSQL encrypted, restrict restore access, and test recovery.
9. Review access logs and security alerts without logging passwords, cookies,
   authorization headers, or financial payloads.

These controls assume root access to a self-managed Linux host. Cryptolio's
Serv00 target is a shared host and uses the provider-managed Nginx and Passenger
supervisor instead; its applicable setup, limitations, and deployment gates are
documented in [`deployment.md`](deployment.md). Do not interpret the shared-host
configuration as equivalent to systemd hardening or a private host firewall.
Serv00's PostgreSQL endpoint does not support TLS; a narrowly scoped, explicit
opt-in is documented for that host only. Database traffic on the provider
network remains unencrypted until a TLS-capable database endpoint is available.

### Example `systemd` service

Install release files under a root-owned, read-only release directory and use a
root-owned `/etc/cryptolio/app.env` with mode `0600`. The service account needs
read access to the release, but no access to the secret file or permission to
modify application files:

```ini
[Service]
User=cryptolio
Group=cryptolio
WorkingDirectory=/opt/cryptolio/current/backend
Environment=NODE_ENV=production
Environment=HOST=127.0.0.1
Environment=PORT=3001
EnvironmentFile=/etc/cryptolio/app.env
ExecStart=/usr/bin/node dist/main.js
Restart=on-failure
RestartSec=5
NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectControlGroups=yes
RestrictSUIDSGID=yes
LockPersonality=yes
CapabilityBoundingSet=
RestrictAddressFamilies=AF_UNIX AF_INET AF_INET6
```

### TLS reverse proxy

The public Nginx/edge must serve TLS 1.2 or newer, redirect HTTP to HTTPS,
enforce HSTS, and cap request bodies at 32 KB. Proxy `/api/` only to
`http://127.0.0.1:3001`. It must set (not append untrusted client values for)
`Host`, `X-Real-IP`, `X-Forwarded-For`, and `X-Forwarded-Proto`. Permit only
ports 80/443 at the public firewall; restrict SSH to trusted administrator
addresses.

## Release gates

- `make security-check` must pass for both lockfiles; no known moderate, high,
  or critical dependency advisories are accepted.
- TOTP MFA is implemented and enabled by default. Recovery codes and alternate
  account recovery are not implemented; establish a secure administrative
  recovery procedure before production rollout, and do not reset MFA without
  verifying account ownership out of band.
- Deploy only reviewed lockfile-based release artifacts. Scan the native host,
  Node.js runtime, Nginx, and application dependencies; keep them patched.
- If containers are used in another environment, scan production images and
  pin released images by digest.
- Run authorization/IDOR, validation, CSRF, session-revocation, rate-limit,
  OAuth PKCE/code replay/token rotation/revocation, and migration tests before
  deployment.
- Do not suppress a scanner finding without a documented owner, rationale,
  affected version/path, compensating control, and expiry date.

The throttling store is process-local. A multi-replica deployment must use a
shared store (for example Redis) before increasing the replica count. Security
headers that require HTTPS, including HSTS, must be set by the TLS-terminating
Nginx/edge because the bundled local Compose endpoint serves HTTP on loopback.
