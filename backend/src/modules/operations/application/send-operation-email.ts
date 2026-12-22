import { OperationsError } from './operations.error';
import type { EmailDeliveryQueue } from '../../notifications/application/ports/email-delivery-queue';
import type { OperationEmailTemplate } from './ports/operation-email-template';
import type { OperationsActor } from './operations.use-cases';
import type { OperationsRepository } from './ports/operations.repository';
import type { OperationPdfService } from './operation-pdf-service';
import type { OperationAuthorization } from './operation-authorization';

export class SendOperationEmail {
  constructor(
    private readonly repository: OperationsRepository,
    private readonly emailDeliveryQueue: EmailDeliveryQueue,
    private readonly template: OperationEmailTemplate,
    private readonly pdfService: OperationPdfService,
    private readonly authorization: OperationAuthorization,
  ) {}

  async execute(
    actor: OperationsActor,
    operationId: string,
    requestedRecipient?: string,
    attachPdf = false,
    language: 'es' | 'en' = 'es',
  ) {
    const operation = await this.repository.findOperation(operationId);
    this.authorization.assertCan(actor, operation, 'sendEmail');

    const defaultRecipient = operation.ownerId
      ? await this.repository.findUserEmail(operation.ownerId)
      : null;
    const recipient = (requestedRecipient ?? defaultRecipient ?? '').trim();
    if (!recipient || recipient.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
      throw new OperationsError('OPERATION_EMAIL_RECIPIENT_INVALID', 400);
    }

    const operationDetails = await this.pdfService.describe(operation);
    let email;
    try {
      email = await this.template.compose({
        operation,
        ...operationDetails,
        language,
        attachPdf,
      });
    } catch {
      throw new OperationsError('OPERATION_EMAIL_COMPOSITION_FAILED', 503);
    }
    if (attachPdf) {
      let pdfContent: Buffer;
      try {
        pdfContent = await this.pdfService.generate(operation, language, operationDetails);
      } catch {
        throw new OperationsError('OPERATION_EMAIL_COMPOSITION_FAILED', 503);
      }
      if (pdfContent.length > 250 * 1024) {
        throw new OperationsError('OPERATION_EMAIL_PDF_TOO_LARGE', 400);
      }
      email.attachments = [
        {
          filename: `cryptolio-${operation.symbol.toLowerCase()}-${operation.date}.pdf`,
          contentType: 'application/pdf',
          content: pdfContent,
        },
      ];
    }

    try {
      await this.emailDeliveryQueue.enqueue(
        { to: recipient, ...email },
        { aggregateId: operation.id, ownerId: operation.ownerId },
      );
    } catch {
      throw new OperationsError('OPERATION_EMAIL_QUEUE_FAILED', 503);
    }
    return { queued: true };
  }
}
