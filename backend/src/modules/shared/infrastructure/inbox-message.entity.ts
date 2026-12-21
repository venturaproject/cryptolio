import { Column, Entity, PrimaryColumn } from 'typeorm';

@Entity('event_inbox')
export class InboxMessage {
  @PrimaryColumn({ name: 'consumer_name', type: 'varchar', length: 120 })
  consumerName!: string;
  @PrimaryColumn({ name: 'event_id', type: 'uuid' }) eventId!: string;
  @Column({ name: 'processed_at', type: 'timestamptz', default: () => 'now()' })
  processedAt!: Date;
}
