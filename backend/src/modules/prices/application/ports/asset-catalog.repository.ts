export const ASSET_CATALOG_REPOSITORY = Symbol('ASSET_CATALOG_REPOSITORY');

export type CatalogAsset = {
  id?: string;
  symbol: string;
  name: string;
  imageUrl: string | null;
};

export interface AssetCatalogRepository {
  findCatalog(): Promise<{ coins: CatalogAsset[]; updatedAt: Date } | null>;
  saveCatalog(coins: CatalogAsset[]): Promise<{ coins: CatalogAsset[]; updatedAt: Date }>;
}
