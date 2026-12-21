import { Injectable } from '@nestjs/common';
import { CommandHandler, ICommandHandler } from '@nestjs/cqrs';
import { RefreshAssetQuotesCommand } from '../../application/commands/refresh-asset-quotes.command';
import { RefreshAssetQuotes } from '../../application/use-cases/refresh-asset-quotes';

@Injectable()
@CommandHandler(RefreshAssetQuotesCommand)
export class RefreshAssetQuotesHandler implements ICommandHandler<
  RefreshAssetQuotesCommand,
  boolean
> {
  constructor(private readonly refreshAssetQuotes: RefreshAssetQuotes) {}

  async execute(command: RefreshAssetQuotesCommand): Promise<boolean> {
    return this.refreshAssetQuotes.execute(command.symbols);
  }
}
