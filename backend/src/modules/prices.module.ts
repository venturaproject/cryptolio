import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Module,
  Post,
  Query,
  Req,
  ServiceUnavailableException,
  UnauthorizedException,
  UseGuards,
  Inject,
} from '@nestjs/common';
import { CommandBus, CqrsModule, QueryBus } from '@nestjs/cqrs';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import type { Request } from 'express';
import { In, MoreThanOrEqual, Repository } from 'typeorm';
import { Throttle } from '@nestjs/throttler';
import { ArrayMaxSize, IsArray, IsOptional, IsString, Matches } from 'class-validator';
import { AuthModule, readSession, SessionGuard } from './auth.module';
import { AppUser } from './user.entity';
import { MarketCatalogCache } from './market-catalog-cache.entity';
import { AssetQuote } from './asset-quote.entity';
import { AssetQuoteHistory } from './asset-quote-history.entity';
import { GetAssetQuotesHandler } from './prices/infrastructure/cqrs/get-asset-quotes.handler';
import { GetAssetQuotesQuery } from './prices/application/queries/get-asset-quotes.query';
import { RefreshAssetQuotesHandler } from './prices/infrastructure/cqrs/refresh-asset-quotes.handler';
import { RefreshAssetQuotesCommand } from './prices/application/commands/refresh-asset-quotes.command';
import { ASSET_QUOTE_REPOSITORY } from './prices/application/ports/asset-quote.repository';
import { MARKET_DATA_PROVIDER } from './prices/application/ports/market-data.provider';
import { HISTORICAL_MARKET_DATA_PROVIDER } from './prices/application/ports/historical-market-data.provider';
import { CoinGeckoMarketDataProvider } from './prices/infrastructure/providers/coingecko-market-data.provider';
import { TypeOrmAssetQuoteRepository } from './prices/infrastructure/persistence/typeorm-asset-quote.repository';
import { QuoteRefreshScheduler } from './prices/infrastructure/scheduling/quote-refresh.scheduler';
import { QuoteHistoryCleanupScheduler } from './prices/infrastructure/scheduling/quote-history-cleanup.scheduler';
import { GetAssetQuotes } from './prices/application/use-cases/get-asset-quotes';
import { RefreshAssetQuotes } from './prices/application/use-cases/refresh-asset-quotes';
import { GetAssetCatalogQuery } from './prices/application/queries/get-asset-catalog.query';
import { GetAssetCatalogHandler } from './prices/infrastructure/cqrs/get-asset-catalog.handler';
import { GetAssetCatalog } from './prices/application/use-cases/get-asset-catalog';
import { ASSET_CATALOG_REPOSITORY } from './prices/application/ports/asset-catalog.repository';
import { MARKET_ASSET_CATALOG_PROVIDER } from './prices/application/ports/market-asset-catalog.provider';
import { TypeOrmAssetCatalogRepository } from './prices/infrastructure/persistence/typeorm-asset-catalog.repository';
import { EXCHANGE_RATE_PROVIDER } from './prices/application/ports/exchange-rate.provider';
import { GetEurUsdExchangeRateQuery } from './prices/application/queries/get-eur-usd-exchange-rate.query';
import { GetEurUsdExchangeRate } from './prices/application/use-cases/get-eur-usd-exchange-rate';
import { GetEurUsdExchangeRateHandler } from './prices/infrastructure/cqrs/get-eur-usd-exchange-rate.handler';
import { FrankfurterExchangeRateProvider } from './prices/infrastructure/providers/frankfurter-exchange-rate.provider';
import type { ExchangeRateProvider } from './prices/application/ports/exchange-rate.provider';
import { OutboxMessage } from './shared/infrastructure/outbox-message.entity';

const DEFAULT_SYMBOLS = ['BTC', 'ETH', 'DOGE', 'SOL', 'ADA'];

class RefreshPricesDto {
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  @Matches(/^[A-Za-z0-9]{2,12}$/, { each: true })
  symbols?: string[];
}

@Controller('prices')
class PricesController {
  constructor(
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
    private readonly historicalQuotes: CoinGeckoMarketDataProvider,
    @InjectRepository(AssetQuoteHistory)
    private readonly quoteHistory: Repository<AssetQuoteHistory>,
    @InjectRepository(AppUser) private readonly users: Repository<AppUser>,
    @Inject(EXCHANGE_RATE_PROVIDER) private readonly exchangeRates: ExchangeRateProvider,
  ) {}

