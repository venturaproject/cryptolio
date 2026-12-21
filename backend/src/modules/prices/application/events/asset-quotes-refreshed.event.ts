import { randomUUID } from 'node:crypto';

export class AssetQuotesRefreshedEvent {
  readonly eventId = randomUUID();
  readonly eventName = 'AssetQuotesRefreshed';
  readonly eventVersion = 1;
  readonly aggregateId = 'market-quotes';
  readonly ownerId = null;
  readonly occurredAt = new Date();

  constructor(readonly symbols: readonly string[]) {}
}
