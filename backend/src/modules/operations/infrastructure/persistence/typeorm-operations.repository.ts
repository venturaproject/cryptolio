import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomBytes } from 'node:crypto';
import { In, Repository } from 'typeorm';
import { AssetPreference } from '../../../asset-preference.entity';
import { Operation } from '../../../operation.entity';
import { OperationType } from '../../../operation-type.entity';
import { AppUser } from '../../../user.entity';
import type {
  AssistantOperationRecord,
  OperationRecord,
  OperationTypeRecord,
} from '../../application/ports/operations.repository';
import type { OperationsRepository } from '../../application/ports/operations.repository';
import type { OperationAuditContext } from '../../application/ports/operations.repository';
import { appendUserAuditEvent } from '../../../shared/infrastructure/append-user-audit-event';

const toOperationRecord = (record: Operation): OperationRecord => ({
  id: record.id,
  type: record.type,
  ownerId: record.ownerId,
  symbol: record.symbol,
  date: record.date,
  quantity: record.quantity,
  unitPriceEur: record.unitPriceEur,
  priceQuotedAt: record.priceQuotedAt,
  priceQuoteSource: record.priceQuoteSource,
  feeEur: record.feeEur,
  notes: record.notes,
  createdAt: record.createdAt,
});

const toOperationTypeRecord = (record: OperationType): OperationTypeRecord => ({
  code: record.code,
  name: record.name,
  effect: record.effect,
  color: record.color,
  ownerId: record.ownerId,
  isDefault: record.isDefault,
});

@Injectable()
export class TypeOrmOperationsRepository implements OperationsRepository {
  constructor(
    @InjectRepository(Operation) private readonly operations: Repository<Operation>,
    @InjectRepository(OperationType) private readonly types: Repository<OperationType>,
    @InjectRepository(AssetPreference)
    private readonly preferences: Repository<AssetPreference>,
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
  ) {}

  async findOperations(ownerId: string, includeAllOwners: boolean) {
    const records = await this.operations.find({
      where: includeAllOwners ? {} : { ownerId },
      order: { date: 'DESC', createdAt: 'DESC' },
    });
    return records.map(toOperationRecord);
  }

  async findRecentOperationsForAssistant(
    ownerId: string,
    symbol: string | undefined,
    limit: number,
  ): Promise<AssistantOperationRecord[]> {
    const records = await this.operations.find({
      select: {
        type: true,
        symbol: true,
        date: true,
        quantity: true,
        unitPriceEur: true,
        feeEur: true,
      },
      where: { ownerId, ...(symbol ? { symbol } : {}) },
      order: { date: 'DESC', createdAt: 'DESC' },
      take: Math.max(1, Math.min(20, limit)),
    });
    return records.map(({ type, symbol: assetSymbol, date, quantity, unitPriceEur, feeEur }) => ({
      type,
      symbol: assetSymbol,
      date,
      quantity,
      unitPriceEur,
      feeEur,
    }));
  }

  async findOperation(id: string) {
    const record = await this.operations.findOne({ where: { id } });
    return record ? toOperationRecord(record) : null;
  }

  async findUserEmail(userId: string) {
    const user = await this.users.findOne({ where: { id: userId }, select: { email: true } });
    return user?.email ?? null;
  }

  async saveOperation(operation: Partial<OperationRecord>, audit: OperationAuditContext) {
    return this.operations.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Operation);
      const saved = await repository.save(repository.create(operation));
      if (saved.ownerId) {
        await appendUserAuditEvent(manager, {
          subjectUserId: saved.ownerId,
          actorUserId: audit.actorUserId,
          action: audit.action,
          resourceType: 'operation',
          resourceId: saved.id,
          details: { symbol: saved.symbol, type: saved.type, date: saved.date },
        });
      }
      return toOperationRecord(saved);
    });
  }

  async saveOperations(operations: Partial<OperationRecord>[], audit: OperationAuditContext) {
    if (!operations.length) return [];
    return this.operations.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Operation);
      const saved = await repository.save(
        operations.map((operation) => repository.create(operation)),
      );
      for (const operation of saved) {
        if (!operation.ownerId) continue;
        // All rows for an imported portfolio are chained in this transaction.
        // eslint-disable-next-line no-await-in-loop
        await appendUserAuditEvent(manager, {
          subjectUserId: operation.ownerId,
          actorUserId: audit.actorUserId,
          action: audit.action,
          resourceType: 'operation',
          resourceId: operation.id,
          details: { symbol: operation.symbol, type: operation.type, date: operation.date },
        });
      }
      return saved.map(toOperationRecord);
    });
  }

  async deleteOperation(id: string, actorUserId: string) {
    return this.operations.manager.transaction(async (manager) => {
      const repository = manager.getRepository(Operation);
      const operation = await repository.findOne({ where: { id } });
      if (!operation) return false;
      const result = await repository.delete(id);
      if ((result.affected ?? 0) > 0 && operation.ownerId) {
        await appendUserAuditEvent(manager, {
          subjectUserId: operation.ownerId,
          actorUserId,
          action: 'operation.deleted',
          resourceType: 'operation',
          resourceId: operation.id,
          details: { symbol: operation.symbol, type: operation.type, date: operation.date },
        });
      }
      return (result.affected ?? 0) > 0;
    });
  }

  async findTypes(ownerId: string, includeAllOwners: boolean) {
    const records = await this.types.find({
      where: includeAllOwners ? {} : { ownerId },
      order: { name: 'ASC' },
    });
    return records.map(toOperationTypeRecord);
  }

  async findType(code: string) {
    const record = await this.types.findOne({ where: { code } });
    return record ? toOperationTypeRecord(record) : null;
  }

  async saveType(type: Partial<OperationTypeRecord>) {
    const entity = this.types.create({
      ...type,
      code: type.code ?? randomBytes(5).toString('hex'),
    });
    return toOperationTypeRecord(await this.types.save(entity));
  }

  async findPreferences(ownerId: string) {
    const records = await this.preferences.find({ where: { ownerId } });
    return records.map(({ symbol, decimals }) => ({ symbol, decimals }));
  }

  replacePreferences(ownerId: string, settings: Array<[string, number]>) {
    return this.preferences.manager.transaction(async (manager) => {
      const repository = manager.getRepository(AssetPreference);
      await repository.delete({ ownerId });
      const records = settings.map(([symbol, decimals]) =>
        repository.create({
          code: randomBytes(5).toString('hex'),
          ownerId,
          symbol,
          decimals,
        }),
      );
      const saved = await repository.save(records);
      return saved.map(({ symbol, decimals }) => ({ symbol, decimals }));
    });
  }

  async allowedDecimals(ownerId: string | null, symbol: string) {
    if (!ownerId) return 0;
    const records = await this.preferences.find({
      where: { ownerId, symbol: In([symbol, '*']) },
    });
    return (
      records.find((record) => record.symbol === symbol)?.decimals ??
      records.find((record) => record.symbol === '*')?.decimals ??
      0
    );
  }
}
