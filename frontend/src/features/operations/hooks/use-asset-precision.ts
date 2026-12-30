import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';

export function useAssetPrecision({
  authenticated,
  userId,
}: {
  authenticated: boolean;
  userId: string | undefined;
}) {
  const queryClient = useQueryClient();
  const query = useQuery<{ settings?: Record<string, number> }>({
    queryKey: ['operations', 'asset-preferences', userId],
    enabled: authenticated,
    queryFn: async () => {
      const response = await fetch('/api/operations/asset-preferences');
      if (!response.ok) throw new Error('Could not load asset precision');
      return response.json();
    },
  });

  const refresh = useCallback(
    () => queryClient.invalidateQueries({ queryKey: ['operations', 'asset-preferences'] }),
    [queryClient],
  );

  return { settings: query.data?.settings ?? { '*': 2 }, refresh };
}
