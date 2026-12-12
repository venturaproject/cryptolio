import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('asset_quotes')
export class AssetQuote {
  @PrimaryColumn({ type: 'varchar', length: 12 }) symbol!: string;
  @Column({ name: 'price_eur', type: 'numeric', precision: 24, scale: 10, nullable: true })
  priceEur!: string | null;
  @UpdateDateColumn({ name: 'updated_at' }) updatedAt!: Date;
}
