import {
  ArrowUpRight,
  CircleDollarSign,
  Plus,
  ReceiptText,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  WalletCards,
} from 'lucide-react';
import { useI18n } from '@/i18n/context';
import type { AssetHolding } from '@/pages/assets/AssetsPage';
import { FeaturedNewsCard } from '@/components/dashboard/featured-news-card';
import { OperationVolumeChart } from '@/components/dashboard/operation-volume-chart';
import { QuoteTrend } from '@/components/dashboard/quote-trend';
import { StatCard } from '@/components/dashboard/stat-card';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

type MonthlyActivity = { key: string; label: string; buys: number; sells: number };

export function DashboardPage({
  error,
  value,
  invested,
  change,
  changePercent,
  operationCount,
  holdings,
  trackedSymbols,
  quoteHistory,
  prices,
  operationsByMonth,
  activityMonths,
  onActivityMonthsChange,
  pricesRefreshing,
  formatCurrency,
  formatPortfolioCurrency,
  assetLogo,
  assetName,
  compositionColors,
  onCreateOperation,
  onViewAssets,
  onRefreshPrices,
}: {
  error: string;
  value: number;
  invested: number;
  change: number;
  changePercent: number;
  operationCount: number;
  holdings: AssetHolding[];
  trackedSymbols: string[];
  quoteHistory: Record<string, Array<{ capturedAt: string; priceEur: number }>>;
  prices: Record<string, number | null>;
  operationsByMonth: MonthlyActivity[];
  activityMonths: 6 | 12 | 24 | 'all';
  onActivityMonthsChange: (months: 6 | 12 | 24 | 'all') => void;
  pricesRefreshing: boolean;
  formatCurrency: (value: number) => string;
  formatPortfolioCurrency: (value: number) => string;
  assetLogo: (symbol: string) => string | null | undefined;
  assetName: (symbol: string) => string;
  compositionColors: string[];
  onCreateOperation: () => void;
  onViewAssets: () => void;
  onRefreshPrices: () => void;
}) {
  const { t, language } = useI18n();
  const locale = language === 'es' ? 'es-ES' : 'en-US';

  return (
    <>
      <section
        id="overview"
        className="flex flex-col gap-4 pt-3 sm:flex-row sm:items-end sm:justify-between"
      >
        <div className="space-y-2">
          <p className="text-sm font-medium text-muted-foreground">{t('dashboard.eyebrow')}</p>
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
            {t('dashboard.titleStart')}{' '}
            <span className="text-primary">{t('dashboard.titleAccent')}</span>
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">{t('dashboard.description')}</p>
        </div>
        <Button onClick={onCreateOperation}>
          <Plus className="size-4" />
          {t('dashboard.newOperation')}
        </Button>
      </section>
      {error && <div className="error">{error}</div>}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title={t('dashboard.portfolioValue')}
          value={formatPortfolioCurrency(value)}
          description={t('dashboard.estimatedValue')}
          icon={WalletCards}
          tooltip={t('dashboard.estimatedValue')}
          sparklineColor="#22c55e"
        />
        <StatCard
          title={t('dashboard.totalCost')}
          value={formatPortfolioCurrency(invested)}
          description={t('dashboard.netCapital')}
          icon={CircleDollarSign}
          tooltip={t('dashboard.netCapital')}
          sparklineColor="#3b82f6"
        />
        <StatCard
          title={t('dashboard.performance')}
          value={`${change >= 0 ? '+' : ''}${formatPortfolioCurrency(change)}`}
          description={`${changePercent >= 0 ? '+' : ''}${changePercent.toLocaleString(locale, { maximumFractionDigits: 2 })}% ${t('dashboard.vsInvested')}`}
          icon={change >= 0 ? TrendingUp : TrendingDown}
          tooltip={t('dashboard.performanceHelp')}
          sparklineColor={change >= 0 ? '#22c55e' : '#ef4444'}
        />
        <StatCard
          title={t('dashboard.allOperations')}
          value={String(operationCount)}
          description={t('dashboard.recordedOperations')}
          icon={ReceiptText}
          tooltip={t('dashboard.allOperationsDescription')}
          sparklineColor="#a855f7"
        />
      </section>
      <section className="grid min-w-0 gap-4 xl:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
            <div>
              <CardTitle>{t('dashboard.composition')}</CardTitle>
              <CardDescription>{t('dashboard.netBalance')}</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={onViewAssets}>
              {t('dashboard.viewAssets')}
              <ArrowUpRight className="size-4" />
            </Button>
          </CardHeader>
          <CardContent>
            {holdings.length ? (
              <div className="space-y-5">
                {holdings.map((holding, index) => {
                  const { symbol, compositionPercent: share } = holding;
                  return (
                    <div key={symbol} className="space-y-2">
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span className="flex min-w-0 items-center gap-2">
                          {assetLogo(symbol) ? (
                            <img
                              src={assetLogo(symbol)!}
                              alt=""
                              className="size-7 rounded-full object-contain"
                            />
                          ) : (
                            <span className={`coin-mark small ${symbol.toLowerCase()}`}>
                              {symbol.slice(0, 1)}
                            </span>
                          )}
                          <span className="truncate font-medium">
                            {assetName(symbol)}{' '}
                            <span className="text-muted-foreground">{symbol}</span>
                          </span>
                        </span>
                        <span className="shrink-0 text-right tabular-nums">
                          <span className="font-medium">
                            {holding.compositionAmount
                              ? formatPortfolioCurrency(holding.compositionAmount)
                              : '—'}
                          </span>
                          <span className="ml-2 text-xs text-muted-foreground">
                            {share.toLocaleString(locale, { maximumFractionDigits: 1 })}%
                          </span>
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-label={`${assetName(symbol)} ${share.toFixed(1)}%`}
                        aria-valuenow={Math.round(share)}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className="h-2 overflow-hidden rounded-full bg-muted"
                      >
                        <div
                          className="h-full rounded-full transition-[width]"
                          style={{
                            width: `${Math.min(share, 100)}%`,
                            backgroundColor: compositionColors[index % compositionColors.length],
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 py-8 text-center">
                <span className="grid size-12 place-items-center rounded-full bg-muted">
                  <WalletCards className="size-5 text-muted-foreground" />
                </span>
                <p className="font-medium">{t('dashboard.holdingsEmpty')}</p>
                <Button size="sm" onClick={onCreateOperation}>
                  <Plus className="size-4" />
                  {t('dashboard.addOperation')}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
        <Card className="min-w-0">
          <CardHeader className="flex flex-row items-start justify-between gap-4 space-y-0">
            <div>
              <CardTitle>{t('dashboard.watchlist')}</CardTitle>
              <CardDescription>{t('dashboard.watchlistDescription')}</CardDescription>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t('dashboard.update')}
              disabled={pricesRefreshing}
              onClick={onRefreshPrices}
            >
              <RefreshCw className={`size-4${pricesRefreshing ? ' animate-spin' : ''}`} />
            </Button>
          </CardHeader>
          <CardContent className="space-y-1">
            {trackedSymbols.length ? (
              <>
                <div className="flex items-center gap-2 px-2 pb-1 text-[9px] font-medium uppercase tracking-wide text-muted-foreground sm:gap-3">
                  <span className="min-w-0 flex-1" />
                  <span className="w-36 shrink-0 text-left">{t('dashboard.trend24h')}</span>
                  <span className="shrink-0 text-right">{t('dashboard.marketPrice')}</span>
                </div>
                {trackedSymbols.slice(0, 6).map((symbol) => (
                  <div
                    className="flex items-center gap-2 rounded-md px-2 py-2.5 hover:bg-muted/50 sm:gap-3"
                    key={symbol}
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      {assetLogo(symbol) ? (
                        <img
                          src={assetLogo(symbol)!}
                          alt=""
                          className="size-8 shrink-0 rounded-full"
                        />
                      ) : (
                        <span className={`coin-mark small shrink-0 ${symbol.toLowerCase()}`}>
                          {symbol.slice(0, 1)}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{assetName(symbol)}</p>
                        <p className="text-xs text-muted-foreground">{symbol}</p>
                      </div>
                    </div>
                    <div className="w-36 shrink-0 text-left">
                      <QuoteTrend
                        points={quoteHistory[symbol] ?? []}
                        locale={locale}
                        collectingLabel={t('dashboard.trendCollecting')}
                        trendLabel={t('dashboard.trend24h')}
                        directionLabels={{
                          up: t('dashboard.trendUp'),
                          down: t('dashboard.trendDown'),
                          flat: t('dashboard.trendStable'),
                        }}
                      />
                    </div>
                    <strong className="shrink-0 whitespace-nowrap text-right text-sm tabular-nums">
                      {prices[symbol] == null ? '—' : formatCurrency(prices[symbol]!)}
                    </strong>
                  </div>
                ))}
              </>
            ) : (
              <div className="py-8 text-center text-sm text-muted-foreground">
                {t('dashboard.watchlistEmpty')}
              </div>
            )}
          </CardContent>
        </Card>
      </section>
      <section className="grid gap-4 xl:grid-cols-2">
        <OperationVolumeChart
          data={operationsByMonth}
          months={activityMonths}
          onMonthsChange={onActivityMonthsChange}
          title={t('dashboard.operationVolume')}
          description={t('dashboard.operationVolumeDescription')}
          buyLabel={t('dashboard.buy')}
          sellLabel={t('dashboard.sell')}
          emptyLabel={t('dashboard.operationVolumeEmpty')}
          periodLabel={t('dashboard.activityPeriod')}
          period6Label={t('dashboard.activity6Months')}
          period12Label={t('dashboard.activity12Months')}
          period24Label={t('dashboard.activity24Months')}
          periodAllLabel={t('dashboard.activityAll')}
          formatValue={formatPortfolioCurrency}
        />
        <FeaturedNewsCard
          title={t('dashboard.featuredNews')}
          description={t('dashboard.featuredNewsDescription')}
          emptyLabel={t('dashboard.featuredNewsEmpty')}
          viewAllLabel={t('dashboard.viewAllNews')}
          readArticleLabel={t('dashboard.readNewsArticle')}
          modalDescription={t('dashboard.featuredNewsModalDescription')}
          language={language}
        />
      </section>
    </>
  );
}
