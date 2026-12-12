import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Injectable,
  Module,
  OnModuleInit,
  Param,
  ParseUUIDPipe,
  Post,
  Patch,
  Put,
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
  Req,
  UseGuards,
} from '@nestjs/common';
import { TypeOrmModule, InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { randomBytes } from 'node:crypto';
import { Throttle } from '@nestjs/throttler';
import { IsIn, IsOptional, IsObject, IsString, Matches, MaxLength } from 'class-validator';
import type { Request } from 'express';
import { Operation } from './operation.entity';
import { OperationType } from './operation-type.entity';
import { AssetPreference } from './asset-preference.entity';
import { AuthModule, readSession, SessionGuard } from './auth.module';
import { PricesModule } from './prices.module';
import { HISTORICAL_MARKET_DATA_PROVIDER } from './prices/application/ports/historical-market-data.provider';
import type { HistoricalMarketDataProvider } from './prices/application/ports/historical-market-data.provider';

const dateString = (date: Date) => date.toISOString().slice(0, 10);

class CreateOperationDto {
  @IsString()
  @MaxLength(40)
  type!: string;

  @IsString()
  @Matches(/^[A-Za-z0-9]{2,12}$/)
  symbol!: string;

  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;

  @IsString()
  @Matches(/^\d+(?:\.\d+)?$/)
  quantity!: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d+(?:\.\d{1,6})?$/)
  feeEur?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

class UpdateOperationDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  type?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d+(?:\.\d+)?$/)
  quantity?: string;

  @IsOptional()
  @IsString()
  @Matches(/^\d+(?:\.\d{1,6})?$/)
  feeEur?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

class OperationTypeDto {
  @IsString()
  @MaxLength(80)
  name!: string;

  @IsIn(['BUY', 'SELL'])
  effect!: 'BUY' | 'SELL';

  @IsOptional()
  @IsString()
  @Matches(/^#[0-9a-fA-F]{6}$/)
  color?: string | null;
}

class AssetPreferencesDto {
  @IsObject()
  settings!: Record<string, unknown>;
}

@Injectable()
class OperationDemoSeed implements OnModuleInit {
  constructor(@InjectRepository(Operation) private readonly operations: Repository<Operation>) {}

  async onModuleInit() {
    if (process.env.NODE_ENV === 'production') return;
    if (await this.operations.count()) return;
    const today = new Date();
    const firstDate = new Date(today);
    firstDate.setMonth(firstDate.getMonth() - 3);
    const secondDate = new Date(today);
    secondDate.setMonth(secondDate.getMonth() - 1);
    await this.operations.save([
      this.operations.create({
        type: 'BUY',
        ownerId: null,
        symbol: 'DOGE',
        date: dateString(firstDate),
        quantity: '2500',
        unitPriceEur: '0.082500',
        feeEur: '1.50',
        notes: 'Demo · compra inicial',
      }),
      this.operations.create({
        type: 'BUY',
        ownerId: null,
        symbol: 'DOGE',
        date: dateString(secondDate),
        quantity: '1800',
        unitPriceEur: '0.115000',
        feeEur: '1.00',
        notes: 'Demo · compra periódica',
      }),
    ]);
  }
}

@Controller('operations')
@UseGuards(SessionGuard)
class OperationsController {
  constructor(
    @InjectRepository(Operation) private readonly operations: Repository<Operation>,
    @InjectRepository(OperationType) private readonly types: Repository<OperationType>,
    @InjectRepository(AssetPreference)
    private readonly assetPreferences: Repository<AssetPreference>,
    @Inject(HISTORICAL_MARKET_DATA_PROVIDER)
    private readonly historicalQuotes: HistoricalMarketDataProvider,
  ) {}

  private session(request: Request) {
    const session = readSession(request);
    if (!session) throw new NotFoundException();
    return session;
  }

  @Get('types')
  listTypes(@Req() request: Request) {
    const session = this.session(request);
    return this.types.find({
      where: session.roles.includes('admin') ? {} : { ownerId: session.id },
      order: { name: 'ASC' },
    });
  }

  @Get()
  list(@Req() request: Request) {
    const session = this.session(request);
    return this.operations.find({
      where: session.roles.includes('admin') ? {} : { ownerId: session.id },
      order: { date: 'DESC', createdAt: 'DESC' },
    });
  }

  @Get('asset-preferences')
  async listAssetPreferences(@Req() request: Request) {
    const session = this.session(request);
    const preferences = await this.assetPreferences.find({ where: { ownerId: session.id } });
    return {
      settings: Object.fromEntries(preferences.map(({ symbol, decimals }) => [symbol, decimals])),
    };
  }

