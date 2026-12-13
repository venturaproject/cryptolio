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
import { CurrencyPresentationService } from '../currency/currency-presentation.service';

@Controller('ext')
@UseGuards(ApiClientAuthGuard)
export class ExternalApiController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
    private readonly currencyPresentation: CurrencyPresentationService,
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
  async portfolioSummary(@Req() request: Request) {
    const principal = apiClientPrincipal(request);
    requireScope(principal, 'portfolio:read');
    const [summary, currency] = await Promise.all([
      this.queries.execute(new GetPortfolioSummaryQuery(principal.ownerId, false)),
      this.currencyPresentation.context(principal.ownerId),
    ]);
    return this.currencyPresentation.portfolio(
      summary as unknown as Parameters<CurrencyPresentationService['portfolio']>[0],
      currency,
    );
  }

  @Get('assets')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  assetCatalog(@Req() request: Request) {
    requireScope(apiClientPrincipal(request), 'assets:read');
    return this.queries.execute(new GetAssetCatalogQuery());
  }

  @Get('assets/prices')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async assetPrices(@Req() request: Request, @Query('symbols') symbols = '') {
    const principal = apiClientPrincipal(request);
    requireScope(principal, 'assets:read');
    if (
      typeof symbols !== 'string' ||
      !symbols.length ||
      symbols.length > 650 ||
      symbols.split(',').length > 50 ||
      symbols.split(',').some((symbol) => !/^[A-Za-z0-9]{2,12}$/.test(symbol))
    ) {
      throw new BadRequestException('PRICE_SYMBOLS_INVALID');
    }
    const [snapshot, currency] = await Promise.all([
      this.queries.execute(
        new GetAssetQuotesQuery([
          ...new Set(symbols.split(',').map((symbol) => symbol.toUpperCase())),
        ]),
      ),
      this.currencyPresentation.context(principal.ownerId),
    ]);
    return this.currencyPresentation.prices(
      snapshot as { prices: Record<string, number | string | null> },
      currency,
    );
  }

  @Get('operations')
  async listOperations(@Req() request: Request) {
    const principal = apiClientPrincipal(request);
    requireScope(principal, 'operations:read');
    const [operations, currency] = await Promise.all([
      this.queries.execute(new ListOperationsQuery({ id: principal.ownerId, isAdmin: false })),
      this.currencyPresentation.context(principal.ownerId),
    ]);
    return Array.isArray(operations)
      ? operations.map((operation) =>
          this.currencyPresentation.operation(
            operation as Parameters<CurrencyPresentationService['operation']>[0],
            currency,
          ),
        )
      : operations;
  }

  @Post('operations')
  async createOperation(@Req() request: Request, @Body() body: CreateOperationDto) {
    const principal = apiClientPrincipal(request);
    requireScope(principal, 'operations:write');
    const currency = await this.currencyPresentation.context(principal.ownerId);
    const operation = await this.dispatch(
      this.commands.execute(
        new CreateOperationCommand({ id: principal.ownerId, isAdmin: false }, body),
      ),
    );
    return this.currencyPresentation.operation(
      operation as Parameters<CurrencyPresentationService['operation']>[0],
      currency,
    );
  }

  @Patch('operations/:id')
  async updateOperation(
    @Req() request: Request,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: UpdateOperationDto,
  ) {
    const principal = apiClientPrincipal(request);
    requireScope(principal, 'operations:write');
    const currency = await this.currencyPresentation.context(principal.ownerId);
    const operation = await this.dispatch(
      this.commands.execute(
        new UpdateOperationCommand({ id: principal.ownerId, isAdmin: false }, id, body),
      ),
    );
    return this.currencyPresentation.operation(
      operation as Parameters<CurrencyPresentationService['operation']>[0],
      currency,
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
