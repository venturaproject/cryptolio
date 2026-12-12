import { Column, Entity, PrimaryColumn, Unique } from 'typeorm';

@Entity('operation_types')
@Unique(['ownerId', 'name'])
export class OperationType {
  @PrimaryColumn({ type: 'varchar', length: 40 }) code!: string;
  @Column({ length: 80 }) name!: string;
  @Column({ type: 'varchar', length: 4 }) effect!: 'BUY' | 'SELL';
  @Column({ type: 'varchar', length: 7, nullable: true }) color!: string | null;
  @Column({ name: 'owner_id', type: 'uuid', nullable: true }) ownerId!: string | null;
  @Column({ name: 'is_default', type: 'boolean', default: false }) isDefault!: boolean;
}
