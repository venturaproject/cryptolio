import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Throttle } from '@nestjs/throttler';
import { AdminGuard, SessionGuard } from '../auth.module';
import {
  CreateApiClientCommand,
  ListAllApiClientsQuery,
  RevokeApiClientCommand,
} from './api-access.messages';
import { AdminCreateApiClientDto } from './api-access.dto';

@Controller('v1/admin/api-clients')
@UseGuards(SessionGuard, AdminGuard)
export class AdminApiClientsController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  @Get()
  list() {
    return this.queries.execute(new ListAllApiClientsQuery());
  }

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  create(@Body() body: AdminCreateApiClientDto) {
    return this.commands.execute(new CreateApiClientCommand(body.ownerId, body.name, body.scopes));
  }

  @Delete(':id')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  revoke(@Param('id', new ParseUUIDPipe()) id: string) {
    return this.commands.execute(new RevokeApiClientCommand(null, id));
  }
}
