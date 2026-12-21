import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

@Entity('event_outbox')
@Index('event_outbox_available_idx', ['processedAt', 'failedAt', 'availableAt', 'lockedUntil'])
export class OutboxMessage {
  @PrimaryColumn({ name: 'event_id', type: 'uuid' }) eventId!: string;
  @Column({ name: 'event_name', type: 'varchar', length: 120 }) eventName!: string;
  @Column({ name: 'event_version', type: 'smallint', default: 1 }) eventVersion!: number;
  @Column({ name: 'aggregate_id', type: 'varchar', length: 120 }) aggregateId!: string;
  @Column({ name: 'owner_id', type: 'uuid', nullable: true }) ownerId!: string | null;
  @Column({ name: 'occurred_at', type: 'timestamptz' }) occurredAt!: Date;
  @Column({ type: 'jsonb' }) payload!: Record<string, unknown>;
  @Column({ type: 'integer', default: 0 }) attempts!: number;
  @Column({ name: 'available_at', type: 'timestamptz', default: () => 'now()' })
  availableAt!: Date;
  @Column({ name: 'locked_until', type: 'timestamptz', nullable: true }) lockedUntil!: Date | null;
  @Column({ name: 'processed_at', type: 'timestamptz', nullable: true }) processedAt!: Date | null;
  @Column({ name: 'failed_at', type: 'timestamptz', nullable: true }) failedAt!: Date | null;
  @Column({ name: 'last_error', type: 'varchar', length: 500, nullable: true })
  lastError!: string | null;
}
