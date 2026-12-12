# DDD, Clean Architecture, and Hexagonal Conventions

These rules apply to the Cryptolio NestJS backend. Keeping code simple is the
priority: use patterns to protect boundaries and consistency, not to check off a
list of names.

## Module structure

Organize by business capability, not by global technical type:

```text
backend/src/modules/<capability>/
  domain/
    entities/
    value-objects/
    events/
    ports/
  application/
    commands/
    queries/
    ports/
  infrastructure/
    persistence/
    providers/
    scheduling/
  http/
    <capability>.controller.ts
  <capability>.module.ts
```

A small capability may omit empty folders. Do not create layers that only wrap
a call or add no rule, boundary, or contract.

### Allowed dependencies

```text
HTTP / scheduler / CLI ──> application ──> domain
infrastructure adapters ──> application ports + domain
NestJS composition root ──> all concrete adapters
```

- `domain`: TypeScript independent of NestJS, TypeORM, and HTTP.
- `application`: use cases, coordinated authorization, transactions, and ports.
- `infrastructure`: TypeORM, providers, filesystem, clock, queues, and scheduler.
- `http`: parses and validates transport, invokes use cases, and maps results
  and errors to HTTP. It contains no business rules.
- `*.module.ts`: connects ports to adapters through tokens/providers.

Do not import a TypeORM entity into the domain. Map persistence rows to domain
entities or application DTOs in the adapter.

## DDD

- Use ubiquitous language: `Operation`, `OperationType`, `AssetQuote`,
  `Portfolio`, `OwnerId`.
- An aggregate protects invariants that must change atomically. Do not
  automatically make every table an aggregate.
- Use Value Objects for concepts with their own validation and semantics
  (`AssetSymbol`, `Money`, `Quantity`, `OperationTypeCode`) when they are used
  in multiple rules or prevent invalid states.
- Aggregate identity is defined in the domain; persistence decides how to store
  it.
- Domain services contain rules that do not belong to an entity.
- Do not put portfolio calculations or ownership rules in controllers, React,
  or subscribers.
- Global administrative actions are explicit and separate from user-owned
  access.

## Repository

A Repository is a domain/application port that expresses operations over
aggregates; a TypeORM adapter implements it.

```ts
export interface OperationRepository {
  findById(id: OperationId): Promise<Operation | null>;
  findByOwner(ownerId: OwnerId): Promise<Operation[]>;
  save(operation: Operation): Promise<void>;
  delete(operation: Operation): Promise<void>;
}
```

- Do not expose `Repository<Entity>`, `FindOptions`, `QueryBuilder`, or TypeORM
  decorators outside infrastructure.
- Name methods in business terms, not `findOneBy`/`saveEntity`.
- Bulk reads that do not load complete aggregates may use a dedicated
  application query/read port.
- Do not create repository interfaces for every CRUD table without a need.
- Expose transactions through a `UnitOfWork`/port or resolve them in the
  adapter associated with the use case; never leak TypeORM `EntityManager` into
  the domain.

## CQRS

Each state change has a command and handler/use case with an explicit result.
Queries are read-only. In NestJS modules with multiple callers (HTTP,
scheduler, CLI), or where isolated handler tests are useful, use `@nestjs/cqrs`
`CommandBus` and `QueryBus`. Controllers and jobs dispatch the same messages;
they do not call each other or invoke handlers directly.

```text
RefreshAssetQuotesCommand -> RefreshAssetQuotesHandler -> provider + repository
GetAssetQuotesQuery       -> GetAssetQuotesHandler     -> read repository
```

- A command/query is a small immutable message; its handler implements the use
  case and depends on ports, not controllers or another bus.
- Register handlers and buses in the capability module. Use
  `CommandBus.execute` for writes and `QueryBus.execute` for reads.
- Keep application behavior in handlers, not message constructors.
- A trivial operation with one caller may use a direct application service; do
  not turn every method into a command.
