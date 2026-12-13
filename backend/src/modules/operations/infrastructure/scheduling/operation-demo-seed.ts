import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Operation } from '../../../operation.entity';

const dateString = (date: Date) => date.toISOString().slice(0, 10);

@Injectable()
export class OperationDemoSeed implements OnModuleInit {
  constructor(@InjectRepository(Operation) private readonly operations: Repository<Operation>) {}

  async onModuleInit() {
    if (process.env.NODE_ENV === 'production' || (await this.operations.count())) return;
    const today = new Date();
    const firstDate = new Date(today);
    firstDate.setMonth(firstDate.getMonth() - 3);
    const secondDate = new Date(today);
    secondDate.setMonth(secondDate.getMonth() - 1);
    await this.operations.save([
      {
        type: 'BUY',
        ownerId: null,
        symbol: 'DOGE',
        date: dateString(firstDate),
        quantity: '2500',
        unitPriceEur: '0.082500',
        feeEur: '1.50',
        notes: 'Demo · compra inicial',
      },
      {
        type: 'BUY',
        ownerId: null,
        symbol: 'DOGE',
        date: dateString(secondDate),
        quantity: '1800',
        unitPriceEur: '0.115000',
        feeEur: '1.00',
        notes: 'Demo · compra periódica',
      },
    ]);
  }
}
