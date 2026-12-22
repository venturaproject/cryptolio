const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  OperationAuthorization,
} = require('../../dist/modules/operations/application/operation-authorization');
const { OperationsError } = require('../../dist/modules/operations/application/operations.error');

const operation = { id: 'operation-1', ownerId: 'owner-1' };

test('operation owner can download a PDF and send an email', () => {
  const policy = new OperationAuthorization();
  const owner = { id: 'owner-1', isAdmin: false };

  assert.doesNotThrow(() => policy.assertCan(owner, operation, 'downloadPdf'));
  assert.doesNotThrow(() => policy.assertCan(owner, operation, 'sendEmail'));
});

test('admin can email an operation but cannot download its PDF', () => {
  const policy = new OperationAuthorization();
  const admin = { id: 'admin-1', isAdmin: true };

  assert.throws(
    () => policy.assertCan(admin, operation, 'downloadPdf'),
    (error) => error instanceof OperationsError && error.statusCode === 404,
  );
  assert.doesNotThrow(() => policy.assertCan(admin, operation, 'sendEmail'));
});

test('another user is denied both actions and missing operations remain hidden', () => {
  const policy = new OperationAuthorization();
  const otherUser = { id: 'other-1', isAdmin: false };

  for (const action of ['downloadPdf', 'sendEmail']) {
    assert.throws(
      () => policy.assertCan(otherUser, operation, action),
      (error) => error instanceof OperationsError && error.statusCode === 404,
    );
    assert.throws(
      () => policy.assertCan(otherUser, null, action),
      (error) => error instanceof OperationsError && error.statusCode === 404,
    );
  }
});
