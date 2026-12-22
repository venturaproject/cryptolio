import type { OperationRecord } from './operations.repository';

export const OPERATION_PDF_GENERATOR = Symbol('OPERATION_PDF_GENERATOR');

export interface OperationPdfGenerator {
  generate(input: {
    operation: OperationRecord;
    operationTypeName: string;
    effect: 'BUY' | 'SELL';
    language: 'es' | 'en';
  }): Promise<Buffer>;
}
