import type { AssetQuoteRepository } from '../ports/asset-quote.repository';
import type { MarketDataProvider } from '../ports/market-data.provider';
import { AssetQuotesRefreshedEvent } from '../events/asset-quotes-refreshed.event';

const DEFAULT_SYMBOLS = ['BTC', 'ETH', 'DOGE', 'SOL', 'ADA'];

export class RefreshAssetQuotes {
  private running = false;

  constructor(
    private readonly quotes: AssetQuoteRepository,
    private readonly market: MarketDataProvider,
  ) {}

  async execute(input?: string[]): Promise<boolean> {
    if (this.running) return false;
    this.running = true;
    try {
      const requested = input?.length
        ? input
        : [...DEFAULT_SYMBOLS, ...(await this.quotes.listSymbols())];
      const symbols = [
        ...new Set(
          requested
            .map((symbol) => symbol.trim().toUpperCase())
            .filter((symbol) => /^[A-Z0-9]{2,12}$/.test(symbol)),
        ),
      ].slice(0, 200);
      if (!symbols.length) return true;
      const values = await this.market.getEurQuotes(symbols);
      await this.quotes.saveMany(
        symbols.flatMap((symbol) => {
          const priceEur = values.get(symbol);
          return priceEur !== undefined && Number.isFinite(priceEur) && priceEur > 0
            ? [{ symbol, priceEur }]
            : [];
        }),
        new AssetQuotesRefreshedEvent(symbols),
      );
      return true;
    } finally {
      this.running = false;
    }
  }
}
