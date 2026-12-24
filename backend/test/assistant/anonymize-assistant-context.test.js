const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  AssistantPrivacyContext,
} = require('../../dist/modules/assistant/application/anonymize-assistant-context');

test('assistant request anonymizes tickers and common personal identifiers, then restores labels', () => {
  const privacy = new AssistantPrivacyContext([
    {
      content:
        '¿Cómo va BTC? Escríbeme a user@example.com o al +34 612 345 678. Mi wallet es 0x1234567890123456789012345678901234567890.',
    },
  ]);
  const safe = privacy.anonymizeText(
    'BTC cotiza en EUR. Contacto user@example.com, teléfono +34 612 345 678, wallet 0x1234567890123456789012345678901234567890.',
  );

  assert.match(safe, /ASSET01/);
  assert.doesNotMatch(safe, /\bBTC\b|user@example\.com|\+34 612|0x1234/);
  assert.match(safe, /\[EMAIL\]/);
  assert.match(safe, /\[PHONE\]/);
  assert.match(safe, /\[WALLET\]/);
  assert.equal(privacy.resolveSymbol('ASSET01'), 'BTC');
  assert.equal(
    privacy.restoreAnswer(
      'ASSET01 subió; correo user@example.com, teléfono +34 612 345 678, 50000.00 EUR y 2.885331347729.',
    ),
    'BTC subió; correo [EMAIL], teléfono [PHONE], 50000.00 EUR y 2.885331347729.',
  );
});

test('assistant quote timestamps are rounded down to the hour', () => {
  const privacy = new AssistantPrivacyContext([]);
  assert.equal(privacy.roundTimestamp('2026-12-24T13:57:39.000Z'), '2026-12-24T13:00:00.000Z');
});
