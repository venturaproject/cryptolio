import { Inject, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppUser } from '../user.entity';
import {
  EXCHANGE_RATE_PROVIDER,
  type ExchangeRateProvider,
} from '../prices/application/ports/exchange-rate.provider';

type CurrencyContext = {
  currency: 'EUR' | 'USD';
  rate: number;
  rateDate: string | null;
};

type PortfolioPresentationInput = {
  value: number;
  invested: number;
  change: number;
  holdings: Array<{
    symbol: string;
    invested: number;
    averageCost: number;
    currentValue: number | null;
    gain: number | null;
    averageCostDifference: number | null;
    compositionAmount: number;
  }>;
  operationPriceChanges: Record<
    string,
    { purchasePrice: number; currentPrice: number; difference: number; percent: number }
  >;
  operationTotals: Record<string, number>;
  monthlyActivity: Array<{ key: string; buys: number; sells: number }>;
} & Record<string, unknown>;

type OperationPresentationInput = Record<string, unknown> & {
  unitPriceEur: string | number;
  feeEur: string | number;
  quantity: string | number;
};

const convertAmount = (amount: number, rate: number) =>
  Number((Number(amount) * rate).toPrecision(14));

@Injectable()
export class CurrencyPresentationService {
  constructor(
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
    @Inject(EXCHANGE_RATE_PROVIDER) private readonly exchangeRates: ExchangeRateProvider,
  ) {}

  async context(ownerId: string): Promise<CurrencyContext> {
    const user = await this.users.findOne({
      where: { id: ownerId, active: true },
      select: { id: true, currency: true },
    });
    if (!user) throw new ServiceUnavailableException('CURRENCY_PREFERENCE_UNAVAILABLE');
    if (user.currency !== 'USD') return { currency: 'EUR', rate: 1, rateDate: null };
    try {
      const { rate, date } = await this.exchangeRates.getEurUsdRate();
      return { currency: 'USD', rate, rateDate: date };
    } catch {
      throw new ServiceUnavailableException('CURRENCY_RATE_UNAVAILABLE');
    }
  }

  portfolio(summary: PortfolioPresentationInput, context: CurrencyContext) {
    const convert = (amount: number | null) =>
      amount === null ? null : convertAmount(amount, context.rate);
    const convertedSummary = {
      ...summary,
      value: convert(summary.value),
      invested: convert(summary.invested),
      change: convert(summary.change),
      holdings: summary.holdings.map((holding) => ({
        ...holding,
        invested: convert(holding.invested),
        averageCost: convert(holding.averageCost),
        currentValue: convert(holding.currentValue),
        gain: convert(holding.gain),
        averageCostDifference: convert(holding.averageCostDifference),
        compositionAmount: convert(holding.compositionAmount),
      })),
      operationPriceChanges: Object.fromEntries(
        Object.entries(summary.operationPriceChanges).map(([id, change]) => [
          id,
          {
            purchasePrice: convert(change.purchasePrice),
            currentPrice: convert(change.currentPrice),
            difference: convert(change.difference),
            percent: change.percent,
          },
        ]),
      ),
      operationTotals: Object.fromEntries(
        Object.entries(summary.operationTotals).map(([id, amount]) => [
          id,
          convert(Number(amount)),
        ]),
      ),
      monthlyActivity: summary.monthlyActivity.map((month) => ({
        ...month,
        buys: convert(month.buys),
        sells: convert(month.sells),
      })),
    };
    return {
      ...convertedSummary,
      currency: context.currency,
      sourceCurrency: 'EUR',
      exchangeRate: context.rate,
      exchangeRateDate: context.rateDate,
      eur: summary,
    };
  }

  operation<T extends OperationPresentationInput>(operation: T, context: CurrencyContext) {
    const unitPrice = convertAmount(Number(operation.unitPriceEur), context.rate);
    const fee = convertAmount(Number(operation.feeEur), context.rate);
    const total = convertAmount(
      Number(operation.quantity) * Number(operation.unitPriceEur) + Number(operation.feeEur),
      context.rate,
    );
    return {
      ...operation,
      currency: context.currency,
      sourceCurrency: 'EUR',
      exchangeRate: context.rate,
      exchangeRateDate: context.rateDate,
      unitPrice,
      fee,
      total,
      displayUnitPrice: unitPrice,
      displayFee: fee,
      displayTotal: total,
    };
  }

  prices<T extends { prices: Record<string, number | string | null> }>(
    snapshot: T,
    context: CurrencyContext,
  ) {
    const displayPrices = Object.fromEntries(
      Object.entries(snapshot.prices).map(([symbol, price]) => [
        symbol,
        price === null ? null : convertAmount(Number(price), context.rate),
      ]),
    );
    return {
      ...snapshot,
      currency: context.currency,
      sourceCurrency: 'EUR',
      exchangeRate: context.rate,
      exchangeRateDate: context.rateDate,
      eurPrices: snapshot.prices,
      prices: displayPrices,
      displayPrices,
    };
  }

  amount(amountEur: number, context: CurrencyContext) {
    return convertAmount(amountEur, context.rate);
  }
}
