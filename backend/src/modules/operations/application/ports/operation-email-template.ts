import type { OperationRecord } from './operations.repository';

export const OPERATION_EMAIL_TEMPLATE = Symbol('OPERATION_EMAIL_TEMPLATE');

export type OperationEmailContent = {
  subject: string;
  text: string;
  html: string;
  attachments?: Array<{ filename: string; content: Uint8Array; contentType: string }>;
};

export interface OperationEmailTemplate {
  compose(input: {
    operation: OperationRecord;
    operationTypeName: string;
    effect: 'BUY' | 'SELL';
    language: 'es' | 'en';
    attachPdf: boolean;
  }): Promise<OperationEmailContent>;
}
