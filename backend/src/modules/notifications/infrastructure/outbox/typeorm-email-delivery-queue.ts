import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import type { EmailDeliveryQueue } from '../../application/ports/email-delivery-queue';
import type { OutgoingEmail } from '../../application/ports/email-sender';
import { OutboxMessage } from '../../../shared/infrastructure/outbox-message.entity';

@Injectable()
export class TypeOrmEmailDeliveryQueue implements EmailDeliveryQueue {
  constructor(private readonly dataSource: DataSource) {}

  async enqueue(email: OutgoingEmail, context: { aggregateId: string; ownerId: string | null }) {
    const attachments = email.attachments?.map((attachment) => ({
      filename: attachment.filename,
      contentType: attachment.contentType,
      contentBase64: Buffer.from(attachment.content).toString('base64'),
    }));
    await this.dataSource.transaction(async (manager) => {
      await manager.getRepository(OutboxMessage).insert({
        eventId: randomUUID(),
        eventName: 'EmailDeliveryRequested',
        eventVersion: 1,
        aggregateId: context.aggregateId,
        ownerId: context.ownerId,
        occurredAt: new Date(),
        payload: {
          to: email.to,
          subject: email.subject,
          text: email.text,
          html: email.html,
          ...(attachments?.length ? { attachments } : {}),
        },
      });
    });
  }
}
