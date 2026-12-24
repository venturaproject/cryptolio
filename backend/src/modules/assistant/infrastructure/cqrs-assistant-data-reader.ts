import { Injectable } from '@nestjs/common';
import { QueryBus } from '@nestjs/cqrs';
import type { AssistantDataReader } from '../application/ports/assistant-data-reader';
import {
  ListAssistantOperationsQuery,
  ListOperationTypesQuery,
} from '../../operations/application/operations.messages';
import { GetPortfolioSummaryQuery } from '../../portfolio/application/queries/get-portfolio-summary.query';
import { GetAssetQuotesQuery } from '../../prices/application/queries/get-asset-quotes.query';

type ListedOperation = {
  type: string;
  symbol: string;
  date: string;
  quantity: string;
  unitPriceEur: string;
  feeEur: string;
  priceQuotedAt: Date | string | null;
  priceQuoteSource: string | null;
};
type ListedOperationType = { code: string; effect: 'BUY' | 'SELL' };

type PortfolioSummary = {
  holdings: Array<{
    symbol: string;
    quantity: number;
    invested: number;
    averageCost: number;
    currentValue: number | null;
    gain: number | null;
    averageCostChangePercent: number | null;
    compositionPercent: number;
  }>;
  value: number;
  invested: number;
  change: number;
  changePercent: number;
};

type QuoteSnapshot = {
  currency: string;
  prices: Record<string, number | string | null>;
  updatedAt: string | null;
  unavailable: boolean;
};

@Injectable()
export class CqrsAssistantDataReader implements AssistantDataReader {
  constructor(private readonly queries: QueryBus) {}

  async getPortfolioSummary(userId: string) {
    const summary = (await this.queries.execute(
      new GetPortfolioSummaryQuery(userId, false),
    )) as PortfolioSummary;
    const quotes = (await this.queries.execute(
      new GetAssetQuotesQuery(summary.holdings.map((holding) => holding.symbol)),
    )) as QuoteSnapshot;

    return {
      currency: 'EUR' as const,
      quoteUpdatedAt: quotes.updatedAt,
      quoteDataUnavailable: quotes.unavailable,
      value: summary.value,
      invested: summary.invested,
      change: summary.change,
      changePercent: summary.changePercent,
      holdings: summary.holdings.slice(0, 30).map((holding) => ({
        symbol: holding.symbol,
        quantity: holding.quantity,
        invested: holding.invested,
        averageCost: holding.averageCost,
        currentValue: holding.currentValue,
        gain: holding.gain,
        averageCostChangePercent: holding.averageCostChangePercent,
        compositionPercent: holding.compositionPercent,
      })),
    };
  }

  async listOperations(userId: string, input: { symbol?: string; limit: number }) {
    const actor = { id: userId, isAdmin: false };
    const [operations, types] = (await Promise.all([
      this.queries.execute(new ListAssistantOperationsQuery(actor, input)),
      this.queries.execute(new ListOperationTypesQuery(actor)),
    ])) as [ListedOperation[], ListedOperationType[]];
    const effectByCode = new Map<string, 'BUY' | 'SELL'>(
      types.map((type) => [type.code, type.effect]),
    );
    const symbol = input.symbol?.toUpperCase();
    return {
      currency: 'EUR' as const,
      operations: operations
        .filter((operation) => !symbol || operation.symbol === symbol)
        .slice(0, input.limit)
        .map((operation) => {
          const effect = effectByCode.get(operation.type) ?? ('TYPE_UNAVAILABLE' as const);
          return {
            effect,
            symbol: operation.symbol,
            date: operation.date,
            quantity: operation.quantity,
            recordedUnitPriceEur: operation.unitPriceEur,
            feeEur: operation.feeEur,
            priceQuotedAt: operation.priceQuotedAt,
            priceQuoteSource: operation.priceQuoteSource,
          };
        }),
    };
  }

  async getAssetQuotes(symbols: string[]) {
    const snapshot = (await this.queries.execute(
      new GetAssetQuotesQuery(symbols),
    )) as QuoteSnapshot;
    return {
      currency: 'EUR' as const,
      updatedAt: snapshot.updatedAt,
      unavailable: snapshot.unavailable,
      prices: snapshot.prices,
      source: 'Cryptolio server-side cached asset quotes',
    };
  }
}
