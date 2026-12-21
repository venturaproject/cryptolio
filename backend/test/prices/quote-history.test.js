const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { after, test } = require('node:test');
const { DataSource, In } = require('typeorm');
const { AssetQuote } = require('../../dist/modules/asset-quote.entity');
const { AssetQuoteHistory } = require('../../dist/modules/asset-quote-history.entity');
const { OutboxMessage } = require('../../dist/modules/shared/infrastructure/outbox-message.entity');
const { TypeOrmAssetQuoteRepository } = require('../../dist/modules/prices/infrastructure/persistence/typeorm-asset-quote.repository');
const { AssetQuotesRefreshedEvent } = require('../../dist/modules/prices/application/events/asset-quotes-refreshed.event');

const databaseUrl = process.env.TEST_DATABASE_URL;
let dataSource;
let symbol;
let eventIds = [];

test(
  'quote refresh stores one updatable hourly sample per symbol',
  { skip: !databaseUrl && 'TEST_DATABASE_URL is not configured' },
  async () => {
    dataSource = new DataSource({
      type: 'postgres',
      url: databaseUrl,
      ssl: false,
      entities: [AssetQuote, AssetQuoteHistory, OutboxMessage],
    });
    await dataSource.initialize();
    await dataSource.query(`
      CREATE TABLE IF NOT EXISTS asset_quotes (
        symbol VARCHAR(12) PRIMARY KEY,
        price_eur NUMERIC(24, 10),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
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
    await dataSource.query(`
      CREATE TABLE IF NOT EXISTS asset_quote_history (
        symbol VARCHAR(12) NOT NULL,
        captured_at TIMESTAMPTZ NOT NULL,
        price_eur NUMERIC(24, 10) NOT NULL CHECK (price_eur > 0),
        PRIMARY KEY (symbol, captured_at)
      )
    `);
    symbol = `T${randomUUID().replaceAll('-', '').slice(0, 11)}`;
    const repository = new TypeOrmAssetQuoteRepository(
      dataSource.getRepository(AssetQuote),
      dataSource.getRepository(AssetQuoteHistory),
    );

    const firstEvent = new AssetQuotesRefreshedEvent([symbol]);
    const secondEvent = new AssetQuotesRefreshedEvent([symbol]);
    eventIds = [firstEvent.eventId, secondEvent.eventId];
    await repository.saveMany([{ symbol, priceEur: 1.25 }], firstEvent);
    await repository.saveMany([{ symbol, priceEur: 1.5 }], secondEvent);

    const history = await dataSource.getRepository(AssetQuoteHistory).findBy({ symbol });
    assert.equal(history.length, 1);
    assert.equal(Number(history[0].priceEur), 1.5);
    assert.equal(history[0].capturedAt.getUTCMinutes(), 0);
    assert.equal(history[0].capturedAt.getUTCSeconds(), 0);
    assert.equal(
      Number((await dataSource.getRepository(AssetQuote).findOneByOrFail({ symbol })).priceEur),
      1.5,
    );
    const events = await dataSource
      .getRepository(OutboxMessage)
      .findBy({ eventId: In(eventIds) });
    assert.equal(events.length, 2);
    assert.deepEqual(events[0].payload, {
      symbols: [symbol],
      semantics: 'evaluate-latest-committed-quotes',
    });
  },
);

after(async () => {
  if (!dataSource?.isInitialized) return;
  if (symbol) {
    await dataSource.getRepository(AssetQuoteHistory).delete({ symbol });
    await dataSource.getRepository(AssetQuote).delete({ symbol });
  }
  if (eventIds.length) await dataSource.getRepository(OutboxMessage).delete(eventIds);
  await dataSource.destroy();
});