  private async currencyContext(ownerId: string) {
    const user = await this.users.findOne({
      where: { id: ownerId, active: true },
      select: { id: true, currency: true },
    });
    if (!user) throw new UnauthorizedException();
    if (user.currency !== 'USD') return { currency: 'EUR' as const, rate: 1, date: null };
    try {
      const { rate, date } = await this.exchangeRates.getEurUsdRate();
      return { currency: 'USD' as const, rate, date };
    } catch {
      throw new ServiceUnavailableException('CURRENCY_RATE_UNAVAILABLE');
    }
  }

  private presentPriceSnapshot<T extends { prices: Record<string, number | string | null> }>(
    snapshot: T,
    context: Awaited<ReturnType<PricesController['currencyContext']>>,
    extra: Record<string, unknown> = {},
  ) {
    const displayPrices = Object.fromEntries(
      Object.entries(snapshot.prices).map(([symbol, price]) => [
        symbol,
        price === null ? null : Number((Number(price) * context.rate).toPrecision(14)),
      ]),
    );
    return {
      ...snapshot,
      ...extra,
      currency: context.currency,
      sourceCurrency: 'EUR',
      exchangeRate: context.rate,
      exchangeRateDate: context.date,
      eurPrices: snapshot.prices,
      prices: displayPrices,
      displayPrices,
    };
  }

  @Get('catalog')
  @UseGuards(SessionGuard)
  catalog() {
    return this.queries.execute(new GetAssetCatalogQuery());
  }

  @Get()
  prices(@Query('symbols') symbols = DEFAULT_SYMBOLS.join(',')) {
    if (typeof symbols !== 'string' || symbols.length > 650)
      throw new BadRequestException('PRICE_SYMBOLS_INVALID');
    const requested = symbols.split(',');
    if (requested.length > 50 || requested.some((symbol) => !/^[A-Za-z0-9]{2,12}$/.test(symbol))) {
      throw new BadRequestException('PRICE_SYMBOLS_INVALID');
    }
    return this.queries.execute(
      new GetAssetQuotesQuery(requested.map((symbol) => symbol.toUpperCase())),
    );
  }

  @Get('exchange-rate')
  async exchangeRate() {
    try {
      return await this.queries.execute(new GetEurUsdExchangeRateQuery());
    } catch {
      throw new ServiceUnavailableException('EXCHANGE_RATE_UNAVAILABLE');
    }
  }

  @Get('history')
  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async history(@Query('symbols') symbols = DEFAULT_SYMBOLS.join(',')) {
    if (typeof symbols !== 'string' || symbols.length > 650)
      throw new BadRequestException('PRICE_SYMBOLS_INVALID');
    const requested = symbols.split(',');
    if (requested.length > 50 || requested.some((symbol) => !/^[A-Za-z0-9]{2,12}$/.test(symbol))) {
      throw new BadRequestException('PRICE_SYMBOLS_INVALID');
    }
    const normalized = [...new Set(requested.map((symbol) => symbol.toUpperCase()))];
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const rows = await this.quoteHistory.find({
      where: { symbol: In(normalized), capturedAt: MoreThanOrEqual(since) },
      order: { symbol: 'ASC', capturedAt: 'ASC' },
    });
    const history = Object.fromEntries(
      normalized.map((symbol) => [
        symbol,
        rows
          .filter((row) => row.symbol === symbol)
          .map(({ capturedAt, priceEur }) => ({
            capturedAt: capturedAt.toISOString(),
            priceEur: Number(priceEur),
          })),
      ]),
    );
    return { windowHours: 24, currency: 'EUR', sourceCurrency: 'EUR', history };
  }

  @Post('refresh')
  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async refresh(@Req() request: Request, @Body() body: RefreshPricesDto) {
    const session = readSession(request);
    if (!session) throw new UnauthorizedException();
    const currency = await this.currencyContext(session.id);
    const symbols = body.symbols?.length ? body.symbols : DEFAULT_SYMBOLS;
    try {
      const refreshed = await this.commands.execute(new RefreshAssetQuotesCommand(symbols));
      const snapshot = await this.queries.execute(new GetAssetQuotesQuery(symbols));
      return this.presentPriceSnapshot(
        snapshot as { prices: Record<string, number | string | null> },
        currency,
        { refreshed },
      );
    } catch {
      const snapshot = await this.queries.execute(new GetAssetQuotesQuery(symbols));
      return this.presentPriceSnapshot(
        snapshot as { prices: Record<string, number | string | null> },
        currency,
        { refreshed: false, unavailable: true },
      );
    }
  }

