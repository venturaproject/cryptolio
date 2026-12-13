import type { ExchangeRateProvider, EurUsdExchangeRate } from '../ports/exchange-rate.provider';

export class GetEurUsdExchangeRate {
  constructor(private readonly exchangeRates: ExchangeRateProvider) {}

  execute(): Promise<EurUsdExchangeRate> {
    return this.exchangeRates.getEurUsdRate();
  }
}
