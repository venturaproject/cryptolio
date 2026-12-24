import type { OperationsActor } from './operations.use-cases';

export class ListOperationsQuery {
  constructor(readonly actor: OperationsActor) {}
}

export class ListAssistantOperationsQuery {
  constructor(
    readonly actor: OperationsActor,
    readonly input: { symbol?: string; limit: number },
  ) {}
}

export class GenerateOperationPdfQuery {
  constructor(
    readonly actor: OperationsActor,
    readonly operationId: string,
    readonly language: 'es' | 'en',
  ) {}
}

export class PreviewPurchaseImportQuery {
  constructor(
    readonly actor: OperationsActor,
    readonly csv: string,
  ) {}
}

export class ListOperationTypesQuery {
  constructor(readonly actor: OperationsActor) {}
}

export class GetAssetPreferencesQuery {
  constructor(readonly actor: OperationsActor) {}
}

export class SaveAssetPreferencesCommand {
  constructor(
    readonly actor: OperationsActor,
    readonly settings: Record<string, unknown>,
  ) {}
}

export class CreateOperationTypeCommand {
  constructor(
    readonly actor: OperationsActor,
    readonly input: { name: string; effect: 'BUY' | 'SELL'; color?: string | null },
  ) {}
}

export class UpdateOperationTypeCommand {
  constructor(
    readonly actor: OperationsActor,
    readonly code: string,
    readonly input: { name: string; effect: 'BUY' | 'SELL'; color?: string | null },
  ) {}
}

export class CreateOperationCommand {
  constructor(
    readonly actor: OperationsActor,
    readonly input: {
      type: string;
      symbol: string;
      date: string;
      quantity: string;
      feeEur?: string;
      notes?: string;
    },
  ) {}
}

export class ImportPurchasesCommand {
  constructor(
    readonly actor: OperationsActor,
    readonly csv: string,
    readonly includePotentialDuplicates: boolean,
  ) {}
}

export class UpdateOperationCommand {
  constructor(
    readonly actor: OperationsActor,
    readonly id: string,
    readonly input: {
      type?: string;
      quantity?: string;
      feeEur?: string;
      notes?: string;
    },
  ) {}
}

export class DeleteOperationCommand {
  constructor(
    readonly actor: OperationsActor,
    readonly id: string,
  ) {}
}