  @Get('quote')
  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async quote(@Req() request: Request, @Query('symbol') symbol = '', @Query('date') date = '') {
    if (!/^[A-Za-z0-9]{2,12}$/.test(symbol) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new BadRequestException('PRICE_QUOTE_INPUT_INVALID');
    }
    const session = readSession(request);
    if (!session) throw new UnauthorizedException();
    const currency = await this.currencyContext(session.id);
    try {
      const historicalQuote = await this.historicalQuotes.getEurQuoteAt(symbol, date);
      return {
        symbol: symbol.toUpperCase(),
        date,
        ...historicalQuote,
        priceEur: historicalQuote.price,
        price: Number((historicalQuote.price * currency.rate).toPrecision(14)),
        sourceCurrency: 'EUR',
        currency: currency.currency,
        exchangeRate: currency.rate,
        exchangeRateDate: currency.date,
      };
    } catch {
      throw new ServiceUnavailableException('PRICE_QUOTE_UNAVAILABLE');
    }
  }
}

@Module({
  imports: [
    CqrsModule,
    TypeOrmModule.forFeature([
      MarketCatalogCache,
      AssetQuote,
      AssetQuoteHistory,
      AppUser,
      OutboxMessage,
    ]),
    AuthModule,
  ],
  controllers: [PricesController],
  providers: [
    GetAssetQuotesHandler,
    GetAssetCatalogHandler,
    GetEurUsdExchangeRateHandler,
    RefreshAssetQuotesHandler,
    QuoteRefreshScheduler,
    QuoteHistoryCleanupScheduler,
    TypeOrmAssetQuoteRepository,
    TypeOrmAssetCatalogRepository,
    CoinGeckoMarketDataProvider,
    FrankfurterExchangeRateProvider,
    {
      provide: GetEurUsdExchangeRate,
      useFactory: (exchangeRates: FrankfurterExchangeRateProvider) =>
        new GetEurUsdExchangeRate(exchangeRates),
      inject: [EXCHANGE_RATE_PROVIDER],
    },
    {
      provide: GetAssetQuotes,
      useFactory: (quotes: TypeOrmAssetQuoteRepository) => new GetAssetQuotes(quotes),
      inject: [ASSET_QUOTE_REPOSITORY],
    },
    {
      provide: RefreshAssetQuotes,
      useFactory: (quotes: TypeOrmAssetQuoteRepository, market: CoinGeckoMarketDataProvider) =>
        new RefreshAssetQuotes(quotes, market),
      inject: [ASSET_QUOTE_REPOSITORY, MARKET_DATA_PROVIDER],
    },
    {
      provide: GetAssetCatalog,
      useFactory: (catalogs: TypeOrmAssetCatalogRepository, market: CoinGeckoMarketDataProvider) =>
        new GetAssetCatalog(catalogs, market),
      inject: [ASSET_CATALOG_REPOSITORY, MARKET_ASSET_CATALOG_PROVIDER],
    },
    { provide: ASSET_QUOTE_REPOSITORY, useExisting: TypeOrmAssetQuoteRepository },
    { provide: ASSET_CATALOG_REPOSITORY, useExisting: TypeOrmAssetCatalogRepository },
    { provide: MARKET_DATA_PROVIDER, useExisting: CoinGeckoMarketDataProvider },
    { provide: HISTORICAL_MARKET_DATA_PROVIDER, useExisting: CoinGeckoMarketDataProvider },
    { provide: MARKET_ASSET_CATALOG_PROVIDER, useExisting: CoinGeckoMarketDataProvider },
    { provide: EXCHANGE_RATE_PROVIDER, useExisting: FrankfurterExchangeRateProvider },
  ],
  exports: [HISTORICAL_MARKET_DATA_PROVIDER, EXCHANGE_RATE_PROVIDER],
})
export class PricesModule {}
