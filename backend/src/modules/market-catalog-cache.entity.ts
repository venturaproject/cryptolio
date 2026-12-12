import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('market_catalog_cache')
export class MarketCatalogCache {
  @PrimaryColumn({ length: 40 }) key!: string;
  @Column({ type: 'jsonb' }) value!: {
    id?: string;
    symbol: string;
    name: string;
    imageUrl: string | null;
  }[];
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt!: Date;
}
