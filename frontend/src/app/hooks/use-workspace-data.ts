import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useI18n } from '@/i18n/context';
import { useOperationsData } from '@/features/operations/hooks/use-operations-data';
import { useMarketData } from '@/features/prices/hooks/use-market-data';

export function useWorkspaceData({
  authenticated,
  setError,
}: {
  authenticated: boolean;
  setError: (message: string) => void;
}) {
  const { t } = useI18n();
  const queryClient = useQueryClient();
  const { operations, operationTypes, setOperationTypes, loadOperations } = useOperationsData();
  const operationSymbols = useMemo(() => operations.map(({ symbol }) => symbol), [operations]);
  const marketData = useMarketData({
    authenticated,
    operationSymbols,
  });
  const { setTrackedSymbols, refreshMarketData } = marketData;
  const skipTrackedRefresh = useRef(false);

  const load = useCallback(
    async (refreshQuotes = false, additionalSymbols: string[] = []) => {
      try {
        const ops = await loadOperations();
        await refreshMarketData(
          refreshQuotes,
          additionalSymbols,
          ops.map((operation) => operation.symbol),
        );
        void queryClient.invalidateQueries({ queryKey: ['portfolio', 'summary'] });
        setError('');
      } catch {
        setError(t('common.unknownError'));
      }
    },
    [loadOperations, queryClient, refreshMarketData, setError, t],
  );

  useEffect(() => {
    if (skipTrackedRefresh.current) {
      skipTrackedRefresh.current = false;
      return;
    }
    if (authenticated) void Promise.resolve().then(() => load());
  }, [authenticated, load]);
  const updateTrackedSymbols = useCallback(
    (symbols: string[]) => {
      const normalizedSymbols = [...new Set(symbols.map((symbol) => symbol.toUpperCase()))];
      skipTrackedRefresh.current = true;
      setTrackedSymbols(normalizedSymbols);
      void load(true, normalizedSymbols);
    },
    [load, setTrackedSymbols],
  );
  return {
    operations,
    ...marketData,
    operationTypes,
    setOperationTypes,
    updateTrackedSymbols,
    load,
  };
}
