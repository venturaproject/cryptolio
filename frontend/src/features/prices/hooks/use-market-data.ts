import { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { AssetCatalogItem } from '@/shared/assets/catalog-types';
import type { PriceSnapshot, QuotePoint } from '../model/types';

const defaultTrackedSymbols = ['BTC', 'ETH', 'DOGE', 'SOL'];
const fallbackCatalog: AssetCatalogItem[] = [
  {
    symbol: 'BTC',
    name: 'Bitcoin',
    imageUrl: 'https://www.cryptocompare.com/media/37746251/btc.png',
  },
  {
    symbol: 'ETH',
    name: 'Ethereum',
    imageUrl: 'https://www.cryptocompare.com/media/37746238/eth.png',
  },
  {
    symbol: 'DOGE',
    name: 'Dogecoin',
    imageUrl: 'https://www.cryptocompare.com/media/37746339/doge.png',
  },
  { symbol: 'SOL', name: 'Solana', imageUrl: null },
];

function initialTrackedSymbols() {
  try {
    const saved = JSON.parse(
      localStorage.getItem('crypto-tracked-assets') ?? '["BTC","ETH","DOGE","SOL"]',
    ) as unknown;
    return Array.isArray(saved)
      ? [
          ...new Set(
            saved
              .filter((item): item is string => typeof item === 'string')
              .map((item) => item.toUpperCase()),
          ),
        ]
      : defaultTrackedSymbols;
  } catch {
    return defaultTrackedSymbols;
  }
}

export function useMarketData({
  authenticated,
  operationSymbols,
}: {
  authenticated: boolean;
  operationSymbols: string[];
}) {
  const [trackedSymbols, setTrackedSymbols] = useState(initialTrackedSymbols);
  const [prices, setPrices] = useState<PriceSnapshot>({ prices: {}, updatedAt: null });
  const [quoteHistory, setQuoteHistory] = useState<Record<string, QuotePoint[]>>({});
  const [pricesRefreshing, setPricesRefreshing] = useState(false);
  const catalogQuery = useQuery({
    queryKey: ['prices', 'catalog'],
    enabled: authenticated,
    staleTime: 24 * 60 * 60 * 1000,
    queryFn: async () => {
      try {
        const response = await fetch('/api/prices/catalog');
        if (!response.ok) throw new Error('Catalog unavailable');
        const payload = (await response.json()) as { coins?: AssetCatalogItem[] };
        return payload.coins ?? fallbackCatalog;
      } catch {
        return fallbackCatalog;
      }
    },
  });
  const coinCatalog = catalogQuery.data ?? fallbackCatalog;

  const refreshMarketData = useCallback(
    async (
      refreshQuotes = false,
      additionalSymbols: string[] = [],
      currentOperationSymbols: string[] = [],
    ) => {
      const symbols = [
        ...new Set([...trackedSymbols, ...additionalSymbols, ...currentOperationSymbols]),
      ];
      if (refreshQuotes) setPricesRefreshing(true);
      try {
        const response = refreshQuotes
          ? await fetch('/api/prices/refresh', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ symbols }),
            })
          : await fetch(`/api/prices?symbols=${symbols.join(',')}`);
        if (!response.ok) throw new Error('Could not load market prices');
        const snapshot = (await response.json()) as PriceSnapshot;
        setPrices(
          refreshQuotes && snapshot.eurPrices
            ? {
                ...snapshot,
                prices: snapshot.eurPrices,
                currency: 'EUR',
                sourceCurrency: 'EUR',
              }
            : snapshot,
        );

        const historySymbols = trackedSymbols.slice(0, 6);
        if (!historySymbols.length) {
          setQuoteHistory({});
          return;
        }
        const params = new URLSearchParams({ symbols: historySymbols.join(',') });
        const historyResponse = await fetch(`/api/prices/history?${params}`);
        if (historyResponse.ok) {
          const payload = (await historyResponse.json()) as {
            history: Record<string, QuotePoint[]>;
          };
          setQuoteHistory(payload.history);
        }
      } finally {
        if (refreshQuotes) setPricesRefreshing(false);
      }
    },
    [trackedSymbols],
  );
  const refreshWatchlist = useCallback(async () => {
    const symbols = [...new Set([...trackedSymbols, ...operationSymbols])]
      .slice(0, 50)
      .map((symbol) => symbol.toUpperCase());
    const historySymbols = trackedSymbols.slice(0, 6);
    if (!symbols.length) return;
    try {
      const [priceResponse, historyResponse] = await Promise.all([
        fetch(`/api/prices?symbols=${symbols.join(',')}`),
        historySymbols.length
          ? fetch(
              `/api/prices/history?${new URLSearchParams({ symbols: historySymbols.join(',') })}`,
            )
          : Promise.resolve(null),
      ]);
      if (priceResponse.ok) setPrices(await priceResponse.json());
      if (historyResponse?.ok) {
        const payload = (await historyResponse.json()) as {
          history: Record<string, QuotePoint[]>;
        };
        setQuoteHistory(payload.history);
      }
    } catch {
      // Keep the last successfully loaded prices and trend while offline.
    }
  }, [operationSymbols, trackedSymbols]);

  useEffect(() => {
    if (!authenticated) return;
    const interval = window.setInterval(() => void refreshWatchlist(), 60_000);
    return () => window.clearInterval(interval);
  }, [authenticated, refreshWatchlist]);

  return {
    trackedSymbols,
    setTrackedSymbols,
    coinCatalog,
    prices,
    quoteHistory,
    pricesRefreshing,
    refreshMarketData,
  };
}
