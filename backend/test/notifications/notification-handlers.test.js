const test = require('node:test');
const assert = require('node:assert/strict');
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
