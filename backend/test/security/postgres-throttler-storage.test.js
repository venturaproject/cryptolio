const assert = require('node:assert/strict');
const { createHash, randomUUID } = require('node:crypto');
const { after, test } = require('node:test');
const { DataSource } = require('typeorm');
const { PostgresThrottlerStorage } = require('../../dist/modules/postgres-throttler-storage');

const databaseUrl = process.env.TEST_DATABASE_URL;
const bucketKeys = [];
let dataSource;
let storage;

test(
  'PostgreSQL throttler shares concurrent hits and preserves the window across storage instances',
  { skip: !databaseUrl && 'TEST_DATABASE_URL is not configured' },
  async () => {
    dataSource = new DataSource({ type: 'postgres', url: databaseUrl, ssl: false });
    await dataSource.initialize();
    await dataSource.query(`
      CREATE TABLE IF NOT EXISTS rate_limit_buckets (
        bucket_key VARCHAR(64) PRIMARY KEY,
        total_hits INTEGER NOT NULL CHECK (total_hits > 0),
        expires_at TIMESTAMPTZ NOT NULL,
        blocked_until TIMESTAMPTZ,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
    storage = new PostgresThrottlerStorage(dataSource);
    const key = randomUUID().replaceAll('-', '').padEnd(64, '0');
    const bucketKey = createHash('sha256').update(`default:${key}`).digest('hex');
    bucketKeys.push(bucketKey);
    const anotherProcessStorage = new PostgresThrottlerStorage(dataSource);

    const responses = await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        (index % 2 ? storage : anotherProcessStorage).increment(
          key,
          60_000,
          5,
          60_000,
          'default',
        ),
      ),
    );

    assert.deepEqual(
      responses.map(({ totalHits }) => totalHits).sort((a, b) => a - b),
      [1, 2, 3, 4, 5, 6, 6, 6],
    );
    assert.equal(responses.filter(({ isBlocked }) => isBlocked).length, 3);

    const blockedRetry = await anotherProcessStorage.increment(
      key,
      60_000,
      5,
      60_000,
      'default',
    );
    assert.equal(blockedRetry.isBlocked, true);
    assert.equal(blockedRetry.totalHits, 6);

    await dataSource.query(
      'UPDATE rate_limit_buckets SET expires_at = now() - interval \'1 second\', blocked_until = NULL WHERE bucket_key = $1',
      [bucketKey],
    );
    const afterExpiry = await storage.increment(key, 60_000, 5, 60_000, 'default');
    assert.equal(afterExpiry.isBlocked, false);
    assert.equal(afterExpiry.totalHits, 1);
  },
);

after(async () => {
  if (!dataSource?.isInitialized) return;
  if (bucketKeys.length)
    await dataSource.query('DELETE FROM rate_limit_buckets WHERE bucket_key = ANY($1::varchar[])', [
      bucketKeys,
    ]);
  await dataSource.destroy();
});
