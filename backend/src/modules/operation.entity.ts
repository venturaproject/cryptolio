import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

@Entity('operations')
export class Operation {
  @PrimaryGeneratedColumn('uuid') id!: string;
  @Column({ type: 'varchar', length: 10 }) type!: string;
  @Column({ name: 'owner_id', type: 'uuid', nullable: true }) ownerId!: string | null;
  @Column({ type: 'varchar', length: 12 }) symbol!: string;
  @Column({ type: 'date' }) date!: string;
  @Column({ type: 'numeric', precision: 24, scale: 10 }) quantity!: string;
  @Column({ name: 'unit_price_eur', type: 'numeric', precision: 24, scale: 12 })
  unitPriceEur!: string;
  @Column({ name: 'price_quoted_at', type: 'timestamptz', nullable: true })
  priceQuotedAt!: Date | null;
  @Column({ name: 'price_quote_source', type: 'varchar', length: 32, nullable: true })
  priceQuoteSource!: string | null;
  @Column({ name: 'fee_eur', type: 'numeric', precision: 18, scale: 6, default: 0 })
  feeEur!: string;
  @Column({ type: 'text', default: '' }) notes!: string;
  @CreateDateColumn({ name: 'created_at' }) createdAt!: Date;
}
