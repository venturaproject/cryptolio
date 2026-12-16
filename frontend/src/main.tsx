import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './app/App';
// Vite applies this stylesheet through an intentional side-effect import.
// oxlint-disable-next-line import/no-unassigned-import
import './ui/styles.css';
import { I18nProvider } from './i18n/context';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: 1 },
  },
});

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <I18nProvider>
        <App />
        <Toaster position="top-right" />
      </I18nProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);
