import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MarketCatalogCache } from '../../../market-catalog-cache.entity';
import type { MarketDataProvider } from '../../application/ports/market-data.provider';
import type {
  HistoricalEurQuote,
  HistoricalMarketDataProvider,
} from '../../application/ports/historical-market-data.provider';
import type { MarketAssetCatalogProvider } from '../../application/ports/market-asset-catalog.provider';
import type { CatalogAsset } from '../../application/ports/asset-catalog.repository';

@Injectable()
export class CoinGeckoMarketDataProvider
  implements MarketDataProvider, HistoricalMarketDataProvider, MarketAssetCatalogProvider
{
  private readonly quoteCache = new Map<string, { quote: HistoricalEurQuote; expiresAt: number }>();

  constructor(
    @InjectRepository(MarketCatalogCache) private readonly catalog: Repository<MarketCatalogCache>,
  ) {}

  async fetchCatalog(): Promise<CatalogAsset[]> {
    const [listResponse, marketResponse] = await Promise.all([
      fetch('https://api.coingecko.com/api/v3/coins/list?include_platform=false', {
        signal: AbortSignal.timeout(10000),
      }),
      fetch(
        'https://api.coingecko.com/api/v3/coins/markets?vs_currency=eur&order=market_cap_desc&per_page=250&page=1&sparkline=false',
        { signal: AbortSignal.timeout(10000) },
      ),
    ]);
    if (!listResponse.ok) throw new Error('Coin catalog unavailable');
    const catalog = (await listResponse.json()) as { id: string; symbol: string; name: string }[];
    const markets = marketResponse.ok
      ? ((await marketResponse.json()) as {
          id: string;
          symbol: string;
          name: string;
          image?: string;
        }[])
      : [];
    const bySymbol = new Map<string, CatalogAsset>();
    for (const coin of markets) {
      const symbol = coin.symbol?.trim().toUpperCase();
      if (symbol && /^[A-Z0-9]{2,12}$/.test(symbol) && !bySymbol.has(symbol)) {
        bySymbol.set(symbol, {
          id: coin.id,
          symbol,
          name: coin.name,
          imageUrl: coin.image ?? null,
        });
      }
    }
    for (const coin of catalog) {
      const symbol = coin.symbol?.trim().toUpperCase();
      const name = coin.name?.trim();
      if (!symbol || !name || !/^[A-Z0-9]{2,12}$/.test(symbol) || bySymbol.has(symbol)) continue;
      bySymbol.set(symbol, { id: coin.id, symbol, name, imageUrl: null });
    }
    return [...bySymbol.values()];
  }

  async getEurQuotes(symbols: string[]) {
    const response = await fetch(
      'https://api.coingecko.com/api/v3/coins/markets?vs_currency=eur&order=market_cap_desc&per_page=250&page=1&sparkline=false',
      { signal: AbortSignal.timeout(15000) },
    );
    if (!response.ok) throw new Error(`Market data provider returned ${response.status}`);
    const markets = (await response.json()) as { symbol: string; current_price: number | null }[];
    const prices = new Map<string, number>();
    for (const market of markets) {
      const symbol = market.symbol?.toUpperCase();
      if (
        symbol &&
        symbols.includes(symbol) &&
        !prices.has(symbol) &&
        typeof market.current_price === 'number'
      ) {
        prices.set(symbol, market.current_price);
      }
    }

    const fallbackSymbols = symbols.filter((symbol) => !prices.has(symbol));
    if (!fallbackSymbols.length) return prices;
    const cachedCatalog = await this.catalog.findOne({
      where: { key: 'coingecko-coin-catalog-v3' },
    });
    const idsBySymbol = new Map<string, string>();
    for (const coin of cachedCatalog?.value ?? []) {
      if (coin.id && fallbackSymbols.includes(coin.symbol) && !idsBySymbol.has(coin.symbol))
        idsBySymbol.set(coin.symbol, coin.id);
    }
    const ids = [...new Set(idsBySymbol.values())];
    const batches = Array.from({ length: Math.ceil(ids.length / 100) }, (_, index) =>
      ids.slice(index * 100, index * 100 + 100),
    );
    const quoteBatches = await Promise.all(
      batches.map(async (batch) => {
        const url = new URL('https://api.coingecko.com/api/v3/simple/price');
        url.searchParams.set('ids', batch.join(','));
        url.searchParams.set('vs_currencies', 'eur');
        const fallbackResponse = await fetch(url, { signal: AbortSignal.timeout(15000) });
        if (!fallbackResponse.ok)
          throw new Error(`Market data provider returned ${fallbackResponse.status}`);
        return (await fallbackResponse.json()) as Record<string, { eur?: number }>;
      }),
    );
    for (const data of quoteBatches) {
      for (const [symbol, id] of idsBySymbol) {
        const quote = data[id]?.eur;
        if (typeof quote === 'number' && Number.isFinite(quote)) prices.set(symbol, quote);
      }
    }
    return prices;
  }

  async getEurQuoteAt(symbol: string, date: string): Promise<HistoricalEurQuote> {
    const normalizedSymbol = symbol.trim().toUpperCase();
    if (!/^[A-Z0-9]{2,12}$/.test(normalizedSymbol) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new Error('Invalid asset symbol or quote date');
    }
    const parsedDate = new Date(`${date}T00:00:00.000Z`);
    if (!Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== date) {
      throw new Error('Invalid quote date');
    }
    const today = new Date().toISOString().slice(0, 10);
    if (date > today) throw new Error('Future quote dates are not supported');
    const cacheKey = `${normalizedSymbol}:${date}`;
    const cachedQuote = this.quoteCache.get(cacheKey);
    if (cachedQuote && cachedQuote.expiresAt > Date.now()) return cachedQuote.quote;

    if (date === today) {
      const current = await this.getEurQuotes([normalizedSymbol]);
      const price = current.get(normalizedSymbol);
      if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
        throw new Error(`No current EUR quote for ${normalizedSymbol}`);
      }
      return this.cacheQuote(cacheKey, {
        price,
        quotedAt: new Date().toISOString(),
        source: 'coingecko-spot',
      });
    }

    const catalog = await this.catalog.findOne({ where: { key: 'coingecko-coin-catalog-v3' } });
    let coinId = catalog?.value.find(
      (coin) => coin.symbol === normalizedSymbol && typeof coin.id === 'string',
    )?.id;
    if (!coinId) {
      const response = await fetch(
        'https://api.coingecko.com/api/v3/coins/list?include_platform=false',
        { signal: AbortSignal.timeout(10000) },
      );
      if (!response.ok) throw new Error(`CoinGecko coin list returned ${response.status}`);
      const coins = (await response.json()) as { id: string; symbol: string }[];
      coinId = coins.find((coin) => coin.symbol?.toUpperCase() === normalizedSymbol)?.id;
    }
    if (!coinId) throw new Error(`CoinGecko has no coin ID for ${normalizedSymbol}`);
    const cachedCoin = catalog?.value.find((coin) => coin.symbol === normalizedSymbol);
    if (catalog && cachedCoin && !cachedCoin.id) {
      cachedCoin.id = coinId;
      await this.catalog.save(catalog);
    }

    const url = new URL(
      `https://api.coingecko.com/api/v3/coins/${encodeURIComponent(coinId)}/history`,
    );
    const [year, month, day] = date.split('-');
    url.searchParams.set('date', `${day}-${month}-${year}`);
    url.searchParams.set('localization', 'false');
    const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`CoinGecko historical quote returned ${response.status}`);
    const data = (await response.json()) as {
      market_data?: { current_price?: { eur?: number } };
    };
    const price = data.market_data?.current_price?.eur;
    if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) {
      throw new Error(`No historical EUR quote for ${normalizedSymbol} on ${date}`);
    }
    return this.cacheQuote(cacheKey, {
      price,
      quotedAt: `${date}T00:00:00.000Z`,
      source: 'coingecko-daily',
    });
  }

  private cacheQuote(key: string, quote: HistoricalEurQuote) {
    this.quoteCache.set(key, { quote, expiresAt: Date.now() + 5 * 60 * 1000 });
    return quote;
  }
}
