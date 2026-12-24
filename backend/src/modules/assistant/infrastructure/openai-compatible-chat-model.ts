import { z } from 'zod';
import type { AssistantMessage, AssistantTool, ChatModel } from '../application/ports/chat-model';

const completionSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().nullable().optional(),
          tool_calls: z
            .array(
              z.object({
                id: z.string().min(1),
                function: z.object({
                  name: z.string().min(1),
                  arguments: z.string(),
                }),
              }),
            )
            .optional(),
        }),
      }),
    )
    .min(1),
});

const MAX_PROVIDER_RESPONSE_BYTES = 128 * 1024;

async function readJsonResponse(response: Response): Promise<unknown> {
  const declaredLength = Number(response.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_PROVIDER_RESPONSE_BYTES) {
    await response.body?.cancel();
    throw new Error('CHAT_MODEL_RESPONSE_TOO_LARGE');
  }

  if (!response.body) throw new Error('CHAT_MODEL_RESPONSE_INVALID');
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  for (;;) {
    // Reading a stream is intentionally sequential to preserve byte order.
    // oxlint-disable-next-line no-await-in-loop
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > MAX_PROVIDER_RESPONSE_BYTES) {
      // oxlint-disable-next-line no-await-in-loop
      await reader.cancel();
      throw new Error('CHAT_MODEL_RESPONSE_TOO_LARGE');
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    throw new Error('CHAT_MODEL_RESPONSE_INVALID');
  }
}

export class OpenAiCompatibleChatModel implements ChatModel {
  private readonly baseUrl: string;

  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    baseUrl: string,
  ) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  isAvailable() {
    return Boolean(this.apiKey && this.model && this.baseUrl);
  }

  async complete(input: { messages: AssistantMessage[]; tools: AssistantTool[] }): Promise<{
    content: string | null;
    toolCalls: Array<{ id: string; name: string; arguments: string }>;
  }> {
    if (!this.isAvailable()) throw new Error('CHAT_MODEL_NOT_CONFIGURED');

    const response = await fetch(`${this.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      redirect: 'error',
      signal: AbortSignal.timeout(25_000),
      body: JSON.stringify({
        model: this.model,
        messages: input.messages,
        tools: input.tools,
        tool_choice: 'auto',
        temperature: 0.2,
        max_tokens: 700,
      }),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`CHAT_MODEL_HTTP_${response.status}`);
    }
    const payload = await readJsonResponse(response);
    const parsed = completionSchema.safeParse(payload);
    if (!parsed.success) throw new Error('CHAT_MODEL_RESPONSE_INVALID');
    const message = parsed.data.choices[0].message;
    return {
      content: message.content ?? null,
      toolCalls: (message.tool_calls ?? []).map((call) => ({
        id: call.id,
        name: call.function.name,
        arguments: call.function.arguments,
      })),
    };
  }
}
