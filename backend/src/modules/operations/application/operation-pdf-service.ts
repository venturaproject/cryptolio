import type { OperationRecord, OperationsRepository } from './ports/operations.repository';
import type { OperationPdfGenerator } from './ports/operation-pdf-generator';

export type OperationPdfDetails = {
  operationTypeName: string;
  effect: 'BUY' | 'SELL';
};

/**
 * Builds the canonical operation PDF input for every application flow.
 * Authorization and retrieval remain with the calling use case.
 */
export class OperationPdfService {
  constructor(
    private readonly repository: OperationsRepository,
    private readonly generator: OperationPdfGenerator,
  ) {}

  async describe(operation: OperationRecord): Promise<OperationPdfDetails> {
    const type = await this.repository.findType(operation.type);
    return {
      operationTypeName: type?.name ?? operation.type,
      effect: type?.effect ?? (operation.type.toUpperCase() === 'BUY' ? 'BUY' : 'SELL'),
    };
  }

  async generate(operation: OperationRecord, language: 'es' | 'en', details?: OperationPdfDetails) {
    const operationDetails = details ?? (await this.describe(operation));
    return this.generator.generate({
      operation,
      ...operationDetails,
      language,
    });
  }
}
