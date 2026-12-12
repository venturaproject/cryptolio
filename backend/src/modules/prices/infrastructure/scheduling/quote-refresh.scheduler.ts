import { Injectable, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { RefreshAssetQuotesCommand } from '../../application/commands/refresh-asset-quotes.command';

const ONE_HOUR = 60 * 60 * 1000;

@Injectable()
export class QuoteRefreshScheduler implements OnApplicationBootstrap, OnModuleDestroy {
  private interval: ReturnType<typeof setInterval> | undefined;
  private startupTimeout: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly commandBus: CommandBus) {}

  onApplicationBootstrap() {
    this.startupTimeout = setTimeout(() => void this.refresh(), 0);
    this.interval = setInterval(() => void this.refresh(), ONE_HOUR);
  }

  onModuleDestroy() {
    if (this.startupTimeout) clearTimeout(this.startupTimeout);
    if (this.interval) clearInterval(this.interval);
  }

  private async refresh() {
    try {
      await this.commandBus.execute(new RefreshAssetQuotesCommand());
    } catch (error) {
      console.error('Scheduled quote refresh failed', error);
    }
  }
}
