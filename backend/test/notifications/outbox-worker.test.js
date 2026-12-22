const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { after, test } = require('node:test');
const { DataSource } = require('typeorm');
const {
  NotificationOutboxWorker,
} = require('../../dist/modules/notifications/infrastructure/outbox/notification-outbox-worker');
const { InboxMessage } = require('../../dist/modules/shared/infrastructure/inbox-message.entity');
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
  await worker.retry({ event_id: randomUUID(), attempts: 10 }, new Error('provider unavailable'));
  assert.equal(updates.length, 1);
  assert.equal(updates[0][1][1], 2560);
  assert.equal(updates[0][1][2], 10);
  assert.equal(updates[0][1][3], 'provider unavailable');
  assert.match(updates[0][0], /failed_at = CASE WHEN attempts >= \$3/);
});

test('delivers queued email with a stable Message-ID and records it in the Inbox', async () => {
  const eventId = randomUUID();
  const pdf = Buffer.from('%PDF-1.4 test document');
  const sent = [];
  const inbox = [];
  const updates = [];
  const emailDataSource = {
    getRepository: (entity) => {
      assert.equal(entity, InboxMessage);
      return { findOne: async () => null };
    },
    transaction: async (run) =>
      run({
        getRepository: (entity) => {
          assert.equal(entity, InboxMessage);
          return {
            insert: async (message) => inbox.push(message),
          };
        },
        query: async (...args) => updates.push(args),
      }),
    query: async (...args) => updates.push(args),
  };
  const worker = new NotificationOutboxWorker(
    emailDataSource,
    {},
    {},
    {},
    {},
    { send: async (email) => sent.push(email) },
  );
  await worker.deliverQueuedEmail({
    event_id: eventId,
    payload: {
      to: 'recipient@example.test',
      subject: 'Operation summary',
      text: 'Summary',
      html: '<p>Summary</p>',
      attachments: [
        {
          filename: 'operation.pdf',
          contentType: 'application/pdf',
          contentBase64: pdf.toString('base64'),
        },
      ],
    },
  });

  assert.equal(sent.length, 1);
  assert.equal(sent[0].messageId, `<${eventId}@cryptolio>`);
  assert.deepEqual(sent[0].attachments[0].content, pdf);
  assert.deepEqual(inbox, [{ consumerName: 'email-delivery', eventId }]);
  assert.equal(updates.length, 1);
  assert.match(updates[0][0], /SET processed_at = now\(\)/);
});

test('does not send an email again when its Outbox event is already in the Inbox', async () => {
  const eventId = randomUUID();
  const sent = [];
  const updates = [];
  const worker = new NotificationOutboxWorker(
    {
      getRepository: () => ({ findOne: async () => ({ eventId }) }),
      query: async (...args) => updates.push(args),
    },
    {},
    {},
    {},
    {},
    { send: async (email) => sent.push(email) },
  );
  await worker.deliverQueuedEmail({ event_id: eventId, payload: {} });

  assert.equal(sent.length, 0);
  assert.equal(updates.length, 1);
  assert.match(updates[0][0], /SET processed_at = now\(\)/);
});

test('does not mark queued email as processed when SMTP rejects it', async () => {
  const updates = [];
  const worker = new NotificationOutboxWorker(
    {
      getRepository: () => ({ findOne: async () => null }),
      query: async (...args) => updates.push(args),
    },
    {},
    {},
    {},
    {},
    {
      send: async () => {
        throw new Error('SMTP unavailable');
      },
    },
  );
  await assert.rejects(
    worker.deliverQueuedEmail({
      event_id: randomUUID(),
      payload: {
        to: 'recipient@example.test',
        subject: 'Operation summary',
        text: 'Summary',
        html: '<p>Summary</p>',
      },
    }),
    /SMTP unavailable/,
  );
  assert.equal(updates.length, 0);
});

after(async () => {
  if (!dataSource?.isInitialized) return;
  if (eventIds.length) await dataSource.getRepository(OutboxMessage).delete(eventIds);
  await dataSource.destroy();
});
