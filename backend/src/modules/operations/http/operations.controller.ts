import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Req,
  ServiceUnavailableException,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { CommandBus, QueryBus } from '@nestjs/cqrs';
import { Throttle } from '@nestjs/throttler';
import type { Request } from 'express';
import { readSession, SessionGuard } from '../../auth.module';
import {
  CreateOperationCommand,
  CreateOperationTypeCommand,
  DeleteOperationCommand,
  GetAssetPreferencesQuery,
  ImportPurchasesCommand,
  ListOperationTypesQuery,
  ListOperationsQuery,
  PreviewPurchaseImportQuery,
  SaveAssetPreferencesCommand,
  UpdateOperationCommand,
  UpdateOperationTypeCommand,
} from '../application/operations.messages';
import { OperationsError } from '../application/operations.error';
import {
  AssetPreferencesDto,
  CreateOperationDto,
  ImportPurchasesDto,
  OperationTypeDto,
  UpdateOperationDto,
} from './operations.dto';
import { CurrencyPresentationService } from '../../currency/currency-presentation.service';

@Controller('operations')
@UseGuards(SessionGuard)
export class OperationsController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
    private readonly currencyPresentation: CurrencyPresentationService,
  ) {}

  private actor(request: Request) {
    const session = readSession(request);
    if (!session) throw new UnauthorizedException();
    return { id: session.id, isAdmin: session.roles.includes('admin') };
  }

  private async dispatch<T>(action: Promise<T>): Promise<T> {
    try {
      return await action;
    } catch (error) {
      if (!(error instanceof OperationsError)) throw error;
      if (error.statusCode === 404) throw new NotFoundException(error.code);
      if (error.statusCode === 503) throw new ServiceUnavailableException(error.code);
      throw new BadRequestException(error.code);
    }
  }

  @Get('types')
  listTypes(@Req() request: Request) {
    return this.queries.execute(new ListOperationTypesQuery(this.actor(request)));
  }

  @Get()
  async list(@Req() request: Request) {
    const actor = this.actor(request);
    const [operations, currency] = await Promise.all([
      this.queries.execute(new ListOperationsQuery(actor)),
      this.currencyPresentation.context(actor.id),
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

  @Post('import/preview')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  previewPurchaseImport(@Req() request: Request, @Body() body: ImportPurchasesDto) {
    return this.queries.execute(new PreviewPurchaseImportQuery(this.actor(request), body.csv));
  }

  @Post('import')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  importPurchases(@Req() request: Request, @Body() body: ImportPurchasesDto) {
    return this.dispatch(
      this.commands.execute(
        new ImportPurchasesCommand(
          this.actor(request),
          body.csv,
          body.includePotentialDuplicates === true,
        ),
      ),
    );
  }

  @Get('asset-preferences')
  listAssetPreferences(@Req() request: Request) {
    return this.queries.execute(new GetAssetPreferencesQuery(this.actor(request)));
  }

  @Put('asset-preferences')
  saveAssetPreferences(@Req() request: Request, @Body() body: AssetPreferencesDto) {
    return this.dispatch(
      this.commands.execute(new SaveAssetPreferencesCommand(this.actor(request), body.settings)),
    );
  }

  @Post('types')
  createType(@Req() request: Request, @Body() body: OperationTypeDto) {
    return this.dispatch(
      this.commands.execute(new CreateOperationTypeCommand(this.actor(request), body)),
    );
  }

  @Patch('types/:code')
  updateType(@Req() request: Request, @Param('code') code: string, @Body() body: OperationTypeDto) {
    return this.dispatch(
      this.commands.execute(new UpdateOperationTypeCommand(this.actor(request), code, body)),
    );
  }

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async create(@Req() request: Request, @Body() body: CreateOperationDto) {
    const actor = this.actor(request);
    const currency = await this.currencyPresentation.context(actor.id);
    const operation = await this.dispatch(
      this.commands.execute(new CreateOperationCommand(actor, body)),
    );
    return this.currencyPresentation.operation(
      operation as Parameters<CurrencyPresentationService['operation']>[0],
      currency,
    );
  }

  @Patch(':id')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async update(
    @Req() request: Request,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: UpdateOperationDto,
  ) {
    const actor = this.actor(request);
    const currency = await this.currencyPresentation.context(actor.id);
    const operation = await this.dispatch(
      this.commands.execute(new UpdateOperationCommand(actor, id, body)),
    );
    return this.currencyPresentation.operation(
      operation as Parameters<CurrencyPresentationService['operation']>[0],
      currency,
    );
  }

  @Delete(':id')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  remove(@Req() request: Request, @Param('id', new ParseUUIDPipe()) id: string) {
    return this.dispatch(
      this.commands.execute(new DeleteOperationCommand(this.actor(request), id)),
    );
  }
}
