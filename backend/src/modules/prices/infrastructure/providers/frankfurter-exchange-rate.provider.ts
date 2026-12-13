import { Injectable } from '@nestjs/common';
import type {
  ExchangeRateProvider,
  EurUsdExchangeRate,
} from '../../application/ports/exchange-rate.provider';

@Injectable()
export class FrankfurterExchangeRateProvider implements ExchangeRateProvider {
  private cached: { value: EurUsdExchangeRate; expiresAt: number } | null = null;

  async getEurUsdRate(): Promise<EurUsdExchangeRate> {
    if (this.cached && this.cached.expiresAt > Date.now()) return this.cached.value;

    try {
      const response = await fetch('https://api.frankfurter.dev/v2/rate/eur/usd', {
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) throw new Error(`Exchange rate provider returned ${response.status}`);
      const payload = (await response.json()) as {
        base?: string;
        quote?: string;
        rate?: number;
        date?: string;
      };
      if (
        payload.base !== 'EUR' ||
        payload.quote !== 'USD' ||
        typeof payload.rate !== 'number' ||
        !Number.isFinite(payload.rate) ||
        payload.rate < 0.1 ||
        payload.rate > 10 ||
        typeof payload.date !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(payload.date)
      ) {
        throw new Error('Exchange rate provider response is invalid');
      }

      const value: EurUsdExchangeRate = {
        base: 'EUR',
        quote: 'USD',
        rate: payload.rate,
        date: payload.date,
        source: 'frankfurter',
      };
      this.cached = { value, expiresAt: Date.now() + 12 * 60 * 60 * 1000 };
      return value;
    } catch (error) {
      if (this.cached) return this.cached.value;
      throw error;
    }
  }
}
