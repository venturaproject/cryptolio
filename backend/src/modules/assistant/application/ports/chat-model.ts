export const CHAT_MODEL = Symbol('CHAT_MODEL');

export type AssistantMessage = {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_call_id?: string;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: {
      name: string;
      arguments: string;
    };
  }>;
};

export type AssistantToolCall = {
  id: string;
  name: string;
  arguments: string;
};

export type AssistantTool = {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
};

export interface ChatModel {
  isAvailable(): boolean;
  complete(input: { messages: AssistantMessage[]; tools: AssistantTool[] }): Promise<{
    content: string | null;
    toolCalls: AssistantToolCall[];
  }>;
}
