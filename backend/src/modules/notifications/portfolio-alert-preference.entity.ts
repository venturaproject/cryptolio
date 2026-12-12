import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('portfolio_alert_preferences')
export class PortfolioAlertPreference {
  @PrimaryColumn({ name: 'owner_id', type: 'uuid' }) ownerId!: string;
  @Column({ name: 'enabled', type: 'boolean', default: true }) enabled!: boolean;
  @Column({ name: 'email_enabled', type: 'boolean', default: false }) emailEnabled!: boolean;
  @Column({ name: 'threshold_percent', type: 'numeric', precision: 8, scale: 3, default: 5 })
  thresholdPercent!: string;
  @Column({ name: 'above_threshold', type: 'boolean', default: false }) aboveThreshold!: boolean;
  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' }) updatedAt!: Date;
}
