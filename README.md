# Crypto Ledger

![Cryptolio — Crypto Ledger & Portfolio Tracker](doc/header.png)

A simple application for recording cryptocurrency purchases and sales, checking EUR market quotes, and viewing the estimated portfolio value.

## Architecture

- `frontend/`: React, TypeScript, and Vite.
- `backend/`: NestJS API for operations, assets, and prices.
- `infrastructure/`: Dockerfiles and Nginx configuration.
- `compose.yml`: Nginx, frontend, API, and PostgreSQL.

## Quick start

Requires Docker Compose:

```bash
cp .env.example .env
make up
```

Open http://localhost:8085. PostgreSQL and the API are only accessible inside the Docker network. Data persists in the `postgres-data` volume.

`make up` starts the development environment: React/Vite and NestJS changes are applied automatically without rebuilding images. `make prod-up` is only a local Docker production-mode check; the remote production deployment runs directly on a secured host.

Development login: `demo@cryptolio.local` / `dogecoin123`. Change `AUTH_EMAIL`, `AUTH_PASSWORD`, and `AUTH_SECRET` in `.env` before using real data.

Production startup rejects the sample credentials and requires a strong
application password, a generated `AUTH_SECRET`, a non-default database
password, and `COOKIE_SECURE=true`. Terminate TLS at a trusted reverse proxy;
the bundled Compose endpoint is loopback-only and serves HTTP.

CI and the manual Serv00 deployment workflow are described in
[`doc/deployment.md`](doc/deployment.md). Deployment remains separate from local
verification and requires server-side secrets and a protected GitHub environment.

## Market quotes and news

The backend fetches EUR quotes from CoinGecko, persists the latest values, and refreshes them on startup, hourly, and on demand. The API serves the persisted snapshot; if the provider is unavailable, the last known value and its timestamp are retained.

The overview includes featured BeInCrypto RSS news. The backend refreshes the feed on startup and at the global interval configured by an administrator under **Settings → Application** (8 hours by default; 4, 8, 12, or 24 hours are available). For existing databases, apply `infrastructure/db/migrations/20261212-create-system-settings.sql`.

## Operations

Each operation stores its type (buy/sell), symbol, date, quantity, EUR unit price, EUR fee, and notes. When an operation is created, its unit price is captured from CoinGecko: the current quote for today or the daily snapshot at 00:00 UTC for a past date. The quote timestamp and source are stored; the price, asset, and date are locked when editing. For existing databases, apply `infrastructure/db/migrations/20261212-add-operation-price-quote-metadata.sql`.

The operations table shows the per-unit price change and percentage for purchases only. This is a price comparison, not a tax calculation or lot-based profit/loss attribution for sales. `Plantilla_compras_Dogecoin.xlsx` is a reference for cost, valuation, and profit/loss calculations; it is not imported automatically.

## Development

```bash
make up
```

The API contract is documented at `/api/docs`.

## Quality and architecture

```bash
make lint
make format
make format-check
make architecture-check
make security-check
```

Oxlint and Oxfmt are applied to `frontend/src` and `backend/src`. Dependency-cruiser checks cycles and layer boundaries. DDD, Clean Architecture, Hexagonal, Repository, CQRS, Strategy, and event conventions are documented in [`doc/architecture.md`](doc/architecture.md) and [`doc/architecture-conventions.md`](doc/architecture-conventions.md).

Production security requirements and release gates are documented in
[`doc/security.md`](doc/security.md).
