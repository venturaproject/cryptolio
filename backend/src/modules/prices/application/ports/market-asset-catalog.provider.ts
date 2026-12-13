import type { CatalogAsset } from './asset-catalog.repository';

export const MARKET_ASSET_CATALOG_PROVIDER = Symbol('MARKET_ASSET_CATALOG_PROVIDER');

export interface MarketAssetCatalogProvider {
  fetchCatalog(): Promise<CatalogAsset[]>;
}
