import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { AssetQuote as AssetQuoteRow } from '../../../asset-quote.entity';
import { AssetQuoteHistory } from '../../../asset-quote-history.entity';
import type { AssetQuoteRepository } from '../../application/ports/asset-quote.repository';
import type { AssetQuote } from '../../domain/asset-quote';

@Injectable()
export class TypeOrmAssetQuoteRepository implements AssetQuoteRepository {
  constructor(
    @InjectRepository(AssetQuoteRow) private readonly rows: Repository<AssetQuoteRow>,
    @InjectRepository(AssetQuoteHistory)
    private readonly history: Repository<AssetQuoteHistory>,
  ) {}

  async findBySymbols(symbols: string[]): Promise<AssetQuote[]> {
    const rows = await this.rows.find({ where: { symbol: In(symbols) } });
    return rows.map((row) => ({
      symbol: row.symbol,
      priceEur: row.priceEur == null ? null : Number(row.priceEur),
      updatedAt: row.updatedAt,
    }));
  }

  listSymbols() {
    return this.rows
      .find({ select: { symbol: true } })
      .then((rows) => rows.map(({ symbol }) => symbol));
  }

  async saveMany(quotes: Array<Pick<AssetQuote, 'symbol' | 'priceEur'>>) {
    if (!quotes.length) return;
    const capturedAt = new Date();
    capturedAt.setUTCMinutes(0, 0, 0);
    await this.rows.save(
      quotes.map(({ symbol, priceEur }) =>
        this.rows.create({ symbol, priceEur: String(priceEur) }),
      ),
    );
    await this.history.upsert(
      quotes.map(({ symbol, priceEur }) => ({
        symbol,
        capturedAt,
        priceEur: String(priceEur),
      })),
      { conflictPaths: ['symbol', 'capturedAt'] },
    );
  }
}
