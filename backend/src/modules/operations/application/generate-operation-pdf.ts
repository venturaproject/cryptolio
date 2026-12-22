import type { OperationsRepository } from './ports/operations.repository';
import type { OperationsActor } from './operations.use-cases';
import type { OperationPdfService } from './operation-pdf-service';
import type { OperationAuthorization } from './operation-authorization';

export class GenerateOperationPdf {
  constructor(
    private readonly repository: OperationsRepository,
    private readonly pdfService: OperationPdfService,
    private readonly authorization: OperationAuthorization,
  ) {}

  async execute(actor: OperationsActor, operationId: string, language: 'es' | 'en') {
    const operation = await this.repository.findOperation(operationId);
    this.authorization.assertCan(actor, operation, 'downloadPdf');
    return this.pdfService.generate(operation, language);
  }
}
