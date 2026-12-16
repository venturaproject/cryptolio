![Cryptolio — Crypto Ledger & Portfolio Tracker](doc/header.png)

Cryptolio is a cryptocurrency portfolio tracker for recording purchases and
sales, viewing holdings and estimated performance, and keeping a history of
operation prices and fees.

## Contents

- [Overview](#overview)
- [Features](#features)
- [Quick start](#quick-start)
- [Development commands](#development-commands)
- [Architecture](#architecture)
- [Operations and pricing](#operations-and-pricing)
- [API and integrations](#api-and-integrations)
- [Production deployment](#production-deployment)
- [Documentation](#documentation)
- [Security](#security)

## Overview

Cryptolio runs as a single-origin web application:

| Component | Technology | Purpose |
| --- | --- | --- |
| Frontend | React, TypeScript, Vite | Portfolio UI, forms, and tables |
| Backend | NestJS, TypeScript | API, application rules, and integrations |
| Database | PostgreSQL | Users, operations, preferences, and cached data |
| Local gateway | Nginx | Serves the frontend and proxies API requests |

The backend owns portfolio calculations, validation, authentication, and
persistence. The frontend consumes same-origin API endpoints.

## Features

- Record and edit operations with asset, date, quantity, unit price, fees, and
  notes.
- Import purchases from a CSV template with row validation and duplicate
  detection before saving.
- Capture historical CoinGecko prices when available, or explicitly enter a
  manual price when the provider cannot supply one.
- View holdings, estimated portfolio value, average purchase cost, and price
  movement.
- Browse the asset catalog and cached market prices.
- Display values in EUR or USD, using the configured exchange rate.
- Configure account, appearance, language, and portfolio alert preferences.
- Receive in-app portfolio threshold alerts; email alerts are optional and
  require SMTP configuration.
- Connect authorized external API clients or read-only MCP clients.

## Quick start

### Requirements

- Docker Compose
- Git

### Run locally

```bash
git clone https://github.com/venturaproject/cryptolio.git
cd cryptolio
cp .env.example .env
make up
```

Open [http://localhost:8085](http://localhost:8085). The API and PostgreSQL are
available only inside the Docker network; application data persists in the
`postgres-data` volume.

The local development account defaults to `demo@cryptolio.local` /
`dogecoin123`. These are **local-only demo credentials**: change them and
`AUTH_SECRET` in `.env` before using real data. Production rejects the sample
configuration.

To stop the development stack:

```bash
make down
```

## Development commands

Run the development stack with hot reload:

```bash
make up
```

Useful checks and builds:

| Command | Purpose |
| --- | --- |
| `make test` | Build the backend and run its test suite |
| `make lint` | Lint frontend and backend source |
| `make format` | Format frontend and backend source |
| `make format-check` | Check formatting without changing files |
| `make architecture-check` | Check dependency boundaries |
| `make build` | Build the production frontend |
| `make build-backend` | Build the NestJS backend |
| `make security-check` | Audit dependency lockfiles |

The API documentation is available at `/api/docs` while the application is
running.

## Architecture

```text
frontend/       React application, UI, and translations
backend/        NestJS modules, use cases, HTTP adapters, and tests
infrastructure/ Dockerfiles, Nginx, and database setup
doc/            Architecture, security, integrations, and deployment guides
scripts/        Local and production deployment helpers
```

The backend is organized around business modules and uses application ports,
infrastructure adapters, CQRS, and repository boundaries. See
[System architecture](doc/architecture.md) and
[architecture conventions](doc/architecture-conventions.md).

## Operations and pricing

Operation amounts are stored canonically in EUR. When a quote is available, a
new operation uses the current quote for today or the provider's daily
historical quote for a past date. Historical availability depends on the
provider and requested date.

If no reliable quote is available, the form allows an explicit manual price.
Manual prices are stored in EUR and marked as manually entered. Editing an
operation preserves its asset, date, and price unless the user chooses to change
the price manually.

Purchases can also be imported from CSV. The import preview validates rows and
flags possible duplicates before saving; the template uses ISO dates and EUR
amounts.

The operations view compares purchase prices with current market prices. This
is not tax advice or lot-based realized profit/loss accounting for sales.

## API and integrations

- Internal API: same-origin endpoints under `/api`; interactive documentation
  at `/api/docs`.
- External API: user-owned Bearer-token integrations with scoped access. See
  [External API](doc/external-api.md).
- MCP: remote Streamable HTTP endpoint with OAuth Authorization Code and PKCE;
  supported tools are read-only. See [MCP guide](doc/mcp.md).

## Production deployment

Production currently runs on Serv00. The documented deployment process checks
the target environment, builds and validates the application, creates an
encrypted database backup, applies forward-only migrations, restarts Passenger,
and runs HTTPS smoke checks.

For a local deployment from the current checkout:

```bash
make deploy
```

GitHub Actions also provides a manual production deployment workflow. See
[Deployment guide](doc/deployment.md) for the production environment,
prerequisites, and release procedure. Never commit production secrets or copy
production environment files into the repository.

## Documentation

- [System architecture](doc/architecture.md)
- [Architecture conventions](doc/architecture-conventions.md)
- [Frontend guide](doc/frontend.md)
- [External API](doc/external-api.md)
- [MCP guide](doc/mcp.md)
- [Portfolio notifications](doc/notifications.md)
- [Deployment guide](doc/deployment.md)
- [Security baseline](doc/security.md)

## Security

Cryptolio stores financial records. Production requires secure cookies, strong
credentials, an explicit environment configuration, and database migrations;
local Compose is not a public production endpoint. Review the
[Security baseline](doc/security.md) before deploying or exposing an instance.
