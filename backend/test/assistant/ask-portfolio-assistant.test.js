const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  AskPortfolioAssistant,
  AssistantError,
} = require('../../dist/modules/assistant/application/ask-portfolio-assistant');

test('assistant calls only allowlisted read tools with the authenticated actor', async () => {
  const calls = [];
  const data = {
    getPortfolioSummary: async (actor) => {
      calls.push(['portfolio', actor.id]);
      return { value: 123 };
    },
    listOperations: async () => ({ operations: [] }),
    getAssetQuotes: async (symbols) => {
      calls.push(['quotes', symbols]);
      return { prices: { BTC: 50000 } };
    },
  };
  let round = 0;
  const model = {
    isAvailable: () => true,
    complete: async ({ messages, tools }) => {
      assert.equal(messages[1].content, '¿A cuánto está ASSET01?');
      assert.deepEqual(
        tools.map((tool) => tool.function.name),
        [
          'get_portfolio_summary',
          'list_operations',
          'get_asset_quotes',
          'calculate_portfolio_scenario',
        ],
      );
      if (round++ === 0) {
        return {
          content: null,
          toolCalls: [
            {
              id: 'tool-1',
              name: 'get_asset_quotes',
              arguments: '{"symbols":["btc"]}',
            },
          ],
        };
      }
      assert.equal(messages.at(-1).role, 'tool');
      const assistantToolMessage = messages.at(-2);
      assert.equal(assistantToolMessage.role, 'assistant');
      assert.deepEqual(assistantToolMessage.tool_calls, [
        {
          id: 'tool-1',
          type: 'function',
          function: {
            name: 'get_asset_quotes',
            arguments: '{"symbols":["btc"]}',
          },
        },
      ]);
      assert.equal(messages.at(-1).content.includes('"BTC"'), false);
      assert.match(messages.at(-1).content, /ASSET01/);
      return { content: 'ASSET01 está cotizando a 50000 EUR.', toolCalls: [] };
    },
  };
  const assistant = new AskPortfolioAssistant(model, data);
  const result = await assistant.execute(
    'authenticated-owner',
    [{ role: 'user', content: '¿A cuánto está BTC?' }],
    'es',
  );

  assert.equal(result.answer, 'BTC está cotizando a 50000 EUR.');
  assert.deepEqual(calls, [['quotes', ['BTC']]]);
});

test('portfolio scenarios are calculated deterministically from explicit asset assumptions', async () => {
  let toolResult;
  let round = 0;
  const assistant = new AskPortfolioAssistant(
    {
      isAvailable: () => true,
      complete: async ({ messages }) => {
        if (round++ === 0) {
          return {
            content: null,
            toolCalls: [
              {
                id: 'scenario-1',
                name: 'calculate_portfolio_scenario',
                arguments: JSON.stringify({
                  changes: [
                    { symbol: 'ASSET01', changePercent: 10 },
                    { symbol: 'ASSET02', changePercent: -10 },
                  ],
                }),
              },
            ],
          };
        }
        toolResult = JSON.parse(messages.at(-1).content);
        return { content: 'Escenario calculado.', toolCalls: [] };
      },
    },
    {
      getPortfolioSummary: async () => ({
        currency: 'EUR',
        quoteUpdatedAt: '2026-04-04T10:42:00.000Z',
        quoteDataUnavailable: false,
        value: 350,
        invested: 300,
        change: 50,
        changePercent: 16.67,
        holdings: [
          {
            symbol: 'BTC',
            quantity: 1,
            invested: 100,
            averageCost: 100,
            currentValue: 100,
            gain: 0,
            averageCostChangePercent: 0,
            compositionPercent: 28.57,
          },
          {
            symbol: 'ETH',
            quantity: 2,
            invested: 150,
            averageCost: 75,
            currentValue: 200,
            gain: 50,
            averageCostChangePercent: 33.3,
            compositionPercent: 57.14,
          },
          {
            symbol: 'SOL',
            quantity: 1,
            invested: 50,
            averageCost: 50,
            currentValue: 50,
            gain: 0,
            averageCostChangePercent: 0,
            compositionPercent: 14.29,
          },
        ],
      }),
    },
  );

  await assistant.execute(
    'owner-1',
    [{ role: 'user', content: 'Si BTC sube +10% y ETH baja -10%, ¿cómo queda?' }],
    'es',
  );

  assert.equal(toolResult.available, true);
  assert.equal(toolResult.baselineValueEur, 350);
  assert.equal(toolResult.scenarioValueEur, 340);
  assert.equal(toolResult.changeEur, -10);
  assert.equal(toolResult.quoteUpdatedAt, '2026-04-04T10:00:00.000Z');
  assert.deepEqual(
    toolResult.holdings.map(({ symbol, changePercent, scenarioValueEur }) => ({
      symbol,
      changePercent,
      scenarioValueEur,
    })),
    [
      { symbol: 'ASSET01', changePercent: 10, scenarioValueEur: 110 },
      { symbol: 'ASSET02', changePercent: -10, scenarioValueEur: 180 },
    ],
  );
});

test('portfolio scenarios reject percentages not explicitly paired with an asset by the user', async () => {
  let toolResult;
  let round = 0;
  const assistant = new AskPortfolioAssistant(
    {
      isAvailable: () => true,
      complete: async ({ messages }) => {
        if (round++ === 0) {
          return {
            content: null,
            toolCalls: [
              {
                id: 'scenario-1',
                name: 'calculate_portfolio_scenario',
                arguments: '{"changes":[{"symbol":"ASSET01","changePercent":25}]}',
              },
            ],
          };
        }
        toolResult = JSON.parse(messages.at(-1).content);
        return { content: 'No se puede calcular sin un supuesto explícito.', toolCalls: [] };
      },
    },
    {
      getPortfolioSummary: async () => {
        throw new Error('Summary should not be read for an invalid assumption.');
      },
    },
  );

  await assistant.execute(
    'owner-1',
    [{ role: 'user', content: '¿Qué pasaría con BTC si subiera?' }],
    'es',
  );

  assert.deepEqual(toolResult, { available: false, reason: 'PERCENTAGE_NOT_EXPLICIT' });
});

test('assistant rejects oversized conversation history before contacting the model', async () => {
  let called = false;
  const assistant = new AskPortfolioAssistant(
    {
      isAvailable: () => true,
      complete: async () => {
        called = true;
        return { content: 'unused', toolCalls: [] };
      },
    },
    {},
  );

  await assert.rejects(
    assistant.execute(
      'owner-1',
      [
        { role: 'user', content: 'á'.repeat(7000) },
        { role: 'assistant', content: 'respuesta' },
        { role: 'user', content: 'sigue' },
      ],
      'es',
    ),
    (error) => error instanceof AssistantError && error.code === 'ASSISTANT_REQUEST_INVALID',
  );
  assert.equal(called, false);
});

test('assistant rejects calls when no model provider is configured', async () => {
  const assistant = new AskPortfolioAssistant(
    { isAvailable: () => false, complete: async () => ({ content: null, toolCalls: [] }) },
    {},
  );
  await assert.rejects(
    assistant.execute('owner-1', [{ role: 'user', content: 'Resume mi cartera' }], 'es'),
    (error) => error instanceof AssistantError && error.code === 'ASSISTANT_UNAVAILABLE',
  );
});
