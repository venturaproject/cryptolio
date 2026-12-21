const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { after, test } = require('node:test');
const { DataSource } = require('typeorm');
const { NotificationOutboxWorker } = require('../../dist/modules/notifications/infrastructure/outbox/notification-outbox-worker');
const { OutboxMessage } = require('../../dist/modules/shared/infrastructure/outbox-message.entity');

const databaseUrl = process.env.TEST_DATABASE_URL;
let dataSource;
let eventIds = [];

test(
  'concurrent workers claim distinct pending outbox messages',
  { skip: !databaseUrl && 'TEST_DATABASE_URL is not configured' },
  async () => {
    dataSource = new DataSource({
      type: 'postgres',
      url: databaseUrl,
      ssl: false,
      entities: [OutboxMessage],
    });
    await dataSource.initialize();
    await dataSource.query(`
      CREATE TABLE IF NOT EXISTS event_outbox (
        event_id UUID PRIMARY KEY,
        event_name VARCHAR(120) NOT NULL,
        event_version SMALLINT NOT NULL DEFAULT 1,
        aggregate_id VARCHAR(120) NOT NULL,
        owner_id UUID NULL,
        occurred_at TIMESTAMPTZ NOT NULL,
        payload JSONB NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        available_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        locked_until TIMESTAMPTZ NULL,
        processed_at TIMESTAMPTZ NULL,
        failed_at TIMESTAMPTZ NULL,
        last_error VARCHAR(500) NULL
      )
    `);
    eventIds = [randomUUID(), randomUUID()];
    await dataSource.getRepository(OutboxMessage).insert(
      eventIds.map((eventId) => ({
        eventId,
        eventName: 'TestEvent',
        eventVersion: 1,
        aggregateId: `test-${eventId}`,
        ownerId: null,
        occurredAt: new Date(),
        payload: {},
      })),
    );

    const worker = new NotificationOutboxWorker(dataSource);
    const claims = await Promise.all([worker.claimNext(), worker.claimNext()]);
    assert.deepEqual(new Set(claims.map((message) => message.event_id)), new Set(eventIds));
    assert.ok(claims.every((message) => message.attempts === 1));
  },
);

test('retry applies bounded exponential backoff and eventually marks the row failed', async () => {
  const updates = [];
  const worker = new NotificationOutboxWorker({
    query: async (...args) => updates.push(args),
  });
  worker.logger = { error() {} };
  await worker.retry(
    { event_id: randomUUID(), attempts: 10 },
    new Error('provider unavailable'),
  );
  assert.equal(updates.length, 1);
  assert.equal(updates[0][1][1], 2560);
  assert.equal(updates[0][1][2], 10);
  assert.equal(updates[0][1][3], 'provider unavailable');
  assert.match(updates[0][0], /failed_at = CASE WHEN attempts >= \$3/);
});

after(async () => {
  if (!dataSource?.isInitialized) return;
  if (eventIds.length) await dataSource.getRepository(OutboxMessage).delete(eventIds);
  await dataSource.destroy();
});
