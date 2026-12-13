import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

@Entity('asset_quote_history')
@Index('asset_quote_history_symbol_captured_at_idx', ['symbol', 'capturedAt'])
export class AssetQuoteHistory {
  @PrimaryColumn({ type: 'varchar', length: 12 })
  symbol!: string;

  @PrimaryColumn({ name: 'captured_at', type: 'timestamptz' })
  capturedAt!: Date;

  @Column({ name: 'price_eur', type: 'numeric', precision: 24, scale: 10 })
  priceEur!: string;
}
