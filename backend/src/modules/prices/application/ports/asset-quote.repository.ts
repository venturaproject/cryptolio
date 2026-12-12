import type { AssetQuote } from '../../domain/asset-quote';

export const ASSET_QUOTE_REPOSITORY = Symbol('ASSET_QUOTE_REPOSITORY');

export interface AssetQuoteRepository {
  findBySymbols(symbols: string[]): Promise<AssetQuote[]>;
  listSymbols(): Promise<string[]>;
  saveMany(quotes: Array<Pick<AssetQuote, 'symbol' | 'priceEur'>>): Promise<void>;
}
