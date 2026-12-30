import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider } from '@/i18n/context';
import { DisplayPreferencesProvider } from './DisplayPreferencesContext';
import { AppearanceProvider } from './AppearanceContext';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 },
  },
});

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <AppearanceProvider>
          <DisplayPreferencesProvider>{children}</DisplayPreferencesProvider>
        </AppearanceProvider>
      </I18nProvider>
    </QueryClientProvider>
  );
}
