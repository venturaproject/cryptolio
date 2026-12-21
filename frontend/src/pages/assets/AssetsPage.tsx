import { useState } from 'react';
import {
  Eye,
  Plus,
  RefreshCw,
  Settings,
  TrendingDown,
  TrendingUp,
  WalletCards,
} from 'lucide-react';
import { useI18n } from '@/i18n/context';
import { StatCard } from '@/components/dashboard/stat-card';
import { AssetsTable, type AssetsTableRow } from '@/components/assets/assets-table';
import { AssetDetailView } from '@/components/assets/asset-detail-view';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { OperationsPageOperation, OperationsPageType } from '@/pages/operations/types';

export type AssetHolding = {
  symbol: string;
  quantity: number;
  invested: number;
  averageCost: number;
  currentValue: number | null;
  gain: number | null;
  averageCostDifference: number | null;
  averageCostChangePercent: number | null;
  compositionAmount: number;
  compositionPercent: number;
};

export function AssetsPage({
  trackedSymbols,
  holdings,
  holdingsBySymbol,
  prices,
  currencyMultiplier,
  pricesRefreshing,
  portfolioValue,
  portfolioChange,
  portfolioChangePercent,
  formatPortfolioCurrency,
  formatSelectedCurrency,
  assetLogo,
  assetName,
  onRefresh,
  onOpenSettings,
  onCreateOperation,
  compositionColors,
  operations,
  operationTypes,
  quoteHistory,
}: {
  trackedSymbols: string[];
  holdings: AssetHolding[];
  holdingsBySymbol: Map<string, AssetHolding>;
  prices: Record<string, number | null>;
  currencyMultiplier: number;
  pricesRefreshing: boolean;
  portfolioValue: number;
  portfolioChange: number;
  portfolioChangePercent: number;
  formatPortfolioCurrency: (value: number) => string;
  formatSelectedCurrency: (value: number) => string;
  assetLogo: (symbol: string) => string | null | undefined;
  assetName: (symbol: string) => string;
  onRefresh: () => void;
  onOpenSettings: () => void;
  onCreateOperation: () => void;
  compositionColors: string[];
  operations: OperationsPageOperation[];
  operationTypes: OperationsPageType[];
  quoteHistory: Record<string, { capturedAt: string; priceEur: number }[]>;
}) {
  const { t, language } = useI18n();
  const [selectedSymbol, setSelectedSymbol] = useState<string | null>(null);
  const quantityFmt = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 });
  const locale = language === 'es' ? 'es-ES' : 'en-US';
  const visibleSymbols = [...new Set([...trackedSymbols, ...holdings.map(({ symbol }) => symbol)])];
  const assetRows: AssetsTableRow[] = visibleSymbols.map((symbol) => {
    const holding = holdingsBySymbol.get(symbol);
    const euroQuote = prices[symbol];
    return {
      symbol,
      name: assetName(symbol),
      logoUrl: assetLogo(symbol),
      marketPrice: euroQuote == null ? null : euroQuote * currencyMultiplier,
      averageCost: holding?.averageCost ?? null,
      quantity: holding?.quantity ?? null,
      gain: holding?.gain ?? null,
      averageCostDifference: holding?.averageCostDifference ?? null,
      averageCostChangePercent: holding?.averageCostChangePercent ?? null,
      currentValue: holding?.currentValue ?? null,
    };
  });

  return (
    <>
      <section
        id="assets"
        className="flex flex-col gap-4 pt-3 sm:flex-row sm:items-end sm:justify-between"
      >
        <div className="space-y-2">
          <p className="text-sm font-medium text-muted-foreground">
            {t('dashboard.marketEyebrow')}
          </p>
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
            {t('dashboard.marketTitle')}
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            {t('dashboard.assetsPageSubtitle')}
          </p>
        </div>
        <Button variant="outline" disabled={pricesRefreshing} onClick={onRefresh}>
          <RefreshCw className={`size-4${pricesRefreshing ? ' animate-spin' : ''}`} />
          {t('dashboard.update')}
        </Button>
      </section>
      <section className="grid gap-4 sm:grid-cols-3">
        <StatCard
          title={t('dashboard.portfolioValue')}
          value={formatPortfolioCurrency(portfolioValue)}
          description={t('dashboard.estimatedValue')}
          icon={WalletCards}
          tooltip={t('dashboard.estimatedValue')}
          sparklineColor="#22c55e"
        />
        <StatCard
          title={t('dashboard.performance')}
          value={`${portfolioChange >= 0 ? '+' : ''}${formatPortfolioCurrency(portfolioChange)}`}
          description={`${portfolioChangePercent >= 0 ? '+' : ''}${portfolioChangePercent.toLocaleString(locale, { maximumFractionDigits: 2 })}% ${t('dashboard.vsInvested')}`}
          icon={portfolioChange >= 0 ? TrendingUp : TrendingDown}
          tooltip={t('dashboard.performanceHelp')}
          sparklineColor={portfolioChange >= 0 ? '#22c55e' : '#ef4444'}
        />
        <StatCard
          title={t('dashboard.trackedAssets')}
          value={String(trackedSymbols.length)}
          description={t('dashboard.trackedAssetsDescription')}
          icon={Eye}
          tooltip={t('dashboard.trackedAssetsDescription')}
          sparklineColor="#8b5cf6"
        />
      </section>
      {selectedSymbol ? (
        (() => {
          const asset = assetRows.find(({ symbol }) => symbol === selectedSymbol);
          return asset ? (
            <AssetDetailView
              asset={asset}
              holding={holdingsBySymbol.get(selectedSymbol)}
              operations={operations}
              operationTypes={operationTypes}
              quoteHistory={quoteHistory[selectedSymbol] ?? []}
              formatPortfolioCurrency={formatPortfolioCurrency}
              formatSelectedCurrency={formatSelectedCurrency}
              onBack={() => setSelectedSymbol(null)}
            />
          ) : null;
        })()
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>{t('dashboard.watchlist')}</CardTitle>
            <CardDescription>{t('dashboard.assetsWatchlistDescription')}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {visibleSymbols.length ? (
              <AssetsTable
                rows={assetRows}
                formatPortfolioCurrency={formatPortfolioCurrency}
                formatSelectedCurrency={formatSelectedCurrency}
                onSelectAsset={setSelectedSymbol}
              />
            ) : (
              <div className="py-10 text-center">
                <p className="font-medium">{t('dashboard.watchlistEmpty')}</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {t('dashboard.watchlistSetupHint')}
                </p>
                <Button className="mt-4" variant="outline" onClick={onOpenSettings}>
                  <Settings className="size-4" />
                  {t('nav.settings')}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      )}
      <Card>
        <CardHeader>
          <CardTitle>{t('dashboard.composition')}</CardTitle>
          <CardDescription>{t('dashboard.netBalance')}</CardDescription>
        </CardHeader>
        <CardContent>
          {holdings.length ? (
            <div className="grid grid-cols-2 gap-x-4 sm:gap-x-8">
              {holdings.map((holding, index) => {
                const {
                  symbol,
                  compositionPercent: share,
                  currentValue: marketValue,
                  gain,
                } = holding;
                return (
                  <div className="min-w-0 space-y-2 border-b py-3 text-sm" key={symbol}>
                    <div className="flex min-w-0 items-center gap-3">
                      {assetLogo(symbol) ? (
                        <img src={assetLogo(symbol)!} alt="" className="size-8 rounded-full" />
                      ) : (
                        <span className={`coin-mark small ${symbol.toLowerCase()}`}>
                          {symbol.slice(0, 1)}
                        </span>
                      )}
                      <div className="min-w-0 flex-1">
                        <b>{assetName(symbol)}</b>
                        <p className="text-xs text-muted-foreground">
                          {quantityFmt.format(holding.quantity)} {symbol}
                        </p>
                      </div>
                      <div className="text-right">
                        <strong className="tabular-nums">
                          {marketValue == null ? '—' : formatPortfolioCurrency(marketValue)}
                        </strong>
                        <p className="text-xs text-muted-foreground">
                          {share.toLocaleString(locale, { maximumFractionDigits: 1 })}%{' '}
                          {t('dashboard.portfolioValue')}
                        </p>
                      </div>
                    </div>
                    <div
                      role="progressbar"
                      aria-label={`${assetName(symbol)} ${share.toFixed(1)}%`}
                      aria-valuenow={Math.round(share)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      className="h-1.5 overflow-hidden rounded-full bg-muted"
                    >
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(share, 100)}%`,
                          backgroundColor: compositionColors[index % compositionColors.length],
                        }}
                      />
                    </div>
                    <p
                      className={`text-xs tabular-nums ${
                        gain == null
                          ? 'text-muted-foreground'
                          : gain >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {t('dashboard.estimatedGain')}:{' '}
                      {gain == null ? '—' : formatPortfolioCurrency(gain)}
                    </p>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3 py-8 text-center">
              <p className="text-sm text-muted-foreground">{t('dashboard.holdingsEmpty')}</p>
              <Button size="sm" onClick={onCreateOperation}>
                <Plus className="size-4" />
                {t('dashboard.addOperation')}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </>
  );
}