  @Put('asset-preferences')
  async saveAssetPreferences(@Req() request: Request, @Body() body: AssetPreferencesDto) {
    const session = this.session(request);
    const settings: Record<string, unknown> = { ...body.settings };
    if (!Object.prototype.hasOwnProperty.call(settings, '*')) settings['*'] = 0;
    const entries = Object.entries(settings);
    if (
      entries.length > 500 ||
      entries.some(
        ([symbol, decimals]) =>
          (symbol !== '*' && !/^[A-Z0-9]{2,12}$/.test(symbol)) ||
          typeof decimals !== 'number' ||
          !Number.isInteger(decimals) ||
          decimals < 0 ||
          decimals > 10,
      )
    ) {
      throw new BadRequestException('La precisión debe ser un entero entre 0 y 10 decimales.');
    }
    return this.assetPreferences.manager.transaction(async (manager) => {
      const repo = manager.getRepository(AssetPreference);
      await repo.delete({ ownerId: session.id });
      const records = entries.map(([symbol, decimals]) =>
        repo.create({
          code: randomBytes(5).toString('hex'),
          ownerId: session.id,
          symbol,
          decimals: decimals as number,
        }),
      );
      const saved = await repo.save(records);
      return {
        settings: Object.fromEntries(saved.map(({ symbol, decimals }) => [symbol, decimals])),
      };
    });
  }

  private async allowedDecimals(ownerId: string | null, symbol: string) {
    if (!ownerId) return 0;
    const prefs = await this.assetPreferences.find({
      where: { ownerId, symbol: In([symbol, '*']) },
    });
    return (
      prefs.find((pref) => pref.symbol === symbol)?.decimals ??
      prefs.find((pref) => pref.symbol === '*')?.decimals ??
      0
    );
  }

  private validQuantity(value: unknown, decimals: number) {
    const raw = String(value ?? '');
    const match = raw.match(/^\d+(?:\.(\d+))?$/);
    if (!match) return false;
    const fractional = match[1]?.length ?? 0;
    const quantity = Number(raw);
    return Number.isFinite(quantity) && quantity > 0 && quantity < 1e14 && fractional <= decimals;
  }

  private validDate(value: unknown) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const timestamp = Date.parse(`${value}T00:00:00.000Z`);
    return (
      Number.isFinite(timestamp) &&
      new Date(timestamp).toISOString().slice(0, 10) === value &&
      value <= new Date().toISOString().slice(0, 10)
    );
  }

  private validFee(value: unknown) {
    const raw = String(value ?? '0');
    const fee = Number(raw);
    return /^\d+(?:\.\d{1,6})?$/.test(raw) && Number.isFinite(fee) && fee >= 0 && fee < 1e12;
  }

