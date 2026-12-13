import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { MarketCatalogCache } from '../../../market-catalog-cache.entity';
import type {
  AssetCatalogRepository,
  CatalogAsset,
} from '../../application/ports/asset-catalog.repository';

@Injectable()
export class TypeOrmAssetCatalogRepository implements AssetCatalogRepository {
  constructor(
    @InjectRepository(MarketCatalogCache)
    private readonly catalogs: Repository<MarketCatalogCache>,
  ) {}

  async findCatalog() {
    const cached = await this.catalogs.findOne({
      where: { key: 'coingecko-coin-catalog-v3' },
    });
    return cached ? { coins: cached.value, updatedAt: cached.updatedAt } : null;
  }

  async saveCatalog(coins: CatalogAsset[]) {
    const saved = await this.catalogs.save(
      this.catalogs.create({ key: 'coingecko-coin-catalog-v3', value: coins }),
    );
    return { coins: saved.value, updatedAt: saved.updatedAt };
  }
}
