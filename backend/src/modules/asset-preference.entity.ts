import { Column, Entity, PrimaryColumn, Unique } from 'typeorm';

@Entity('asset_preferences')
@Unique(['ownerId', 'symbol'])
export class AssetPreference {
  @PrimaryColumn({ type: 'varchar', length: 10 }) code!: string;
  @Column({ name: 'owner_id', type: 'uuid' }) ownerId!: string;
  @Column({ type: 'varchar', length: 12 }) symbol!: string;
  @Column({ type: 'smallint' }) decimals!: number;
}
