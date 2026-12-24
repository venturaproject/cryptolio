const assert = require('node:assert/strict');
const { test } = require('node:test');
const {
  OpenAiCompatibleChatModel,
} = require('../../dist/modules/assistant/infrastructure/openai-compatible-chat-model');

test('OpenAI-compatible adapter sends tool schemas and parses tool calls', async () => {
  const originalFetch = global.fetch;
  let captured;
  global.fetch = async (url, options) => {
    captured = { url: String(url), options, body: JSON.parse(options.body) };
    return new Response(
      JSON.stringify({
        choices: [
          {
            message: {
              content: null,
              tool_calls: [
                {
                  id: 'tool-call-1',
                  function: { name: 'get_asset_quotes', arguments: '{"symbols":["BTC"]}' },
                },
              ],
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };
  try {
    const model = new OpenAiCompatibleChatModel(
      'test-secret',
      'test-model',
      'https://provider.example/openai/v1/',
    );
    const result = await model.complete({
      messages: [{ role: 'user', content: 'price?' }],
      tools: [
        {
          type: 'function',
          function: {
            name: 'get_asset_quotes',
            description: 'Read quotes',
            parameters: { type: 'object' },
          },
        },
      ],
    });

    assert.equal(captured.url, 'https://provider.example/openai/v1/chat/completions');
    assert.equal(captured.options.headers.Authorization, 'Bearer test-secret');
    assert.equal(captured.options.redirect, 'error');
    assert.equal(captured.body.model, 'test-model');
    assert.equal(captured.body.tools.length, 1);
    assert.deepEqual(result.toolCalls, [
      { id: 'tool-call-1', name: 'get_asset_quotes', arguments: '{"symbols":["BTC"]}' },
    ]);
  } finally {
    global.fetch = originalFetch;
  }
});

test('provider responses are rejected when they exceed the configured size cap', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => new Response('x'.repeat(129 * 1024), { status: 200 });
  try {
    const model = new OpenAiCompatibleChatModel(
      'test-secret',
      'test-model',
      'https://provider.example/v1',
    );
    await assert.rejects(
      model.complete({ messages: [], tools: [] }),
      (error) => error instanceof Error && error.message === 'CHAT_MODEL_RESPONSE_TOO_LARGE',
    );
  } finally {
    global.fetch = originalFetch;
  }
});

test('provider failures do not expose response details', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => new Response('provider secret detail', { status: 500 });
  try {
    const model = new OpenAiCompatibleChatModel(
      'test-secret',
      'test-model',
      'https://provider.example/v1',
    );
    await assert.rejects(
      model.complete({ messages: [], tools: [] }),
      (error) =>
        error instanceof Error &&
        error.message === 'CHAT_MODEL_HTTP_500' &&
        !error.message.includes('provider secret detail'),
    );
  } finally {
    global.fetch = originalFetch;
  }
});
