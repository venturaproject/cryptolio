import type { AssetQuoteRepository } from '../ports/asset-quote.repository';

export class GetAssetQuotes {
  constructor(private readonly quotes: AssetQuoteRepository) {}

  async execute(input: string[]) {
    const symbols = [
      ...new Set(
        input
          .map((symbol) => symbol.trim().toUpperCase())
          .filter((symbol) => /^[A-Z0-9]{2,12}$/.test(symbol)),
      ),
    ].slice(0, 200);
    if (!symbols.length)
      return { currency: 'EUR', prices: {}, updatedAt: null, unavailable: false };
    const rows = await this.quotes.findBySymbols(symbols);
    const latest = rows.reduce<Date | null>(
      (date, row) => (!date || row.updatedAt > date ? row.updatedAt : date),
      null,
    );
    return {
      currency: 'EUR',
      prices: Object.fromEntries(rows.map((quote) => [quote.symbol, quote.priceEur])),
      updatedAt: latest?.toISOString() ?? null,
      unavailable: rows.length < symbols.length || rows.some((quote) => quote.priceEur == null),
    };
  }
}
