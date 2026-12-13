export const EXCHANGE_RATE_PROVIDER = Symbol('EXCHANGE_RATE_PROVIDER');

export type EurUsdExchangeRate = {
  base: 'EUR';
  quote: 'USD';
  rate: number;
  date: string;
  source: 'frankfurter';
};

export interface ExchangeRateProvider {
  getEurUsdRate(): Promise<EurUsdExchangeRate>;
}
