import assert from 'node:assert/strict';
import test from 'node:test';
import { isOperationEditorPath, routeFromPath } from '../../src/app/model/navigation.ts';

test('maps supported application paths to typed navigation items', () => {
  assert.deepEqual(routeFromPath('/'), { nav: 'overview' });
  assert.deepEqual(routeFromPath('/assets'), { nav: 'assets' });
  assert.deepEqual(routeFromPath('/settings/account'), {
    nav: 'settings',
    section: 'account',
  });
  assert.deepEqual(routeFromPath('/admin/roles'), { nav: 'roles' });
});

test('recognizes operation create and edit routes', () => {
  assert.deepEqual(routeFromPath('/operations/new'), { nav: 'operations', create: true });
  assert.deepEqual(routeFromPath('/operations/asset%2Fid/edit'), {
    nav: 'operations',
    operationId: 'asset/id',
  });
  assert.equal(isOperationEditorPath('/operations/new'), true);
  assert.equal(isOperationEditorPath('/operations/asset-id/edit'), true);
  assert.equal(isOperationEditorPath('/operations'), false);
});
