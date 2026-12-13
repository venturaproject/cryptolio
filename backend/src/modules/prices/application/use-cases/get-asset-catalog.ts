import type { AssetCatalogRepository, CatalogAsset } from '../ports/asset-catalog.repository';
import type { MarketAssetCatalogProvider } from '../ports/market-asset-catalog.provider';

const FRESH_FOR_MS = 24 * 60 * 60 * 1000;
const FALLBACK_CATALOG: CatalogAsset[] = [
  {
    id: 'bitcoin',
    symbol: 'BTC',
    name: 'Bitcoin',
    imageUrl: 'https://www.cryptocompare.com/media/37746251/btc.png',
  },
  {
    id: 'ethereum',
    symbol: 'ETH',
    name: 'Ethereum',
    imageUrl: 'https://www.cryptocompare.com/media/37746238/eth.png',
  },
  {
    id: 'dogecoin',
    symbol: 'DOGE',
    name: 'Dogecoin',
    imageUrl: 'https://www.cryptocompare.com/media/37746339/doge.png',
  },
  { id: 'solana', symbol: 'SOL', name: 'Solana', imageUrl: null },
];

export class GetAssetCatalog {
  constructor(
    private readonly catalogs: AssetCatalogRepository,
    private readonly marketCatalog: MarketAssetCatalogProvider,
  ) {}

  async execute() {
    const cached = await this.catalogs.findCatalog();
    const fresh =
      cached &&
      cached.coins.every((coin) => typeof coin.id === 'string') &&
      Date.now() - cached.updatedAt.getTime() < FRESH_FOR_MS;
    if (fresh && cached) return { coins: cached.coins, updatedAt: cached.updatedAt };

    try {
      const coins = await this.marketCatalog.fetchCatalog();
      if (!coins.length) throw new Error('Empty asset catalog');
      const saved = await this.catalogs.saveCatalog(coins);
      return { coins: saved.coins, updatedAt: saved.updatedAt.toISOString() };
    } catch {
      if (cached) return { coins: cached.coins, updatedAt: cached.updatedAt, stale: true };
      const saved = await this.catalogs.saveCatalog(FALLBACK_CATALOG);
      return { coins: saved.coins, updatedAt: saved.updatedAt.toISOString(), stale: true };
    }
  }
}
