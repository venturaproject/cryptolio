const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  SendOperationEmail,
} = require('../../dist/modules/operations/application/send-operation-email');
const { OperationsError } = require('../../dist/modules/operations/application/operations.error');
const {
  BrandedOperationEmailTemplate,
} = require('../../dist/modules/operations/infrastructure/email/branded-operation-email-template');
const {
  OperationPdfService,
} = require('../../dist/modules/operations/application/operation-pdf-service');
const {
  OperationAuthorization,
} = require('../../dist/modules/operations/application/operation-authorization');

const operation = {
  id: 'operation-1',
  ownerId: 'owner-1',
  type: 'buy',
  symbol: 'BTC',
  date: '2026-01-02',
  quantity: '2',
  unitPriceEur: '100',
  feeEur: '1',
  notes: '<private note>',
};

function createService({ failQueue = false } = {}) {
  const queued = [];
  const generated = [];
  const repository = {
    findOperation: async () => operation,
    findUserEmail: async () => 'owner@example.test',
    findType: async () => ({ name: 'Buy', effect: 'BUY' }),
  };
  const queue = {
    enqueue: async (email, context) => {
      if (failQueue) throw new Error('Outbox unavailable');
      queued.push({ email, context });
    },
  };
  const pdfGenerator = {
    generate: async (input) => {
      generated.push(input);
      return Buffer.from('%PDF-1.4 generated-from-operation');
    },
  };
  const pdfService = new OperationPdfService(repository, pdfGenerator);
  return {
    service: new SendOperationEmail(
      repository,
      queue,
      new BrandedOperationEmailTemplate(),
      pdfService,
      new OperationAuthorization(),
    ),
    queued,
    generated,
    pdfGenerator,
  };
}

test('queues an operation summary for its owner with escaped HTML', async () => {
  const { service, queued } = createService();
  assert.deepEqual(await service.execute({ id: 'owner-1', isAdmin: false }, 'operation-1'), {
    queued: true,
  });
  assert.equal(queued[0].email.to, 'owner@example.test');
  assert.equal(queued[0].context.aggregateId, 'operation-1');
  assert.equal(queued[0].context.ownerId, 'owner-1');
  assert.match(queued[0].email.html, /Cryptolio/);
  assert.match(queued[0].email.html, /&lt;private note&gt;/);
  assert.match(queued[0].email.text, /Importe total: 201,00/);
});

test('allows an owner to choose another valid email address', async () => {
  const { service, queued } = createService();
  await service.execute({ id: 'owner-1', isAdmin: false }, 'operation-1', 'copy@example.test');
  assert.equal(queued[0].email.to, 'copy@example.test');
});

test('generates the operation PDF on the backend and queues those bytes', async () => {
  const { service, queued, generated } = createService();
  await service.execute({ id: 'owner-1', isAdmin: false }, 'operation-1', undefined, true, 'en');
  assert.equal(queued[0].email.attachments.length, 1);
  assert.equal(queued[0].email.attachments[0].contentType, 'application/pdf');
  assert.deepEqual(
    queued[0].email.attachments[0].content,
    Buffer.from('%PDF-1.4 generated-from-operation'),
  );
  assert.equal(generated[0].operation.id, 'operation-1');
  assert.equal(generated[0].language, 'en');
});

test('rejects generated PDFs above the application limit', async () => {
  const { service, pdfGenerator } = createService();
  pdfGenerator.generate = async () => Buffer.alloc(250 * 1024 + 1);
  await assert.rejects(
    service.execute({ id: 'owner-1', isAdmin: false }, 'operation-1', undefined, true),
    (error) => error instanceof OperationsError && error.code === 'OPERATION_EMAIL_PDF_TOO_LARGE',
  );
});

test('does not disclose another owner’s operation', async () => {
  const { service } = createService();
  await assert.rejects(
    service.execute({ id: 'other-user', isAdmin: false }, 'operation-1'),
    (error) => error instanceof OperationsError && error.statusCode === 404,
  );
});

test('rejects invalid recipients and reports outbox failures as unavailable', async () => {
  const { service } = createService();
  await assert.rejects(
    service.execute({ id: 'owner-1', isAdmin: false }, 'operation-1', 'bad-address'),
    (error) =>
      error instanceof OperationsError && error.code === 'OPERATION_EMAIL_RECIPIENT_INVALID',
  );
  const unavailable = createService({ failQueue: true }).service;
  await assert.rejects(
    unavailable.execute({ id: 'owner-1', isAdmin: false }, 'operation-1'),
    (error) => error instanceof OperationsError && error.statusCode === 503,
  );
});