- Do not call a command from a query to “complete” data; model deferred read
  effects explicitly or delegate them to the scheduler.
- Do not maintain duplicate read models until scale or query requirements
  justify them.
- Commands verify identity/ownership and invariants before persistence.
- Unit-test handlers with fake ports; separately test module registration and
  HTTP-to-bus dispatch.

## Ports, adapters, and Strategy

Define ports for external dependencies that may change or need to be isolated
in tests:

```ts
export interface MarketDataProvider {
  getEurQuotes(symbols: AssetSymbol[]): Promise<ReadonlyMap<AssetSymbol, Money>>;
}
```

An adapter (CoinGecko, CryptoCompare, or another provider) implements this
contract. Use Strategy when there is a real choice among algorithms or providers
(by configuration, availability, limits, or asset). Strategy selection belongs
in application/infrastructure, not in the controller.

Do not introduce Strategy if there is only one implementation and no selection
decision. A future provider fallback requires an explicit policy, timeouts,
validation, source traceability, and contract tests.

## Domain events

- Name events in the past tense: `OperationRecorded`, `OperationDeleted`,
  `AssetQuotesRefreshed`.
- Create an event from the aggregate/use case when a valid fact occurs; do not
  use it as a substitute for a simple internal call.
- Publish only after commit. Consumers do not retroactively change the
  originating aggregate.
- Keep payloads versioned and minimal: `eventId`, `occurredAt`, `aggregateId`,
  applicable `ownerId`, `version`, and fact data.
- Use integration events when crossing bounded contexts or publishing
  contracts outside the process.
- Do not introduce an in-memory bus as if it guaranteed delivery.

## Inbox / Outbox

Use a Transactional Outbox when an event/email/queue message must be published
even if the process crashes after the transaction commits. Write the Outbox
record and domain change in the same transaction, then dispatch asynchronously.

Use an Inbox for consumers that may receive retries or duplicates. A unique
constraint on `consumer + eventId` must make processing idempotent together
with the local effect.

An Outbox is not required for reads, purely local changes, or a cache that can
be rebuilt from its provider. Specifically, refreshing a quote and updating
`asset_quotes` is a retryable local write; if external alerts are later added,
persist the event/alert transactionally before sending it.

## Integrations and resilience

- Always set a timeout, validate data shape/range, and map external errors to
  application errors.
- Do not delete a valid quote when the provider fails; return the last value and
  `updatedAt`, indicating its age/error.
- Store source and timestamp when multiple sources exist or auditing is needed.
- Cache results to avoid one provider request per UI request.
- Periodic jobs must be idempotent, non-overlapping, and concurrency-limited.
  An in-process `setInterval` is valid only with a single instance.
- With multiple replicas, use a distributed lock, dedicated worker, or external
  scheduler to prevent duplicate execution.

## HTTP and validation

- Keep input DTOs separate from entities and application commands.
- Validate symbols, quantities, dates, and limits in the backend even when the
  frontend also validates them.
- Use stable HTTP errors; do not expose stack traces or provider details.
- Do not use a client-supplied `ownerId` to determine access.
- Authorize in the application (or in a guard that derives trusted context) and
  test isolation at repository/query level.

## Migrations and tests

- Production does not use `synchronize`; every schema change requires a
  reviewable migration and should be backward-compatible for zero-downtime
  deployments.
- Unit-test invariants/use cases with fake ports.
- Integration-test adapters/repositories and PostgreSQL migrations.
- Contract-test each provider, including quota, timeout, and incomplete-response
  handling.
- Add E2E tests for authorization and critical HTTP routes.
- Test scheduled/manual refresh through the same use case; do not maintain two
  implementations.
- `make lint`, `make format-check`, and `make architecture-check` cover both
  code trees. Cycle checks allow the bidirectional relationships required by
  existing ORM entities; module/layer cycles remain prohibited.
