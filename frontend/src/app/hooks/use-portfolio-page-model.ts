import { useCallback } from 'react';
import { Currency } from '@/domain/currency';
import type { AssetCatalogItem } from '@/shared/assets/catalog-types';
import { usePortfolioSummary } from '@/features/portfolio/hooks/use-portfolio-summary';

export function usePortfolioPageModel({
  portfolio,
  language,
  activityMonths,
  coinCatalog,
  displayCurrency,
  formatSelectedCurrency,
}: {
  portfolio: ReturnType<typeof usePortfolioSummary>;
  language: string;
  activityMonths: 6 | 12 | 24 | 'all';
  coinCatalog: AssetCatalogItem[];
  displayCurrency: Currency;
  formatSelectedCurrency: (amount: number) => string;
}) {
  const formatPortfolioCurrency = useCallback(
    (amount: number) =>
      portfolio?.currency === displayCurrency ? formatSelectedCurrency(amount) : '—',
    [displayCurrency, formatSelectedCurrency, portfolio?.currency],
  );
  const holdings = portfolio?.holdings ?? [];
  const holdingsBySymbol = new Map(holdings.map((holding) => [holding.symbol, holding]));
  const operationsByMonth =
    portfolio?.monthlyActivity.map((month) => ({
      ...month,
      label: new Date(`${month.key}-01T12:00:00`).toLocaleDateString(
        language === 'es' ? 'es-ES' : 'en-US',
        activityMonths === 6 ? { month: 'short' } : { month: 'short', year: '2-digit' },
      ),
    })) ?? [];
  const assetName = (symbol: string) =>
    coinCatalog.find((coin) => coin.symbol === symbol)?.name ?? symbol;
  const assetLogo = (symbol: string) =>
    coinCatalog.find((coin) => coin.symbol === symbol)?.imageUrl;

  return {
    formatPortfolioCurrency,
    holdings,
    holdingsBySymbol,
    operationsByMonth,
    value: portfolio?.value ?? 0,
    invested: portfolio?.invested ?? 0,
    portfolioChange: portfolio?.change ?? 0,
    portfolioChangePercent: portfolio?.changePercent ?? 0,
    assetName,
    assetLogo,
  };
}