  @Post('types')
  async createType(@Req() request: Request, @Body() body: OperationTypeDto) {
    const session = this.session(request);
    const name = body.name?.trim();
    if (
      !name ||
      name.length > 80 ||
      !['BUY', 'SELL'].includes(body.effect ?? '') ||
      (body.color && !/^#[0-9a-fA-F]{6}$/.test(body.color))
    ) {
      throw new BadRequestException('Indica un nombre válido y si el tipo suma o resta activos.');
    }
    return this.types.save(
      this.types.create({
        code: randomBytes(5).toString('hex'),
        ownerId: session.id,
        name,
        effect: body.effect,
        color: body.color ?? null,
        isDefault: false,
      }),
    );
  }

  @Patch('types/:code')
  async updateType(
    @Req() request: Request,
    @Param('code') code: string,
    @Body() body: OperationTypeDto,
  ) {
    const session = this.session(request);
    const type = await this.types.findOne({ where: { code } });
    if (!type || (type.ownerId !== session.id && !session.roles.includes('admin')))
      throw new NotFoundException('El tipo de operación no existe.');
    const name = body.name?.trim();
    if (
      !name ||
      name.length > 80 ||
      !['BUY', 'SELL'].includes(body.effect ?? '') ||
      (body.color && !/^#[0-9a-fA-F]{6}$/.test(body.color))
    ) {
      throw new BadRequestException('Indica un nombre válido y si el tipo suma o resta activos.');
    }
    type.name = name;
    type.effect = body.effect!;
    type.color = body.color ?? null;
    return this.types.save(type);
  }

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async create(@Req() request: Request, @Body() body: CreateOperationDto) {
    const session = this.session(request);
    const fee = Number(body.feeEur ?? 0);
    const symbol = typeof body.symbol === 'string' ? body.symbol : '';
    const operationType =
      typeof body.type === 'string' && body.type
        ? await this.types.findOne({ where: { code: body.type } })
        : null;
    const allowedDecimals = await this.allowedDecimals(session.id, symbol);
    if (
      !operationType ||
      (operationType.ownerId !== session.id && !session.roles.includes('admin')) ||
      !/^[A-Z0-9]{2,12}$/.test(symbol) ||
      !this.validDate(body.date) ||
      !this.validQuantity(body.quantity, allowedDecimals) ||
      !this.validFee(body.feeEur ?? 0) ||
      (body.notes !== undefined && (typeof body.notes !== 'string' || body.notes.length > 2000))
    ) {
      throw new BadRequestException('Revisa el tipo, símbolo, fecha, cantidad y comisión.');
    }
    let quote: Awaited<ReturnType<HistoricalMarketDataProvider['getEurQuoteAt']>>;
    try {
      quote = await this.historicalQuotes.getEurQuoteAt(symbol, body.date);
    } catch {
      throw new ServiceUnavailableException('OPERATION_QUOTE_UNAVAILABLE');
    }
    const price = Number(quote.price.toFixed(12));
    if (!Number.isFinite(price) || price <= 0)
      throw new ServiceUnavailableException('OPERATION_QUOTE_PRECISION_UNSUPPORTED');
    return this.operations.save(
      this.operations.create({
        type: operationType.code,
        ownerId: session.id,
        symbol: symbol.toUpperCase(),
        date: body.date!,
        quantity: String(body.quantity),
        unitPriceEur: String(price),
        priceQuotedAt: new Date(quote.quotedAt),
        priceQuoteSource: quote.source,
        feeEur: String(fee),
        notes: body.notes ?? '',
      }),
    );
  }

  @Patch(':id')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async update(
    @Req() request: Request,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: UpdateOperationDto,
  ) {
    const session = this.session(request);
    const operation = await this.operations.findOne({ where: { id } });
    if (!operation || (operation.ownerId !== session.id && !session.roles.includes('admin')))
      throw new NotFoundException('La operación no existe.');
    const updated = {
      ...operation,
      type: body.type ?? operation.type,
      quantity: body.quantity ?? operation.quantity,
      feeEur: body.feeEur ?? operation.feeEur,
      notes: body.notes ?? operation.notes,
    };
    if (
      typeof updated.type !== 'string' ||
      (body.notes !== undefined && typeof body.notes !== 'string')
    ) {
      throw new BadRequestException('Revisa el tipo y las notas de la operación.');
    }
    const fee = Number(updated.feeEur ?? 0);
    const operationType =
      typeof updated.type === 'string' && updated.type
        ? await this.types.findOne({ where: { code: updated.type } })
        : null;
    const allowedDecimals = await this.allowedDecimals(operation.ownerId, updated.symbol ?? '');
    const typeBelongsToRecordOwner = operationType?.ownerId === operation.ownerId;
    if (
      !operationType ||
      (!typeBelongsToRecordOwner &&
        !(!operation.ownerId && !operationType.ownerId && session.roles.includes('admin'))) ||
      (!session.roles.includes('admin') && operation.ownerId !== session.id) ||
      !/^[A-Z0-9]{2,12}$/.test(updated.symbol ?? '') ||
      !this.validDate(updated.date) ||
      !this.validQuantity(updated.quantity, allowedDecimals) ||
      !this.validFee(fee) ||
      typeof updated.notes !== 'string' ||
      updated.notes.length > 2000
    ) {
      throw new BadRequestException('Revisa el tipo, símbolo, fecha, cantidad y comisión.');
    }
    return this.operations.save({ ...updated, symbol: updated.symbol.toUpperCase() });
  }

  @Delete(':id')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async remove(@Req() request: Request, @Param('id', new ParseUUIDPipe()) id: string) {
    const session = this.session(request);
    const operation = await this.operations.findOne({ where: { id } });
    if (!operation || (operation.ownerId !== session.id && !session.roles.includes('admin')))
      throw new NotFoundException('La operación no existe.');
    const result = await this.operations.delete(id);
    return { deleted: (result.affected ?? 0) > 0 };
  }
}

@Module({
  imports: [
    TypeOrmModule.forFeature([Operation, OperationType, AssetPreference]),
    AuthModule,
    PricesModule,
  ],
  controllers: [OperationsController],
  providers: [OperationDemoSeed],
})
export class OperationsModule {}
