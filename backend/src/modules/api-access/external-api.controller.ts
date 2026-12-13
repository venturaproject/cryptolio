import {
  Body,
  BadRequestException,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Req,
  Query,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import type { Request } from 'express';
import {
  CreateOperationCommand,
  DeleteOperationCommand,
  ListOperationsQuery,
  UpdateOperationCommand,
} from '../operations/application/operations.messages';
import { CreateOperationDto, UpdateOperationDto } from '../operations/http/operations.dto';
import { OperationsError } from '../operations/application/operations.error';
import { GetPortfolioSummaryQuery } from '../portfolio/application/queries/get-portfolio-summary.query';
import { GetAssetCatalogQuery } from '../prices/application/queries/get-asset-catalog.query';
import { GetAssetQuotesQuery } from '../prices/application/queries/get-asset-quotes.query';
import { ApiClientAuthGuard, apiClientPrincipal, requireScope } from './api-client-auth.guard';

@Controller('ext')
@UseGuards(ApiClientAuthGuard)
export class ExternalApiController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
  ) {}

  private dispatch<T>(action: Promise<T>): Promise<T> {
    return action.catch((error: unknown) => {
      if (!(error instanceof OperationsError)) throw error;
      if (error.statusCode === 404) throw new NotFoundException(error.code);
      if (error.statusCode === 503) throw new ServiceUnavailableException(error.code);
      throw new BadRequestException(error.code);
    });
  }

  @Get('portfolio/summary')
  portfolioSummary(@Req() request: Request) {
    const principal = apiClientPrincipal(request);
    requireScope(principal, 'portfolio:read');
    return this.queries.execute(new GetPortfolioSummaryQuery(principal.ownerId, false));
  }

  @Get('assets')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  assetCatalog(@Req() request: Request) {
    requireScope(apiClientPrincipal(request), 'assets:read');
    return this.queries.execute(new GetAssetCatalogQuery());
  }

  @Get('assets/prices')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  assetPrices(@Req() request: Request, @Query('symbols') symbols = '') {
    requireScope(apiClientPrincipal(request), 'assets:read');
    if (
      typeof symbols !== 'string' ||
      !symbols.length ||
      symbols.length > 650 ||
      symbols.split(',').length > 50 ||
      symbols.split(',').some((symbol) => !/^[A-Za-z0-9]{2,12}$/.test(symbol))
    ) {
      throw new BadRequestException('PRICE_SYMBOLS_INVALID');
    }
    return this.queries.execute(
      new GetAssetQuotesQuery([
        ...new Set(symbols.split(',').map((symbol) => symbol.toUpperCase())),
      ]),
    );
  }

  @Get('operations')
  listOperations(@Req() request: Request) {
    const principal = apiClientPrincipal(request);
    requireScope(principal, 'operations:read');
    return this.queries.execute(new ListOperationsQuery({ id: principal.ownerId, isAdmin: false }));
  }

  @Post('operations')
  createOperation(@Req() request: Request, @Body() body: CreateOperationDto) {
    const principal = apiClientPrincipal(request);
    requireScope(principal, 'operations:write');
    return this.dispatch(
      this.commands.execute(
        new CreateOperationCommand({ id: principal.ownerId, isAdmin: false }, body),
      ),
    );
  }

  @Patch('operations/:id')
  updateOperation(
    @Req() request: Request,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: UpdateOperationDto,
  ) {
    const principal = apiClientPrincipal(request);
    requireScope(principal, 'operations:write');
    return this.dispatch(
      this.commands.execute(
        new UpdateOperationCommand({ id: principal.ownerId, isAdmin: false }, id, body),
      ),
    );
  }

  @Delete('operations/:id')
  deleteOperation(@Req() request: Request, @Param('id', new ParseUUIDPipe()) id: string) {
    const principal = apiClientPrincipal(request);
    requireScope(principal, 'operations:write');
    return this.dispatch(
      this.commands.execute(
        new DeleteOperationCommand({ id: principal.ownerId, isAdmin: false }, id),
      ),
    );
  }
}
