const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  PdfKitOperationPdfGenerator,
} = require('../../dist/modules/operations/infrastructure/pdf/pdfkit-operation-pdf-generator');
const {
  GenerateOperationPdf,
} = require('../../dist/modules/operations/application/generate-operation-pdf');
const {
  OperationPdfService,
} = require('../../dist/modules/operations/application/operation-pdf-service');
const {
  OperationAuthorization,
} = require('../../dist/modules/operations/application/operation-authorization');
const { OperationsError } = require('../../dist/modules/operations/application/operations.error');

const operation = {
  id: 'operation-1',
  ownerId: 'owner-1',
  type: 'buy',
  symbol: 'BTC',
  date: '2026-01-02',
  quantity: '2',
  unitPriceEur: '100',
  feeEur: '1',
  notes: 'Recorded note',
};

test('generates a valid server-side PDF from operation data', async () => {
  const pdf = await new PdfKitOperationPdfGenerator().generate({
    operation,
    operationTypeName: 'Buy',
    effect: 'BUY',
    language: 'en',
  });
  assert.equal(pdf.subarray(0, 5).toString('ascii'), '%PDF-');
  assert.ok(pdf.length > 500);
});

test('authorizes PDF queries before calling the generator', async () => {
  let generated = false;
  const repository = {
    findOperation: async () => operation,
    findType: async () => ({ name: 'Buy', effect: 'BUY' }),
  };
  const pdfService = new OperationPdfService(repository, {
    generate: async () => {
      generated = true;
      return Buffer.from('%PDF-test');
    },
  });
  const useCase = new GenerateOperationPdf(repository, pdfService, new OperationAuthorization());

  await assert.rejects(
    useCase.execute({ id: 'other-user', isAdmin: false }, operation.id, 'en'),
    (error) => error instanceof OperationsError && error.statusCode === 404,
  );
  await assert.rejects(
    useCase.execute({ id: 'admin-user', isAdmin: true }, operation.id, 'en'),
    (error) => error instanceof OperationsError && error.statusCode === 404,
  );
  assert.equal(generated, false);
  assert.deepEqual(
    await useCase.execute({ id: 'owner-1', isAdmin: false }, operation.id, 'en'),
    Buffer.from('%PDF-test'),
  );
  assert.equal(generated, true);
});
