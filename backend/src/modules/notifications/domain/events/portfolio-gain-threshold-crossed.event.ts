export class PortfolioGainThresholdCrossedEvent {
  constructor(
    public readonly ownerId: string,
    public readonly thresholdPercent: number,
    public readonly gainPercent: number,
    public readonly gainEur: number,
    public readonly occurredAt: Date,
  ) {}
}
