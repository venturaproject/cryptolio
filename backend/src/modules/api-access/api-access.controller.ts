import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { readSession, SessionGuard } from '../auth.module';
import {
  CreateApiClientCommand,
  ListApiClientsQuery,
  RevokeApiClientCommand,
} from './api-access.messages';
import { CreateApiClientDto } from './api-access.dto';

@Controller('integrations')
@UseGuards(SessionGuard)
export class ApiAccessController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Get()
  list(@Req() request: Request) {
    const session = readSession(request);
    if (!session) throw new UnauthorizedException();
    return this.queries.execute(new ListApiClientsQuery(session.id));
  }

  @Post()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  create(@Req() request: Request, @Body() body: CreateApiClientDto) {
    const session = readSession(request);
    if (!session) throw new UnauthorizedException();
    return this.commands.execute(new CreateApiClientCommand(session.id, body.name, body.scopes));
  }

  @Delete(':id')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  revoke(@Req() request: Request, @Param('id', new ParseUUIDPipe()) id: string) {
    const session = readSession(request);
    if (!session) throw new UnauthorizedException();
    return this.commands.execute(new RevokeApiClientCommand(session.id, id));
  }
}
