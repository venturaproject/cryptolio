# Cryptolio — System Architecture

## Context

Cryptolio is a web application with a React/Vite frontend, NestJS API, and
PostgreSQL database. The browser consumes the backend API; the backend owns
business rules, persistence, cached quotes, and integrations with external
providers.

The backend follows tactical DDD, Clean Architecture, Hexagonal Architecture,
Repository, and CQRS. Rules and use cases do not depend on NestJS, TypeORM, HTTP,
or specific providers. Adapters implement the ports defined by the
application/domain.

Implementation rules and examples are in
[architecture-conventions.md](architecture-conventions.md).

```mermaid
flowchart LR
    Browser[React / Vite]
    MCP[MCP harness]
    HTTP[NestJS HTTP adapters]
    App[Application use cases]
    Domain[Domain model and ports]
    Repo[PostgreSQL repositories]
    Provider[Market data provider]
    DB[(PostgreSQL)]
    CoinGecko[CoinGecko API]
    Browser --> HTTP --> App --> Domain
    MCP --> HTTP
    App --> Repo --> DB
    App --> Provider --> CoinGecko
```

## Module boundaries

| Module | Responsibility |
| --- | --- |
| `operations` | Portfolio operations, configurable types, ownership, and user validation |
| `prices` | Market catalog, persisted quotes, lookup, and manual/hourly refresh |
| `portfolio` | Read-only portfolio valuation, positions, composition, and activity summaries |
| `auth` | Sessions and authenticated user |
| `admin` | Explicitly authorized global administration |
| `api-access` | User-owned external integrations, scoped bearer tokens, and API-client administration |
| `mcp` | Remote MCP Streamable HTTP endpoint, OAuth authorization/consent, and user-scoped read tools |

Each module keeps its HTTP adapters, use cases, model/ports, and persistence or
external-service adapters within its own boundary. Do not add business rules to
controllers or consolidate modules into a single file.

The portfolio summary is a CQRS read: the HTTP adapter dispatches
`GetPortfolioSummaryQuery` through `QueryBus`, the handler invokes the
application use case, and the use case calculates the summary from a read
repository port. The TypeORM adapter is the only layer that reads operations,
operation types, and current quotes. The frontend consumes the resulting
summary as server state; it does not calculate portfolio positions or returns.

External clients authenticate independently of browser sessions. An API client
belongs to one user; access tokens resolve to that owner and only the commands
and queries already used by the internal API. The admin interface exposes
separate Users and API users tabs, with scoped permissions and explicit owner
association. The external API supports asset catalog/quote reads, portfolio
summary, and operation reads and writes; API client secrets and token values
are never stored in plaintext.
See [external-api.md](external-api.md) for routes and token usage.
The MCP adapter is a separate OAuth public-client flow: users authorize it with
their normal Cryptolio session, while access tokens remain scoped to that user
and only expose read tools. It reuses the operations query, asset catalog/quote
queries, and currency presentation service. See [mcp.md](mcp.md) for endpoints,
scopes, and harness setup.

## Quote flow

1. `GET /api/prices` reads the persisted snapshot through a query use case; it
   does not call the provider for every request.
2. `POST /api/prices/refresh` runs the manual refresh use case.
3. An infrastructure scheduler runs the same use case hourly and at startup.
4. The command handler requests data through the market port and persists only
   valid values through the repository port.
5. If the provider fails, the last persisted values and their timestamps are
   retained. The client can indicate that data is stale/unavailable; fabricated
   values are never presented as quotes.

The news module fetches the BeInCrypto RSS feed from the backend and keeps an
in-memory snapshot. It refreshes on startup and at the global interval persisted
in `system_settings` (8 hours by default). An administrator can change this in
Application settings; the scheduler checks every minute whether the configured
interval has elapsed.

The current snapshot is a last-value cache, not a historical series. Price
history charts would require storing time-based snapshots with a defined
retention policy.

## Persistence and isolation

- PostgreSQL is the source of truth for operations and each user's settings.
- Quotes and the catalog are shared market data and read-only to users.
- Controllers obtain identity and authorization from the session; they do not
  trust an `ownerId` supplied by the client.
- Production schema changes require explicit migrations. TypeORM `synchronize`
  is allowed only in development.

## CQRS and consistency

- Reads (`Get...Query`) do not mutate data or call providers.
- Changes (`Create...Command`, `Update...Command`, `Refresh...Command`) go
  through `CommandBus` and handlers with explicit validation and authorization.
- Reads (`...Query`) go through `QueryBus` and query handlers; controllers and
  jobs use both buses, not the domain.
- No separate read database is introduced: query handlers use PostgreSQL
  repositories until real load requires projections.
- Transactions belong in the use case when it changes multiple aggregates or
  records that must commit together.

## Events, Inbox, and Outbox

Domain events describe facts that have already happened (`OperationRecorded`,
`OperationUpdated`, `AssetQuotesRefreshed`), not commands. Publish them only
after the aggregate transaction commits.

Do not add Inbox/Outbox as empty infrastructure. They become necessary when a
use case must reliably produce an external side effect (for example, alerts,
email, synchronization, or queue publication) and the PostgreSQL write and
publication must not be lost independently. In that case:

- Write the Outbox record in the same transaction as the domain change.
- A worker publishes and marks the message, with retries and idempotency.
- The Inbox records a unique `eventId` before processing to prevent duplicates.
- Handlers tolerate at-least-once delivery.
- Messages include a version, aggregate ID, timestamp, and stable payload.

Today's quote refresh only writes its snapshot and has no downstream consumers,
so it does not need Inbox/Outbox. Do not imply durable delivery guarantees from
in-memory events.

## Deployment

The frontend is served by Nginx and forwards `/api/` to the NestJS backend. The
backend connects to PostgreSQL and CoinGecko over HTTPS. The hourly scheduler
runs in-process: deployments with multiple replicas should move it to a
single-worker process, a distributed scheduler with a lock, or a queue; an
in-process interval on each replica would duplicate requests.

Pattern conventions and decisions are in
[`architecture-conventions.md`](architecture-conventions.md).
