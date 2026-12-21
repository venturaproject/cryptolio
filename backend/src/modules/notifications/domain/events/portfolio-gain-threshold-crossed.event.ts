import { randomUUID } from 'node:crypto';

export class PortfolioGainThresholdCrossedEvent {
  readonly eventId = randomUUID();
  readonly eventName = 'PortfolioGainThresholdCrossed';
  readonly eventVersion = 1;

  constructor(
    readonly ownerId: string,
    readonly thresholdPercent: number,
    readonly gainPercent: number,
    readonly gainEur: number,
    readonly occurredAt: Date,
  ) {}
}
