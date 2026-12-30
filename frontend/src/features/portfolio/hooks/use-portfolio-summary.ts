import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Currency } from '@/domain/currency';
import type { PortfolioSummary } from '../model/types';

export function usePortfolioSummary({
  authenticated,
  userId,
  activityMonths,
  onExchangeRate,
}: {
  authenticated: boolean;
  userId: string | undefined;
  activityMonths: 6 | 12 | 24 | 'all';
  onExchangeRate: (rate: number) => void;
}) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ['portfolio', 'summary', userId, activityMonths],
    enabled: authenticated,
    refetchInterval: 60_000,
    queryFn: async () => {
      const response = await fetch(`/api/portfolio/summary?months=${activityMonths}`);
      if (!response.ok) throw new Error('PORTFOLIO_SUMMARY_UNAVAILABLE');
      return (await response.json()) as PortfolioSummary;
    },
  });

  useEffect(() => {
    const summary = query.data;
    if (
      summary?.currency === Currency.USD &&
      typeof summary.exchangeRate === 'number' &&
      Number.isFinite(summary.exchangeRate) &&
      summary.exchangeRate > 0
    ) {
      onExchangeRate(summary.exchangeRate);
      queryClient.setQueryData(
        ['prices', 'eur-usd-exchange-rate'],
        (previous: { base: 'EUR'; quote: 'USD'; rate: number; date: string } | undefined) => ({
          base: 'EUR',
          quote: 'USD',
          rate: summary.exchangeRate!,
          date: summary.exchangeRateDate ?? previous?.date ?? '',
        }),
      );
    }
  }, [onExchangeRate, query.data, queryClient]);

  return query.data;
}
