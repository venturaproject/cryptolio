import { IQueryHandler, QueryHandler } from '@nestjs/cqrs';
import { GetEurUsdExchangeRateQuery } from '../../application/queries/get-eur-usd-exchange-rate.query';
import { GetEurUsdExchangeRate } from '../../application/use-cases/get-eur-usd-exchange-rate';

@QueryHandler(GetEurUsdExchangeRateQuery)
export class GetEurUsdExchangeRateHandler implements IQueryHandler<GetEurUsdExchangeRateQuery> {
  constructor(private readonly getExchangeRate: GetEurUsdExchangeRate) {}

  execute() {
    return this.getExchangeRate.execute();
  }
}
