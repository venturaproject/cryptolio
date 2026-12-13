const test = require('node:test');
const assert = require('node:assert/strict');
const {
  PersistPortfolioGainNotificationHandler,
  SendPortfolioGainEmailHandler,
} = require('../../dist/modules/notifications/notifications.module.js');
const {
  SendPortfolioGainEmail,
} = require('../../dist/modules/notifications/application/services/send-portfolio-gain-email.js');

const event = {
  ownerId: 'owner-1',
  thresholdPercent: 5,
  gainPercent: 7.25,
  gainEur: 72.5,
  occurredAt: new Date('2026-12-12T12:00:00.000Z'),
};

test('persists an in-app notification for the owner and threshold crossing', async () => {
  let saved;
  const repository = {
    create: (record) => record,
    save: async (record) => {
      saved = record;
      return record;
    },
  };
  const handler = new PersistPortfolioGainNotificationHandler(repository);

  await handler.handle(event);

  assert.equal(saved.ownerId, event.ownerId);
  assert.equal(saved.type, 'PORTFOLIO_GAIN_THRESHOLD');
  assert.equal(saved.data.gainPercent, event.gainPercent);
  assert.equal(saved.readAt, null);
});

test('sends email only when the owner opted in', async () => {
  let sends = 0;
  const preferences = { findOne: async () => null };
  const users = { findOne: async () => ({ email: 'user@example.test', currency: 'EUR' }) };
  const sender = { execute: async () => sends++ };
  const handler = new SendPortfolioGainEmailHandler(users, preferences, sender);

  await handler.handle(event);

  assert.equal(sends, 0);
});

test('sends opted-in email without making SMTP part of the test', async () => {
  const delivered = [];
  const preferences = { findOne: async () => ({ enabled: true, emailEnabled: true }) };
  const users = { findOne: async () => ({ email: 'user@example.test', currency: 'EUR' }) };
  const sender = { execute: async (message) => delivered.push(message) };
  const handler = new SendPortfolioGainEmailHandler(users, preferences, sender);

  await handler.handle(event);

  assert.deepEqual(delivered, [
    {
      to: 'user@example.test',
      thresholdPercent: event.thresholdPercent,
      gainPercent: event.gainPercent,
      gainEur: event.gainEur,
      currency: 'EUR',
    },
  ]);
});

test('uses the owner currency preference and EUR/USD rate for alert email', async () => {
  let delivered;
  const preferences = { findOne: async () => ({ enabled: true, emailEnabled: true }) };
  const users = {
    findOne: async () => ({ email: 'user@example.test', currency: 'USD' }),
  };
  const sender = { execute: async (message) => (delivered = message) };
  const exchangeRates = {
    getEurUsdRate: async () => ({ base: 'EUR', quote: 'USD', rate: 1.1 }),
  };
  const handler = new SendPortfolioGainEmailHandler(users, preferences, sender, exchangeRates);

  await handler.handle(event);

  assert.equal(delivered.currency, 'USD');
  assert.equal(delivered.eurUsdRate, 1.1);
  assert.equal(delivered.gainEur, event.gainEur);
});

test('a failed SMTP delivery does not reject the event handler', async () => {
  const preferences = { findOne: async () => ({ enabled: true, emailEnabled: true }) };
  const users = { findOne: async () => ({ email: 'user@example.test' }) };
  const sender = { execute: async () => Promise.reject(new Error('SMTP unavailable')) };
  const handler = new SendPortfolioGainEmailHandler(users, preferences, sender);
  const originalError = console.error;
  console.error = () => undefined;

  try {
    await assert.doesNotReject(handler.handle(event));
  } finally {
    console.error = originalError;
  }
});

test('application email service formats the portfolio alert through its sender port', async () => {
  let message;
  const service = new SendPortfolioGainEmail({
    send: async (outgoingEmail) => {
      message = outgoingEmail;
    },
  });

  await service.execute({
    to: 'user@example.test',
    thresholdPercent: 5,
    gainPercent: 7.25,
    gainEur: 72.5,
    currency: 'EUR',
  });

  assert.equal(message.to, 'user@example.test');
  assert.match(message.subject, /5\.00%/);
  assert.match(message.text, /7\.25%/);
  assert.match(message.text, /€72\.50/);
});

test('formats email portfolio gain in USD using the supplied EUR/USD rate', async () => {
  let message;
  const service = new SendPortfolioGainEmail({
    send: async (outgoingEmail) => {
      message = outgoingEmail;
    },
  });

  await service.execute({
    to: 'user@example.test',
    thresholdPercent: 5,
    gainPercent: 7.25,
    gainEur: 72.5,
    currency: 'USD',
    eurUsdRate: 1.1,
  });

  assert.match(message.text, /\$79\.75/);
});
