import { Module } from '@nestjs/common';
import { CqrsModule } from '@nestjs/cqrs';
import { AuthModule } from '../auth.module';
import { OperationsModule } from '../operations.module';
import { PortfolioModule } from '../portfolio/portfolio.module';
import { PricesModule } from '../prices.module';
import { AskPortfolioAssistant } from './application/ask-portfolio-assistant';
import { ASSISTANT_DATA_READER } from './application/ports/assistant-data-reader';
import { CHAT_MODEL } from './application/ports/chat-model';
import { AssistantController } from './http/assistant.controller';
import { CqrsAssistantDataReader } from './infrastructure/cqrs-assistant-data-reader';
import { OpenAiCompatibleChatModel } from './infrastructure/openai-compatible-chat-model';

function chatModelFromEnvironment() {
  const apiKey = process.env.AI_CHAT_API_KEY?.trim() ?? '';
  const model = process.env.AI_CHAT_MODEL?.trim() ?? '';
  const baseUrl = process.env.AI_CHAT_BASE_URL?.trim() ?? '';
  const configuredValues = [apiKey, model, baseUrl].filter(Boolean).length;
  if (configuredValues > 0 && configuredValues < 3) {
    throw new Error(
      'AI_CHAT_API_KEY, AI_CHAT_MODEL, and AI_CHAT_BASE_URL must be configured together',
    );
  }
  if (baseUrl) {
    let url: URL;
    try {
      url = new URL(baseUrl);
    } catch {
      throw new Error('AI_CHAT_BASE_URL must be a valid URL');
    }
    if (
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      (process.env.NODE_ENV === 'production' && url.protocol !== 'https:')
    ) {
      throw new Error('AI_CHAT_BASE_URL must be a credential-free HTTPS API origin in production');
    }
  }
  return new OpenAiCompatibleChatModel(apiKey, model, baseUrl);
}

@Module({
  imports: [CqrsModule, AuthModule, OperationsModule, PortfolioModule, PricesModule],
  controllers: [AssistantController],
  providers: [
    {
      provide: CHAT_MODEL,
      useFactory: chatModelFromEnvironment,
    },
    CqrsAssistantDataReader,
    {
      provide: ASSISTANT_DATA_READER,
      useExisting: CqrsAssistantDataReader,
    },
    {
      provide: AskPortfolioAssistant,
      useFactory: (model: OpenAiCompatibleChatModel, data: CqrsAssistantDataReader) =>
        new AskPortfolioAssistant(model, data),
      inject: [CHAT_MODEL, ASSISTANT_DATA_READER],
    },
  ],
})
export class AssistantModule {}
