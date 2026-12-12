import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Module,
  Post,
  Query,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { CommandBus, CqrsModule, QueryBus } from '@nestjs/cqrs';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Throttle } from '@nestjs/throttler';
import { ArrayMaxSize, IsArray, IsOptional, IsString, Matches } from 'class-validator';
import { AuthModule, SessionGuard } from './auth.module';
import { MarketCatalogCache } from './market-catalog-cache.entity';
import { AssetQuote } from './asset-quote.entity';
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
import { GetAssetQuotes } from './prices/application/use-cases/get-asset-quotes';
import { RefreshAssetQuotes } from './prices/application/use-cases/refresh-asset-quotes';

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
    @InjectRepository(MarketCatalogCache)
    private readonly catalogCache: Repository<MarketCatalogCache>,
    private readonly commands: CommandBus,
    private readonly queries: QueryBus,
    private readonly historicalQuotes: CoinGeckoMarketDataProvider,
  ) {}

  @Get('catalog')
  @UseGuards(SessionGuard)
  async catalog() {
    const key = 'coingecko-coin-catalog-v3';
    const cached = await this.catalogCache.findOne({ where: { key } });
    const cacheFresh =
      cached &&
      cached.value.every((coin) => typeof coin.id === 'string') &&
      Date.now() - cached.updatedAt.getTime() < 24 * 60 * 60 * 1000;
    if (cacheFresh) return { coins: cached.value, updatedAt: cached.updatedAt };

    try {
      const [listResponse, marketResponse] = await Promise.all([
        fetch('https://api.coingecko.com/api/v3/coins/list?include_platform=false', {
          signal: AbortSignal.timeout(10000),
        }),
        fetch(
          'https://api.coingecko.com/api/v3/coins/markets?vs_currency=eur&order=market_cap_desc&per_page=250&page=1&sparkline=false',
          { signal: AbortSignal.timeout(10000) },
        ),
      ]);
      if (!listResponse.ok) throw new Error('Coin catalog unavailable');
      const catalog = (await listResponse.json()) as { id: string; symbol: string; name: string }[];
      const markets = marketResponse.ok
        ? ((await marketResponse.json()) as {
            id: string;
            symbol: string;
            name: string;
            image?: string;
          }[])
        : [];
      const bySymbol = new Map<
        string,
        { id?: string; symbol: string; name: string; imageUrl: string | null }
      >();
      for (const coin of markets) {
        const symbol = coin.symbol?.trim().toUpperCase();
        if (symbol && /^[A-Z0-9]{2,12}$/.test(symbol) && !bySymbol.has(symbol)) {
          bySymbol.set(symbol, {
            id: coin.id,
            symbol,
            name: coin.name,
            imageUrl: coin.image ?? null,
          });
        }
      }
      for (const coin of catalog) {
        const symbol = coin.symbol?.trim().toUpperCase();
        const name = coin.name?.trim();
        if (!symbol || !name || !/^[A-Z0-9]{2,12}$/.test(symbol) || bySymbol.has(symbol)) continue;
        bySymbol.set(symbol, { id: coin.id, symbol, name, imageUrl: null });
      }
      if (!bySymbol.size) throw new Error('Empty coin catalog');
      const value = [...bySymbol.values()];
      await this.catalogCache.save(this.catalogCache.create({ key, value }));
      return { coins: value, updatedAt: new Date().toISOString() };
    } catch {
      if (cached) return { coins: cached.value, updatedAt: cached.updatedAt, stale: true };
      const fallback = [
        {
          id: 'bitcoin',
          symbol: 'BTC',
          name: 'Bitcoin',
          imageUrl: 'https://www.cryptocompare.com/media/37746251/btc.png',
        },
        {
          id: 'ethereum',
          symbol: 'ETH',
          name: 'Ethereum',
          imageUrl: 'https://www.cryptocompare.com/media/37746238/eth.png',
        },
        {
          id: 'dogecoin',
          symbol: 'DOGE',
          name: 'Dogecoin',
          imageUrl: 'https://www.cryptocompare.com/media/37746339/doge.png',
        },
        { id: 'solana', symbol: 'SOL', name: 'Solana', imageUrl: null },
      ];
      await this.catalogCache.save(this.catalogCache.create({ key, value: fallback }));
      return { coins: fallback, updatedAt: new Date().toISOString(), stale: true };
    }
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

  @Post('refresh')
  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async refresh(@Body() body: RefreshPricesDto) {
    const symbols = body.symbols?.length ? body.symbols : DEFAULT_SYMBOLS;
    try {
      const refreshed = await this.commands.execute(new RefreshAssetQuotesCommand(symbols));
      const snapshot = await this.queries.execute(new GetAssetQuotesQuery(symbols));
      return { ...snapshot, refreshed };
    } catch {
      const snapshot = await this.queries.execute(new GetAssetQuotesQuery(symbols));
      return { ...snapshot, refreshed: false, unavailable: true };
    }
  }

  @Get('quote')
  @UseGuards(SessionGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async quote(@Query('symbol') symbol = '', @Query('date') date = '') {
    if (!/^[A-Za-z0-9]{2,12}$/.test(symbol) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new BadRequestException('PRICE_QUOTE_INPUT_INVALID');
    }
    try {
      return {
        symbol: symbol.toUpperCase(),
        date,
        ...(await this.historicalQuotes.getEurQuoteAt(symbol, date)),
      };
    } catch {
      throw new ServiceUnavailableException('PRICE_QUOTE_UNAVAILABLE');
    }
  }
}

@Module({
  imports: [CqrsModule, TypeOrmModule.forFeature([MarketCatalogCache, AssetQuote]), AuthModule],
  controllers: [PricesController],
  providers: [
    GetAssetQuotesHandler,
    RefreshAssetQuotesHandler,
    QuoteRefreshScheduler,
    TypeOrmAssetQuoteRepository,
    CoinGeckoMarketDataProvider,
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
    { provide: ASSET_QUOTE_REPOSITORY, useExisting: TypeOrmAssetQuoteRepository },
    { provide: MARKET_DATA_PROVIDER, useExisting: CoinGeckoMarketDataProvider },
    { provide: HISTORICAL_MARKET_DATA_PROVIDER, useExisting: CoinGeckoMarketDataProvider },
  ],
  exports: [HISTORICAL_MARKET_DATA_PROVIDER],
})
export class PricesModule {}
