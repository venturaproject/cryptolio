import { createHash } from 'node:crypto';
import type { ThrottlerStorage } from '@nestjs/throttler';
import type { DataSource } from 'typeorm';

type StoredRateLimit = {
  total_hits: number;
  time_to_expire: number;
  is_blocked: boolean;
  time_to_block_expire: number;
};

export class PostgresThrottlerStorage implements ThrottlerStorage {
  constructor(private readonly dataSource: DataSource) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<{
    totalHits: number;
    timeToExpire: number;
    isBlocked: boolean;
    timeToBlockExpire: number;
  }> {
    const bucketKey = createHash('sha256').update(`${throttlerName}:${key}`).digest('hex');
    const [record] = (await this.dataSource.query(
      `INSERT INTO rate_limit_buckets AS existing
         (bucket_key, total_hits, expires_at, blocked_until, updated_at)
       VALUES ($1, 1, now() + ($2::double precision * interval '1 millisecond'), NULL, now())
       ON CONFLICT (bucket_key) DO UPDATE SET
         total_hits = CASE
           WHEN existing.blocked_until > now() THEN existing.total_hits
           WHEN existing.expires_at <= now()
             OR (existing.blocked_until IS NOT NULL AND existing.blocked_until <= now())
             THEN 1
           ELSE existing.total_hits + 1
         END,
         expires_at = CASE
           WHEN existing.expires_at <= now()
             THEN now() + ($2::double precision * interval '1 millisecond')
           ELSE existing.expires_at
         END,
         blocked_until = CASE
           WHEN existing.blocked_until > now() THEN existing.blocked_until
           WHEN existing.blocked_until IS NOT NULL AND existing.blocked_until <= now()
             THEN NULL
           WHEN existing.expires_at <= now() THEN NULL
           WHEN existing.total_hits + 1 > $3
             THEN now() + ($4::double precision * interval '1 millisecond')
           ELSE NULL
         END,
         updated_at = now()
       RETURNING total_hits,
         GREATEST(0, CEIL(EXTRACT(EPOCH FROM (expires_at - now()))))::integer AS time_to_expire,
         (blocked_until IS NOT NULL AND blocked_until > now()) AS is_blocked,
         CASE
           WHEN blocked_until > now()
             THEN GREATEST(0, CEIL(EXTRACT(EPOCH FROM (blocked_until - now()))))::integer
           ELSE 0
         END AS time_to_block_expire`,
      [bucketKey, ttl, limit, blockDuration],
    )) as StoredRateLimit[];

    return {
      totalHits: Number(record.total_hits),
      timeToExpire: Number(record.time_to_expire),
      isBlocked: record.is_blocked,
      timeToBlockExpire: Number(record.time_to_block_expire),
    };
  }
}
