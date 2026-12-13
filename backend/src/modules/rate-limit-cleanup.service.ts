import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DataSource } from 'typeorm';

@Injectable()
export class RateLimitCleanupService {
  private readonly logger = new Logger(RateLimitCleanupService.name);

  constructor(private readonly dataSource: DataSource) {}

  @Cron(CronExpression.EVERY_10_MINUTES)
  async removeExpiredBuckets() {
    try {
      await this.dataSource.query(
        `DELETE FROM rate_limit_buckets
         WHERE bucket_key IN (
           SELECT bucket_key
           FROM rate_limit_buckets
           WHERE expires_at <= now()
             AND (blocked_until IS NULL OR blocked_until <= now())
           ORDER BY expires_at
           LIMIT 1000
         )`,
      );
    } catch (error) {
      this.logger.error(
        'Could not clean expired rate-limit records.',
        error instanceof Error ? error.stack : undefined,
      );
    }
  }
}
