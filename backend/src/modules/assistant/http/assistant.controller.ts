import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Post,
  Req,
  ServiceUnavailableException,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { readSession, SessionGuard } from '../../auth.module';
import { AskPortfolioAssistant, AssistantError } from '../application/ask-portfolio-assistant';
import { AskAssistantDto } from './assistant.dto';

@Controller('assistant')
@UseGuards(SessionGuard)
export class AssistantController {
  constructor(private readonly assistant: AskPortfolioAssistant) {}

  @Get('status')
  status() {
    return { available: this.assistant.isAvailable() };
  }

  @Post('chat')
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  async chat(@Req() request: Request, @Body() body: AskAssistantDto) {
    const session = readSession(request);
    if (!session) throw new UnauthorizedException();
    if (Buffer.byteLength(JSON.stringify(body), 'utf8') > 24 * 1024) {
      throw new BadRequestException('ASSISTANT_REQUEST_INVALID');
    }

    try {
      return await this.assistant.execute(session.id, body.messages, body.language);
    } catch (error) {
      if (!(error instanceof AssistantError)) throw error;
      if (error.statusCode === 400) throw new BadRequestException(error.code);
      throw new ServiceUnavailableException(error.code);
    }
  }
}
