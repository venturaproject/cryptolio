const assert = require('node:assert/strict');
const test = require('node:test');
const {
  appendUserAuditEvent,
} = require('../../dist/modules/shared/infrastructure/append-user-audit-event');

test('user audit entries receive unique hashes and chain to the previous hash', async () => {
  const saved = [];
  const repository = {
    findOne: async () => (saved.length ? { eventHash: saved.at(-1).eventHash } : null),
    create: (event) => event,
    save: async (event) => {
      saved.push(event);
      return event;
    },
  };
  const manager = {
    query: async () => [],
    getRepository: () => repository,
  };
  const event = {
    subjectUserId: '00000000-0000-4000-8000-000000000001',
    actorUserId: '00000000-0000-4000-8000-000000000001',
    action: 'operation.created',
    resourceType: 'operation',
    resourceId: 'operation-1',
    details: { symbol: 'BTC', type: 'BUY' },
  };

  const first = await appendUserAuditEvent(manager, event);
  const second = await appendUserAuditEvent(manager, event);

  assert.match(first.eventHash, /^[a-f0-9]{64}$/);
  assert.match(second.eventHash, /^[a-f0-9]{64}$/);
  assert.notEqual(first.eventHash, second.eventHash);
  assert.equal(saved[0].previousHash, null);
  assert.equal(saved[1].previousHash, first.eventHash);
  assert.deepEqual(saved.map(({ action }) => action), ['operation.created', 'operation.created']);
});
