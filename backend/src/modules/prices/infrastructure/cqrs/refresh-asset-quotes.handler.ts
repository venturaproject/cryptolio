import { Injectable } from '@nestjs/common';
import { CommandHandler, EventBus, ICommandHandler } from '@nestjs/cqrs';
import { RefreshAssetQuotesCommand } from '../../application/commands/refresh-asset-quotes.command';
import { RefreshAssetQuotes } from '../../application/use-cases/refresh-asset-quotes';
import { AssetQuotesRefreshedEvent } from '../../../notifications/application/events/asset-quotes-refreshed.event';

@Injectable()
@CommandHandler(RefreshAssetQuotesCommand)
export class RefreshAssetQuotesHandler implements ICommandHandler<
  RefreshAssetQuotesCommand,
  boolean
> {
  constructor(
    private readonly refreshAssetQuotes: RefreshAssetQuotes,
    private readonly eventBus: EventBus,
  ) {}

  async execute(command: RefreshAssetQuotesCommand): Promise<boolean> {
    const refreshed = await this.refreshAssetQuotes.execute(command.symbols);
    if (refreshed) {
      this.eventBus.publish(new AssetQuotesRefreshedEvent(command.symbols ?? []));
    }
    return refreshed;
  }
}
