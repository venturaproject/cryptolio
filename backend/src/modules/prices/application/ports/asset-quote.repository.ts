import type { AssetQuote } from '../../domain/asset-quote';
import type { AssetQuotesRefreshedEvent } from '../events/asset-quotes-refreshed.event';

export const ASSET_QUOTE_REPOSITORY = Symbol('ASSET_QUOTE_REPOSITORY');

export interface AssetQuoteRepository {
  findBySymbols(symbols: string[]): Promise<AssetQuote[]>;
  listSymbols(): Promise<string[]>;
  saveMany(
    quotes: Array<Pick<AssetQuote, 'symbol' | 'priceEur'>>,
    event: AssetQuotesRefreshedEvent,
  ): Promise<void>;
}
