import type { OutgoingEmail } from './email-sender';

export const EMAIL_DELIVERY_QUEUE = Symbol('EMAIL_DELIVERY_QUEUE');

export interface EmailDeliveryQueue {
  enqueue(
    email: OutgoingEmail,
    context: { aggregateId: string; ownerId: string | null },
  ): Promise<void>;
}
