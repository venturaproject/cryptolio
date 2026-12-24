export const OPERATIONS_REPOSITORY = Symbol('OPERATIONS_REPOSITORY');

export interface OperationRecord {
  id: string;
  type: string;
  ownerId: string | null;
  symbol: string;
  date: string;
  quantity: string;
  unitPriceEur: string;
  priceQuotedAt: Date | null;
  priceQuoteSource: string | null;
  feeEur: string;
  notes: string;
  createdAt: Date;
}

export type AssistantOperationRecord = Pick<
  OperationRecord,
  'type' | 'symbol' | 'date' | 'quantity' | 'unitPriceEur' | 'feeEur'
>;

export interface OperationTypeRecord {
  code: string;
  name: string;
  effect: 'BUY' | 'SELL';
  color: string | null;
  ownerId: string | null;
  isDefault: boolean;
}

export interface OperationPreferences {
  symbol: string;
  decimals: number;
}

export type OperationAuditContext = {
  actorUserId: string;
  action: 'operation.created' | 'operation.updated' | 'operation.imported';
};

export interface OperationsRepository {
  findOperations(ownerId: string, includeAllOwners: boolean): Promise<OperationRecord[]>;
  findRecentOperationsForAssistant(
    ownerId: string,
    symbol: string | undefined,
    limit: number,
  ): Promise<AssistantOperationRecord[]>;
  findOperation(id: string): Promise<OperationRecord | null>;
  findUserEmail(userId: string): Promise<string | null>;
  saveOperation(
    operation: Partial<OperationRecord>,
    audit: OperationAuditContext,
  ): Promise<OperationRecord>;
  saveOperations(
    operations: Partial<OperationRecord>[],
    audit: OperationAuditContext,
  ): Promise<OperationRecord[]>;
  deleteOperation(id: string, actorUserId: string): Promise<boolean>;
  findTypes(ownerId: string, includeAllOwners: boolean): Promise<OperationTypeRecord[]>;
  findType(code: string): Promise<OperationTypeRecord | null>;
  saveType(type: Partial<OperationTypeRecord>): Promise<OperationTypeRecord>;
  findPreferences(ownerId: string): Promise<OperationPreferences[]>;
  replacePreferences(
    ownerId: string,
    settings: Array<[string, number]>,
  ): Promise<OperationPreferences[]>;
  allowedDecimals(ownerId: string | null, symbol: string): Promise<number>;
}
