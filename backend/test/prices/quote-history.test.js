const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { after, test } = require('node:test');
const { DataSource } = require('typeorm');
const { AssetQuote } = require('../../dist/modules/asset-quote.entity');
const { AssetQuoteHistory } = require('../../dist/modules/asset-quote-history.entity');
const { TypeOrmAssetQuoteRepository } = require('../../dist/modules/prices/infrastructure/persistence/typeorm-asset-quote.repository');

const databaseUrl = process.env.TEST_DATABASE_URL;
let dataSource;
let symbol;

test(
  'quote refresh stores one updatable hourly sample per symbol',
  { skip: !databaseUrl && 'TEST_DATABASE_URL is not configured' },
  async () => {
    dataSource = new DataSource({
      type: 'postgres',
      url: databaseUrl,
      ssl: false,
      entities: [AssetQuote, AssetQuoteHistory],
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

    await repository.saveMany([{ symbol, priceEur: 1.25 }]);
    await repository.saveMany([{ symbol, priceEur: 1.5 }]);

    const history = await dataSource.getRepository(AssetQuoteHistory).findBy({ symbol });
    assert.equal(history.length, 1);
    assert.equal(Number(history[0].priceEur), 1.5);
    assert.equal(history[0].capturedAt.getUTCMinutes(), 0);
    assert.equal(history[0].capturedAt.getUTCSeconds(), 0);
    assert.equal(
      Number((await dataSource.getRepository(AssetQuote).findOneByOrFail({ symbol })).priceEur),
      1.5,
    );
  },
);

after(async () => {
  if (!dataSource?.isInitialized) return;
  if (symbol) {
    await dataSource.getRepository(AssetQuoteHistory).delete({ symbol });
    await dataSource.getRepository(AssetQuote).delete({ symbol });
  }
  await dataSource.destroy();
});
