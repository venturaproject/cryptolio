import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Operation } from '../../../operation.entity';
import { OperationType } from '../../../operation-type.entity';
import { AssetQuote } from '../../../asset-quote.entity';
import type { PortfolioReadRepository } from '../../application/ports/portfolio-read.repository';

@Injectable()
export class TypeOrmPortfolioReadRepository implements PortfolioReadRepository {
  constructor(
    @InjectRepository(Operation) private readonly operations: Repository<Operation>,
    @InjectRepository(OperationType) private readonly types: Repository<OperationType>,
    @InjectRepository(AssetQuote) private readonly quotes: Repository<AssetQuote>,
  ) {}

  async findSnapshot(ownerId: string, includeAllOwners: boolean) {
    const [operations, types, quotes] = await Promise.all([
      this.operations.find({
        where: includeAllOwners ? {} : { ownerId },
        order: { date: 'ASC', createdAt: 'ASC' },
      }),
      this.types.find({ where: includeAllOwners ? {} : { ownerId } }),
      this.quotes.find(),
    ]);

    return {
      operations: operations.map(({ id, symbol, type, date, quantity, unitPriceEur, feeEur }) => ({
        id,
        symbol,
        type,
        date,
        quantity,
        unitPriceEur,
        feeEur,
      })),
      types: types.map(({ code, effect }) => ({ code, effect })),
      quotes: quotes.map(({ symbol, priceEur }) => ({ symbol, priceEur })),
    };
  }
}
