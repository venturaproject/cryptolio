import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { CommandBus } from '@nestjs/cqrs';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { ClientCredentialsDto, RefreshApiTokenDto } from './api-access.dto';
import {
  IssueApiTokenCommand,
  RefreshApiTokenCommand,
  RevokeApiTokenCommand,
} from './api-access.messages';
import { ApiClientAuthGuard, apiClientPrincipal } from './api-client-auth.guard';

@Controller('ext/auth')
export class ExternalApiAuthController {
  constructor(private readonly commands: CommandBus) {}

  @Post('token')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  issue(@Body() body: ClientCredentialsDto) {
    return this.commands.execute(new IssueApiTokenCommand(body.clientId, body.clientSecret));
  }

  @Post('refresh')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  refresh(@Body() body: RefreshApiTokenDto) {
    return this.commands.execute(new RefreshApiTokenCommand(body.refreshToken));
  }

  @Post('revoke')
  @UseGuards(ApiClientAuthGuard)
  revoke(@Req() request: Request) {
    return this.commands.execute(new RevokeApiTokenCommand(apiClientPrincipal(request).clientId));
  }
}
