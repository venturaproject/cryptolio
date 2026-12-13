import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';
import { AssetQuoteHistory } from '../../../asset-quote-history.entity';

const HISTORY_RETENTION_DAYS = 30;

@Injectable()
export class QuoteHistoryCleanupScheduler {
  private readonly logger = new Logger(QuoteHistoryCleanupScheduler.name);

  constructor(
    @InjectRepository(AssetQuoteHistory)
    private readonly history: Repository<AssetQuoteHistory>,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async removeExpiredHistory() {
    try {
      const cutoff = new Date(Date.now() - HISTORY_RETENTION_DAYS * 24 * 60 * 60 * 1000);
      await this.history.delete({ capturedAt: LessThan(cutoff) });
    } catch (error) {
      this.logger.error(
        'Could not clean expired quote history.',
        error instanceof Error ? error.stack : undefined,
      );
    }
  }
}
