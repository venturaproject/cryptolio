import { Injectable } from '@nestjs/common';
import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { GetAssetQuotesQuery } from '../../application/queries/get-asset-quotes.query';
import { GetAssetQuotes } from '../../application/use-cases/get-asset-quotes';

@Injectable()
@QueryHandler(GetAssetQuotesQuery)
export class GetAssetQuotesHandler implements IQueryHandler<GetAssetQuotesQuery> {
  constructor(private readonly getAssetQuotes: GetAssetQuotes) {}

  execute(query: GetAssetQuotesQuery) {
    return this.getAssetQuotes.execute(query.symbols);
  }
}
