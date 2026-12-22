const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  TypeOrmEmailDeliveryQueue,
} = require('../../dist/modules/notifications/infrastructure/outbox/typeorm-email-delivery-queue');

test('persists outgoing email and attachment data in the shared Outbox', async () => {
  let inserted;
  const queue = new TypeOrmEmailDeliveryQueue({
    transaction: async (run) =>
      run({
        getRepository: () => ({
          insert: async (message) => {
            inserted = message;
          },
        }),
      }),
  });
  const pdf = Buffer.from('%PDF-test');

  await queue.enqueue(
    {
      to: 'recipient@example.test',
      subject: 'Operation summary',
      text: 'Summary',
      html: '<p>Summary</p>',
      attachments: [{ filename: 'operation.pdf', contentType: 'application/pdf', content: pdf }],
    },
    { aggregateId: 'operation-1', ownerId: 'owner-1' },
  );

  assert.equal(inserted.eventName, 'EmailDeliveryRequested');
  assert.equal(inserted.eventVersion, 1);
  assert.equal(inserted.aggregateId, 'operation-1');
  assert.equal(inserted.ownerId, 'owner-1');
  assert.equal(inserted.payload.to, 'recipient@example.test');
  assert.equal(inserted.payload.attachments[0].contentBase64, pdf.toString('base64'));
});
