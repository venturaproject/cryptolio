import { Column, Entity, Index, PrimaryColumn } from 'typeorm';

@Entity('rate_limit_buckets')
@Index('rate_limit_buckets_expires_at_idx', ['expiresAt'])
export class RateLimitBucket {
  @PrimaryColumn({ name: 'bucket_key', type: 'varchar', length: 64 })
  bucketKey!: string;

  @Column({ name: 'total_hits', type: 'integer' })
  totalHits!: number;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt!: Date;

  @Column({ name: 'blocked_until', type: 'timestamptz', nullable: true })
  blockedUntil!: Date | null;

  @Column({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
