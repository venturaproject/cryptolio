import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  createBrowserRouter,
  RouterProvider,
  useBlocker,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import {
  Bell,
  Check,
  CircleDollarSign,
  Coins,
  LogOut,
  Monitor,
  Moon,
  Search,
  Settings,
  Sun,
  ChevronsUpDown,
} from 'lucide-react';
// Vite applies these stylesheets through intentional side-effect imports.
// oxlint-disable-next-line import/no-unassigned-import
import '@/ui/login.css';
// oxlint-disable-next-line import/no-unassigned-import
import '@/ui/action-colors.css';
import { useI18n } from '@/i18n/context';
import { Currency } from '@/domain/currency';
import McpConsentPage from '@/pages/mcp/McpConsentPage';
import SettingsPage from '@/pages/settings/SettingsPage';
import AdminManagement from '@/pages/admin/AdminManagement';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { AppSidebar } from '@/components/layout/app-sidebar';
import { LanguageSwitcher } from '@/components/layout/language-switcher';
import { NotificationSlideout } from '@/components/layout/notification-slideout';
import { SidebarInset, SidebarProvider, SidebarTrigger, useSidebar } from '@/components/ui/sidebar';
import { Button } from '@/components/ui/button';
import {
  useReactTable,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  type ColumnDef,
  type RowSelectionState,
  type SortingState,
} from '@tanstack/react-table';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { GlobalCommandMenu } from '@/components/layout/global-command-menu';
import { Checkbox } from '@/components/ui/checkbox';
import { downloadOperationsExcel } from '@/lib/export-operations';
import { type CryptoAssetOption } from '@/components/operations/asset-selector';
import { ConfirmActionDialog } from '@/components/ui/confirm-action-dialog';
import { OperationEditor } from '@/pages/operations/OperationEditorPage';
import { OperationsPage } from '@/pages/operations/OperationsPage';
import type { OperationsPageOperation } from '@/pages/operations/types';
import type { OperationFilterValues } from '@/components/operations/operation-filters';
import type { OperationTypeOption } from '@/components/operations/operation-type-manager-dialog';
import { LoginPage, type UserInfo } from '@/pages/auth/LoginPage';
import { AssetsPage } from '@/pages/assets/AssetsPage';
import { AssistantPage } from '@/pages/assistant/AssistantPage';
import { DashboardPage } from '@/pages/dashboard/DashboardPage';
import { useOperationEditor } from '@/hooks/use-operation-editor';
import { AppProviders } from './AppProviders';
import { AppErrorPage } from './AppErrorPage';

type Operation = OperationsPageOperation;
type OperationType = OperationTypeOption;
type Prices = {
  prices: Record<string, number | null>;
  eurPrices?: Record<string, number | null>;
  displayPrices?: Record<string, number | null>;
  currency?: Currency;
  sourceCurrency?: 'EUR';
  exchangeRate?: number;
  updatedAt: string | null;
  unavailable?: boolean;
};
type PortfolioSummary = {
  currency?: Currency;
  sourceCurrency?: string;
  exchangeRate?: number;
  exchangeRateDate?: string | null;
  holdings: Array<{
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
  }>;
  value: number;
  invested: number;
  change: number;
  changePercent: number;
  operationPriceChanges: Record<
    string,
    { purchasePrice: number; currentPrice: number; difference: number; percent: number }
  >;
  operationTotals: Record<string, number>;
  monthlyActivity: Array<{ key: string; buys: number; sells: number }>;
};
type QuotePoint = { capturedAt: string; priceEur: number };
const defaults = ['BTC', 'ETH', 'DOGE', 'SOL'];
const portfolioCompositionColors = [
  '#6366f1',
  '#14b8a6',
  '#f59e0b',
  '#ec4899',
  '#06b6d4',
  '#8b5cf6',
  '#84cc16',
  '#f97316',
];

function routeFromPath(pathname: string) {
  if (pathname === '/operations/new') return { nav: 'operations', create: true };
  const editMatch = pathname.match(/^\/operations\/([^/]+)\/edit$/);
  if (editMatch) return { nav: 'operations', operationId: decodeURIComponent(editMatch[1]) };
  if (pathname === '/operations') return { nav: 'operations' };
  if (pathname === '/assets') return { nav: 'assets' };
  if (pathname === '/assistant') return { nav: 'assistant' };
  if (pathname === '/settings/account') return { nav: 'settings', section: 'account' as const };
  if (pathname === '/settings/application')
    return { nav: 'settings', section: 'application' as const };
  if (pathname.startsWith('/settings')) return { nav: 'settings', section: 'profile' as const };
  if (pathname === '/admin/roles') return { nav: 'roles' };
  if (pathname === '/admin/permissions') return { nav: 'permissions' };
  if (pathname.startsWith('/admin')) return { nav: 'users' };
  return { nav: 'overview' };
}

function isOperationEditorPath(pathname: string) {
  return pathname === '/operations/new' || /^\/operations\/[^/]+\/edit$/.test(pathname);
}

function initialCurrency(): Currency {
  return localStorage.getItem('cryptolio-currency') === Currency.USD ? Currency.USD : Currency.EUR;
}

function initialCachedEurUsdRate(): { rate: number; date: string } | null {
  try {
    const saved = JSON.parse(localStorage.getItem('cryptolio-eur-usd-rate') ?? 'null') as {
      rate?: number;
      date?: string;
      savedAt?: number;
    } | null;
    if (
      typeof saved?.rate === 'number' &&
      Number.isFinite(saved.rate) &&
      saved.rate > 0 &&
      typeof saved.date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(saved.date) &&
      typeof saved.savedAt === 'number' &&
      Date.now() - saved.savedAt < 7 * 24 * 60 * 60 * 1000
    ) {
      return { rate: saved.rate, date: saved.date };
    }
  } catch {
    return null;
  }
  return null;
}

function HeaderSidebarToggle({ label }: { label: string }) {
  const { state, isMobile } = useSidebar();
  if (!isMobile && state === 'collapsed') return null;
  return <SidebarTrigger aria-label={label} className="mr-3 shrink-0" />;
}

export default function App() {
  return (
    <AppProviders>
      <RouterProvider router={appRouter} />
    </AppProviders>
  );
}

function AppRouter() {
  const location = useLocation();
  return location.pathname === '/oauth/consent' ? <McpConsentPage /> : <AppContent />;
}

const appRouter = createBrowserRouter([
  {
    path: '*',
    element: <AppRouter />,
    errorElement: <AppErrorPage />,
  },
]);

function AppContent() {
  const { t, language, setLanguage } = useI18n();
  const queryClient = useQueryClient();
  const location = useLocation();
  const navigate = useNavigate();
  const [displayCurrency, setDisplayCurrency] = useState<Currency>(initialCurrency);
  const [portfolioEurUsdRate, setPortfolioEurUsdRate] = useState<number | null>(null);
  const [cachedEurUsdRate] = useState<{ rate: number; date: string } | null>(
    initialCachedEurUsdRate,
  );
  const exchangeRateQuery = useQuery({
    queryKey: ['prices', 'eur-usd-exchange-rate'],
    staleTime: 12 * 60 * 60 * 1000,
    queryFn: async () => {
      const response = await fetch('/api/prices/exchange-rate');
      if (!response.ok) throw new Error('EXCHANGE_RATE_UNAVAILABLE');
      const result = (await response.json()) as {
        base: 'EUR';
        quote: 'USD';
        rate: number;
        date: string;
      };
      if (!Number.isFinite(result.rate) || result.rate <= 0)
        throw new Error('INVALID_EXCHANGE_RATE');
      return result;
    },
  });
  const eurUsdRateData = exchangeRateQuery.data ?? cachedEurUsdRate;
  const eurUsdRate = eurUsdRateData?.rate ?? null;
  const currencyMultiplier =
    displayCurrency === Currency.USD ? (portfolioEurUsdRate ?? eurUsdRate ?? Number.NaN) : 1;
  const formatCurrency = useCallback(
    (amountEur: number) => {
      if (!Number.isFinite(amountEur) || !Number.isFinite(currencyMultiplier)) return '—';
      return new Intl.NumberFormat(language === 'es' ? 'es-ES' : 'en-US', {
        style: 'currency',
        currency: displayCurrency,
      }).format(amountEur * currencyMultiplier);
    },
    [currencyMultiplier, displayCurrency, language],
  );
  const formatSelectedCurrency = useCallback(
    (amount: number, currency = displayCurrency) =>
      Number.isFinite(amount)
        ? new Intl.NumberFormat(language === 'es' ? 'es-ES' : 'en-US', {
            style: 'currency',
            currency,
          }).format(amount)
        : '—',
    [displayCurrency, language],
  );
  const formatCurrencyInput = useCallback(
    (amountEur: string, maximumFractionDigits = 6) => {
      const amount = Number(amountEur);
      if (!Number.isFinite(amount) || !Number.isFinite(currencyMultiplier)) return '';
      return String(Number((amount * currencyMultiplier).toFixed(maximumFractionDigits)));
    },
    [currencyMultiplier],
  );
  const currencyInputToEur = useCallback(
    (amount: string) => {
      if (!amount.trim()) return '0';
      const value = Number(amount) / currencyMultiplier;
      return Number.isFinite(value) ? String(Number(value.toFixed(6))) : '';
    },
    [currencyMultiplier],
  );
  useEffect(() => {
    localStorage.setItem('cryptolio-currency', displayCurrency);
  }, [displayCurrency]);
  useEffect(() => {
    const rate = exchangeRateQuery.data;
    if (rate)
      localStorage.setItem(
        'cryptolio-eur-usd-rate',
        JSON.stringify({ rate: rate.rate, date: rate.date, savedAt: Date.now() }),
      );
  }, [exchangeRateQuery.data]);
  const [operations, setOperations] = useState<Operation[]>([]);
  const [deleteOperationTarget, setDeleteOperationTarget] = useState<string | null>(null);
  const [deleteSelectedOpen, setDeleteSelectedOpen] = useState(false);
  const [deletePending, setDeletePending] = useState(false);
  const [coinCatalog, setCoinCatalog] = useState<CryptoAssetOption[]>([]);
  const [trackedSymbols, setTrackedSymbols] = useState<string[]>(() => {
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
        : defaults;
    } catch {
      return defaults;
    }
  });
  const skipTrackedRefresh = useRef(false);
  const [operationTypes, setOperationTypes] = useState<OperationType[]>([]);
  const [prices, setPrices] = useState<Prices>({ prices: {}, updatedAt: null });
  const [quoteHistory, setQuoteHistory] = useState<Record<string, QuotePoint[]>>({});
  const [user, setUser] = useState<UserInfo | null>(null);
  const [authenticated, setAuthenticated] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('crypto-theme') ?? 'light';
    return (
      saved === 'dark' ||
      (saved === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
    );
  });
  const [accentColor, setAccentColor] = useState(
    () => localStorage.getItem('crypto-accent-color') ?? '#000000',
  );
  const [operationSearch, setOperationSearch] = useState('');
  const [operationFilters, setOperationFilters] = useState<OperationFilterValues>({
    types: [],
    symbols: [],
    dateFrom: '',
    dateTo: '',
  });
  const [commandOpen, setCommandOpen] = useState(false);
  const [operationSorting, setOperationSorting] = useState<SortingState>([]);
  const [operationRowSelection, setOperationRowSelection] = useState<RowSelectionState>({});
  const [activeNav, setActiveNav] = useState(() => routeFromPath(window.location.pathname).nav);
  const [settingsSection, setSettingsSection] = useState<'profile' | 'account' | 'application'>(
    () => {
      const route = routeFromPath(window.location.pathname);
      return ('section' in route ? route.section : undefined) ?? 'profile';
    },
  );
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationUnread, setNotificationUnread] = useState(false);
  const [pricesRefreshing, setPricesRefreshing] = useState(false);
  const [importPurchasesOpen, setImportPurchasesOpen] = useState(false);
  const [pendingSignOut, setPendingSignOut] = useState(false);
  const [error, setError] = useState('');
  const [activityMonths, setActivityMonths] = useState<6 | 12 | 24 | 'all'>('all');
  const portfolioSummaryQuery = useQuery({
    queryKey: ['portfolio', 'summary', user?.id, activityMonths],
    enabled: authenticated,
    refetchInterval: 60_000,
    queryFn: async () => {
      const response = await fetch(`/api/portfolio/summary?months=${activityMonths}`);
      if (!response.ok) throw new Error('PORTFOLIO_SUMMARY_UNAVAILABLE');
      return (await response.json()) as PortfolioSummary;
    },
  });
  useEffect(() => {
    const summary = portfolioSummaryQuery.data;
    if (
      summary?.currency === Currency.USD &&
      typeof summary.exchangeRate === 'number' &&
      Number.isFinite(summary.exchangeRate) &&
      summary.exchangeRate > 0
    ) {
      setPortfolioEurUsdRate(summary.exchangeRate);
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
  }, [portfolioSummaryQuery.data, queryClient]);
  const load = useCallback(
    async (refreshQuotes = false, additionalSymbols: string[] = []) => {
      try {
        const ops = await fetch('/api/operations').then((r) => {
          if (!r.ok) throw Error();
          return r.json();
        });
        setOperations(ops);
        const types = (await fetch('/api/operations/types').then((r) => {
          if (!r.ok) throw Error();
          return r.json();
        })) as OperationType[];
        setOperationTypes(types);
        const symbols = [
          ...new Set([
            ...trackedSymbols,
            ...additionalSymbols,
            ...ops.map((o: Operation) => o.symbol),
          ]),
        ];
        if (refreshQuotes) setPricesRefreshing(true);
        const response = refreshQuotes
          ? await fetch('/api/prices/refresh', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ symbols }),
            })
          : await fetch(`/api/prices?symbols=${symbols.join(',')}`);
        if (!response.ok) throw Error();
        const priceSnapshot = (await response.json()) as Prices;
        setPrices(
          refreshQuotes && priceSnapshot.eurPrices
            ? {
                ...priceSnapshot,
                prices: priceSnapshot.eurPrices,
                currency: Currency.EUR,
                sourceCurrency: 'EUR',
              }
            : priceSnapshot,
        );
        const historySymbols = trackedSymbols.slice(0, 6);
        if (historySymbols.length) {
          const historyParams = new URLSearchParams({ symbols: historySymbols.join(',') });
          const historyResponse = await fetch(`/api/prices/history?${historyParams}`);
          if (historyResponse.ok) {
            const payload = (await historyResponse.json()) as {
              history: Record<string, QuotePoint[]>;
            };
            setQuoteHistory(payload.history);
          }
        } else {
          setQuoteHistory({});
        }
        void queryClient.invalidateQueries({ queryKey: ['portfolio', 'summary'] });
        setError('');
      } catch {
        setError(t('common.unknownError'));
      } finally {
        if (refreshQuotes) setPricesRefreshing(false);
      }
    },
    [queryClient, trackedSymbols, t],
  );
  const operationEditor = useOperationEditor({
    operationTypes,
    setOperationTypes,
    displayCurrency,
    currencyMultiplier,
    eurUsdRate,
    prices: prices.prices,
    load,
    navigate,
    setError,
  });
  const {
    editingOperation,
    setEditingOperation,
    creatingOperation,
    setCreatingOperation,
    manualPriceEnabled,
    setManualPriceEnabled,
    manualUnitPriceInput,
    setManualUnitPriceInput,
    manageTypes,
    setManageTypes,
    editingType,
    setEditingType,
    typeDraft,
    setTypeDraft,
    form,
    setForm,
    feeEurInput,
    setFeeEurInput,
    operationQuoteQuery,
    currentOperationQuoteQuery,
    displayedUnitPrice,
    currentOperationPrice,
    save,
    editOperation,
    createOperation,
    saveOperationType,
    startEditType,
    closeOperationEditor,
    resetEditingOperation,
    initializeNewOperation,
  } = operationEditor;
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      operationEditor.isDirty &&
      isOperationEditorPath(currentLocation.pathname) &&
      nextLocation.pathname !== currentLocation.pathname,
  );
  const refreshWatchlist = useCallback(async () => {
    const symbols = [...new Set([...trackedSymbols, ...operations.map(({ symbol }) => symbol)])]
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
  }, [operations, trackedSymbols]);
  useEffect(() => {
    fetch('/api/v1/auth/me')
      .then(async (response) => {
        if (response.ok) {
          const payload = (await response.json()) as { user: UserInfo };
          setDisplayCurrency(payload.user.currency ?? initialCurrency());
          setUser({
            ...payload.user,
            avatar: payload.user.avatar ?? localStorage.getItem(`crypto-avatar:${payload.user.id}`),
          });
          setAuthenticated(true);
        }
      })
      .finally(() => setCheckingSession(false));
  }, []);
  useEffect(() => {
    const updateAvatar = (event: Event) => {
      const avatar = (event as CustomEvent<string>).detail;
      setUser((current) => (current ? { ...current, avatar } : current));
    };
    window.addEventListener('crypto-avatar-updated', updateAvatar);
    return () => window.removeEventListener('crypto-avatar-updated', updateAvatar);
  }, []);
  useEffect(() => {
    if (skipTrackedRefresh.current) {
      skipTrackedRefresh.current = false;
      return;
    }
    if (authenticated) void load();
  }, [authenticated, trackedSymbols, load]);
  useEffect(() => {
    if (!authenticated) return;
    const refreshUnread = () => {
      void fetch('/api/notifications')
        .then((response) =>
          response.ok ? (response.json() as Promise<{ unreadCount: number }>) : Promise.reject(),
        )
        .then((result) => setNotificationUnread(result.unreadCount > 0))
        .catch(() => undefined);
    };
    refreshUnread();
    const interval = window.setInterval(refreshUnread, 60_000);
    return () => window.clearInterval(interval);
  }, [authenticated]);
  useEffect(() => {
    if (!authenticated) return;
    const interval = window.setInterval(() => void refreshWatchlist(), 60_000);
    return () => window.clearInterval(interval);
  }, [authenticated, refreshWatchlist]);
  useEffect(() => {
    const updateTracked = (event: Event) => {
      const symbols = (event as CustomEvent<string[]>).detail;
      if (Array.isArray(symbols)) {
        const normalizedSymbols = [...new Set(symbols.map((symbol) => symbol.toUpperCase()))];
        skipTrackedRefresh.current = true;
        setTrackedSymbols(normalizedSymbols);
        void load(true, normalizedSymbols);
      }
    };
    window.addEventListener('crypto-assets-updated', updateTracked);
    return () => window.removeEventListener('crypto-assets-updated', updateTracked);
  }, [load]);
  useEffect(() => {
    if (!authenticated || coinCatalog.length) return;
    fetch('/api/prices/catalog')
      .then((response) => {
        if (!response.ok) throw new Error('Catalog unavailable');
        return response.json();
      })
      .then((payload: { coins?: CryptoAssetOption[] }) => setCoinCatalog(payload.coins ?? []))
      .catch(() =>
        setCoinCatalog([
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
        ]),
      );
  }, [authenticated, coinCatalog.length]);
  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen((isOpen) => !isOpen);
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, []);
  useEffect(() => {
    const applySearch = (event: Event) => setOperationSearch((event as CustomEvent<string>).detail);
    window.addEventListener('crypto-operation-search', applySearch);
    return () => window.removeEventListener('crypto-operation-search', applySearch);
  }, []);
  useEffect(() => {
    if (['overview', 'operations', 'assets'].includes(activeNav)) {
      document.getElementById(activeNav)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [activeNav]);
  useEffect(() => {
    const route = routeFromPath(location.pathname);
    setActiveNav(route.nav);
    if ('section' in route && route.section) setSettingsSection(route.section);
    if ('create' in route && route.create) {
      if (!creatingOperation) initializeNewOperation();
      return;
    }
    if ('operationId' in route) {
      const operation = operations.find((item) => item.id === route.operationId);
      if (operation) {
        resetEditingOperation(operation);
      } else if (operations.length) {
        navigate('/operations', { replace: true });
      }
      return;
    }
    setCreatingOperation(false);
    setEditingOperation(null);
  }, [
    location.pathname,
    navigate,
    operations,
    creatingOperation,
    initializeNewOperation,
    resetEditingOperation,
    setCreatingOperation,
    setEditingOperation,
  ]);
  const portfolio = portfolioSummaryQuery.data;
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
  const value = portfolio?.value ?? 0;
  const invested = portfolio?.invested ?? 0;
  const portfolioChange = portfolio?.change ?? 0;
  const portfolioChangePercent = portfolio?.changePercent ?? 0;
  const assetName = (symbol: string) =>
    coinCatalog.find((coin) => coin.symbol === symbol)?.name ?? symbol;
  const assetLogo = (symbol: string) =>
    coinCatalog.find((coin) => coin.symbol === symbol)?.imageUrl;
  async function remove(id: string) {
    setDeletePending(true);
    try {
      const response = await fetch(`/api/operations/${id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error(t('dashboard.deleteOperationError'));
      await load();
      toast.success(t('dashboard.operationDeleted'));
      setDeleteOperationTarget(null);
    } catch {
      toast.error(t('dashboard.deleteOperationError'));
    } finally {
      setDeletePending(false);
    }
  }
  async function removeSelectedOperations() {
    const selected = operations.filter((operation) => operationRowSelection[operation.id]);
    if (!selected.length) return;
    setDeletePending(true);
    try {
      const responses = await Promise.all(
        selected.map((operation) => fetch(`/api/operations/${operation.id}`, { method: 'DELETE' })),
      );
      if (responses.some((response) => !response.ok))
        throw new Error(t('dashboard.deleteSelectedError'));
      toast.success(t('dashboard.operationsDeleted', { count: selected.length }));
      setDeleteSelectedOpen(false);
      setOperationRowSelection({});
      await load();
    } catch {
      toast.error(t('dashboard.deleteSelectedError'));
    } finally {
      setDeletePending(false);
    }
  }
  function exportSelectedOperations() {
    const selected = operations.filter((operation) => operationRowSelection[operation.id]);
    if (!selected.length) return;
    downloadOperationsExcel(
      selected.map((operation) => ({
        ...operation,
        typeName: operationTypes.find((type) => type.code === operation.type)?.name,
      })),
      language,
      {
        asset: t('dashboard.operationAsset'),
        type: t('dashboard.type'),
        date: t('dashboard.date'),
        quantity: t('dashboard.quantity'),
        unitPrice: `${t('dashboard.unitPrice')} (${displayCurrency})`,
        fee: `${t('operation.fee')} (${displayCurrency})`,
        total: `${t('dashboard.total')} (${displayCurrency})`,
        notes: t('operation.notes'),
        buy: t('dashboard.buy'),
        sell: t('dashboard.sell'),
      },
      currencyMultiplier,
    );
  }

  async function updateDisplayCurrency(currency: Currency) {
    if (currency === displayCurrency) return;
    try {
      const response = await fetch('/api/v1/auth/me/currency', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currency }),
      });
      if (!response.ok) throw new Error('CURRENCY_PREFERENCE_SAVE_FAILED');
    } catch {
      toast.error(t('settings.currencySaveError'));
      return;
    }
    setDisplayCurrency(currency);
    setUser((current) => (current ? { ...current, currency } : current));
    toast.success(t('settings.currencySaved'));
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['portfolio', 'summary'] }),
      queryClient.invalidateQueries({ queryKey: ['prices', 'eur-usd-exchange-rate'] }),
      queryClient.invalidateQueries({ queryKey: ['prices', 'operation-quote'] }),
      queryClient.invalidateQueries({ queryKey: ['prices', 'current-operation-quote'] }),
    ]);
  }

  const filteredOperations = useMemo(
    () =>
      operations.filter(
        (op) =>
          (!operationFilters.types.length ||
            operationFilters.types.includes(
              operationTypes.find((type) => type.code === op.type)?.effect ?? op.type,
            )) &&
          (!operationFilters.symbols.length || operationFilters.symbols.includes(op.symbol)) &&
          (!operationFilters.dateFrom || op.date >= operationFilters.dateFrom) &&
          (!operationFilters.dateTo || op.date <= operationFilters.dateTo) &&
          `${op.symbol} ${op.type} ${operationTypes.find((type) => type.code === op.type)?.name ?? ''} ${op.notes}`
            .toLowerCase()
            .includes(operationSearch.toLowerCase()),
      ),
    [operations, operationSearch, operationTypes, operationFilters],
  );
  const operationColumns = useMemo<ColumnDef<Operation>[]>(() => {
    const sortable = (
      key: string,
      label: string,
      getValue: (operation: Operation) => string | number,
    ) => ({
      id: key,
      accessorFn: getValue,
      header: ({ column }: { column: import('@tanstack/react-table').Column<Operation> }) => (
        <button
          type="button"
          className="-ml-3 inline-flex h-8 cursor-pointer items-center gap-2 rounded-md px-3 text-xs font-medium hover:bg-accent"
          onClick={column.getToggleSortingHandler()}
        >
          {label}
          <ChevronsUpDown className="size-3.5 text-muted-foreground" />
        </button>
      ),
    });
    return [
      {
        id: 'select',
        enableSorting: false,
        header: ({ table }) => (
          <Checkbox
            aria-label={t('dashboard.selectAllOperations')}
            checked={
              table.getIsAllPageRowsSelected() ||
              (table.getIsSomePageRowsSelected() && 'indeterminate')
            }
            onCheckedChange={(checked) => table.toggleAllPageRowsSelected(!!checked)}
          />
        ),
        cell: ({ row }) => (
          <Checkbox
            aria-label={t('dashboard.selectOperation')}
            checked={row.getIsSelected()}
            onCheckedChange={(checked) => row.toggleSelected(!!checked)}
          />
        ),
      },
      sortable('symbol', t('dashboard.operationAsset'), (operation) => operation.symbol),
      sortable('type', t('dashboard.type'), (operation) => operation.type),
      sortable('date', t('dashboard.date'), (operation) => operation.date),
      sortable('quantity', t('dashboard.quantity'), (operation) => Number(operation.quantity)),
      sortable('unitPriceEur', t('dashboard.unitPrice'), (operation) =>
        Number(operation.unitPriceEur),
      ),
      sortable(
        'marketChange',
        t('dashboard.operationChange'),
        (operation) =>
          portfolio?.operationPriceChanges[operation.id]?.percent ?? Number.NEGATIVE_INFINITY,
      ),
      sortable(
        'total',
        t('dashboard.total'),
        (operation) => portfolio?.operationTotals[operation.id] ?? Number.NEGATIVE_INFINITY,
      ),
      { id: 'actions', enableSorting: false, header: '' },
    ];
  }, [portfolio, t]);
  // TanStack Table's stateful API is intentionally used outside React Compiler memoization.
  // oxlint-disable-next-line react(incompatible-library)
  const operationsTable = useReactTable({
    data: filteredOperations,
    columns: operationColumns,
    state: { sorting: operationSorting, rowSelection: operationRowSelection },
    onSortingChange: setOperationSorting,
    onRowSelectionChange: setOperationRowSelection,
    getRowId: (operation) => operation.id,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    autoResetPageIndex: false,
    initialState: { pagination: { pageSize: 10 } },
  });
  const availableOperationTypes = editingOperation
    ? operationTypes.filter((type) => {
        const isCurrentType = type.code === editingOperation.type;
        const belongsToOperationOwner = type.ownerId === (editingOperation.ownerId ?? null);
        const duplicatesCurrentDefault =
          !isCurrentType &&
          type.isDefault &&
          operationTypes.some(
            (candidate) =>
              candidate.code === editingOperation.type &&
              candidate.isDefault &&
              candidate.effect === type.effect,
          );
        return (belongsToOperationOwner || isCurrentType) && !duplicatesCurrentDefault;
      })
    : operationTypes.filter((type) => type.ownerId === user?.id);
  const navTo = (id: string, setting?: 'profile' | 'account' | 'application') => {
    const section = setting ?? 'profile';
    const paths: Record<string, string> = {
      overview: '/',
      operations: '/operations',
      assets: '/assets',
      assistant: '/assistant',
      settings: `/settings/${section}`,
      users: '/admin/users',
      roles: '/admin/roles',
      permissions: '/admin/permissions',
    };
    navigate(paths[id] ?? '/');
  };
  const completeSignOut = async (navigateAfter = true) => {
    await fetch('/api/v1/auth/logout', { method: 'POST' });
    setUser(null);
    setAuthenticated(false);
    if (navigateAfter) navigate('/');
  };
  const signOut = async () => {
    if (operationEditor.isDirty) {
      setPendingSignOut(true);
      navigate('/');
      return;
    }
    await completeSignOut();
  };
  const isAdmin = user?.roles.includes('admin') ?? false;
  const selectedTheme = localStorage.getItem('crypto-theme') ?? 'light';
  const setTheme = (theme: 'light' | 'dark' | 'system') => {
    localStorage.setItem('crypto-theme', theme);
    setDarkMode(
      theme === 'dark' ||
        (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches),
    );
  };
  const updateAccentColor = (color: string) => {
    setAccentColor(color);
    localStorage.setItem('crypto-accent-color', color);
  };
  const primaryHsl = (() => {
    const hex = accentColor.replace('#', '');
    const values = [0, 2, 4].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255);
    const max = Math.max(...values),
      min = Math.min(...values);
    const lightness = (max + min) / 2;
    let hue = 0,
      saturation = 0;
    if (max !== min) {
      const delta = max - min;
      saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
      if (max === values[0])
        hue = (values[1] - values[2]) / delta + (values[1] < values[2] ? 6 : 0);
      else if (max === values[1]) hue = (values[2] - values[0]) / delta + 2;
      else hue = (values[0] - values[1]) / delta + 4;
      hue /= 6;
    }
    return `${Math.round(hue * 360)} ${Math.round(saturation * 100)}% ${Math.round(lightness * 100)}%`;
  })();
  const primaryForeground =
    Number(primaryHsl.split(' ')[2].replace('%', '')) > 58 ? '222 84% 5%' : '0 0% 100%';

  if (checkingSession)
    return (
      <div className="auth-loading">
        <span className="brand-icon">
          <Coins size={20} />
        </span>
      </div>
    );
  if (!authenticated)
    return (
      <LoginPage
        onLogin={(nextUser) => {
          setDisplayCurrency(nextUser.currency ?? Currency.EUR);
          setUser({
            ...nextUser,
            avatar: nextUser.avatar ?? localStorage.getItem(`crypto-avatar:${nextUser.id}`),
          });
          setAuthenticated(true);
          const oauthReturn = new URLSearchParams(window.location.search).get('mcp_oauth_return');
          if (oauthReturn?.startsWith('/api/oauth/authorize?')) window.location.assign(oauthReturn);
        }}
      />
    );

  return (
    <div
      className={`admin-frame${darkMode ? ' dark' : ''}`}
      data-theme={darkMode ? 'dark' : 'light'}
      style={
        {
          '--primary': primaryHsl,
          '--primary-foreground': primaryForeground,
          '--ring': primaryHsl,
          '--sidebar-primary': primaryHsl,
          '--sidebar-ring': primaryHsl,
        } as React.CSSProperties
      }
    >
      <SidebarProvider>
        <AppSidebar
          user={user}
          activeNav={activeNav}
          operationCount={operations.length}
          onNavigate={navTo}
          onNotifications={() => setNotificationsOpen(true)}
        />
        <SidebarInset className="admin-main min-w-0">
          <header className="admin-header">
            <HeaderSidebarToggle label={t('header.openNavigation')} />
            <div className="breadcrumbs">
              <span>{t('header.workspace')}</span>
              <b>/</b>
              <strong>
                {activeNav === 'settings'
                  ? t('settings.title')
                  : activeNav === 'users'
                    ? t('nav.users')
                    : activeNav === 'roles'
                      ? t('nav.roles')
                      : activeNav === 'permissions'
                        ? t('nav.permissions')
                        : activeNav === 'operations'
                          ? t('nav.operations')
                          : activeNav === 'assets'
                            ? t('nav.assets')
                            : activeNav === 'assistant'
                              ? t('nav.assistant')
                              : t('nav.summary')}
              </strong>
            </div>
            <div className="header-actions min-w-0">
              <Button
                type="button"
                variant="outline"
                className="relative h-8 w-[min(36vw,220px)] min-w-[110px] shrink justify-start whitespace-nowrap rounded-md bg-muted/25 text-sm font-normal text-muted-foreground shadow-none hover:bg-muted/50 sm:pr-12 md:w-40 lg:w-56 xl:w-64"
                onClick={() => setCommandOpen(true)}
                aria-label={t('header.searchLabel')}
              >
                <Search
                  aria-hidden="true"
                  className="absolute left-1.5 top-1/2 size-4 -translate-y-1/2"
                />
                <span className="ml-3 min-w-0 truncate whitespace-nowrap">
                  {t('header.search')}
                </span>
                <kbd className="pointer-events-none absolute right-[0.3rem] top-[0.3rem] hidden h-5 select-none items-center gap-1 rounded border bg-muted px-1.5 font-mono text-[10px] font-medium opacity-100 sm:flex">
                  <span className="text-xs">⌘</span>K
                </kbd>
              </Button>
              <button
                className="header-icon shrink-0"
                aria-label={t('header.notifications')}
                onClick={() => setNotificationsOpen(true)}
              >
                <Bell size={17} />
                {notificationUnread && <i />}
              </button>
              <DropdownMenu modal={false}>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-8 shrink-0 rounded-full"
                    aria-label={t('header.toggleTheme')}
                  >
                    {darkMode ? <Moon /> : <Sun />}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="min-w-36">
                  {(['light', 'dark', 'system'] as const).map((theme) => (
                    <DropdownMenuItem key={theme} onSelect={() => setTheme(theme)}>
                      {theme === 'light' ? <Sun /> : theme === 'dark' ? <Moon /> : <Monitor />}
                      <span className="flex-1">
                        {t(
                          theme === 'light'
                            ? 'settings.themeLight'
                            : theme === 'dark'
                              ? 'settings.themeDark'
                              : 'settings.themeSystem',
                        )}
                      </span>
                      {selectedTheme === theme && <Check className="size-4 text-primary" />}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <LanguageSwitcher />
              <span className="header-divider" />
              <details className="profile-menu">
                <summary aria-label={t('header.profileMenu')}>
                  <Avatar className="size-8">
                    <AvatarImage src={user?.avatar ?? undefined} alt={user?.name} />
                    <AvatarFallback>{(user?.name ?? 'A').slice(0, 1).toUpperCase()}</AvatarFallback>
                  </Avatar>
                </summary>
                <div className="profile-popover">
                  <b>{user?.name}</b>
                  <small>{user?.email}</small>
                  <button onClick={() => navTo('settings', 'profile')}>
                    <CircleDollarSign size={14} />
                    {t('header.profile')}
                  </button>
                  <button onClick={() => navTo('settings', 'account')}>
                    <Settings size={14} />
                    {t('header.account')}
                  </button>
                  <button onClick={() => void signOut()}>
                    <LogOut size={14} />
                    {t('header.signOut')}
                  </button>
                </div>
              </details>
            </div>
          </header>
          <main className="shell flex flex-col gap-6">
            {activeNav === 'settings' ? (
              <SettingsPage
                key={settingsSection}
                user={user}
                theme={selectedTheme}
                setTheme={setTheme}
                setLanguage={setLanguage}
                signOut={signOut}
                initialSection={settingsSection}
                accentColor={accentColor}
                setAccentColor={updateAccentColor}
                currency={displayCurrency}
                setCurrency={updateDisplayCurrency}
                eurUsdRate={eurUsdRate}
                eurUsdRateDate={eurUsdRateData?.date ?? null}
                coinCatalog={coinCatalog}
              />
            ) : activeNav === 'users' && isAdmin ? (
              <AdminManagement />
            ) : activeNav === 'assistant' ? (
              <AssistantPage />
            ) : editingOperation || creatingOperation ? (
              <OperationEditor
                editingOperation={editingOperation}
                creatingOperation={creatingOperation}
                form={form}
                setForm={setForm}
                error={error}
                onSubmit={(event) => void save(event)}
                onClose={closeOperationEditor}
                availableOperationTypes={availableOperationTypes}
                coinCatalog={coinCatalog}
                personalSymbols={[...new Set(operations.map((operation) => operation.symbol))]}
                displayCurrency={displayCurrency}
                manualPriceEnabled={manualPriceEnabled}
                setManualPriceEnabled={setManualPriceEnabled}
                manualUnitPriceInput={manualUnitPriceInput}
                setManualUnitPriceInput={setManualUnitPriceInput}
                currencyMultiplier={currencyMultiplier}
                formatCurrencyInput={formatCurrencyInput}
                displayedUnitPrice={displayedUnitPrice}
                quote={operationQuoteQuery.data}
                quotePending={operationQuoteQuery.isPending}
                feeEurInput={feeEurInput}
                setFeeEurInput={setFeeEurInput}
                currencyInputToEur={currencyInputToEur}
                formatCurrency={formatCurrency}
                assetName={assetName}
                assetLogo={assetLogo}
                currentOperationPrice={currentOperationPrice}
                currentQuotePending={currentOperationQuoteQuery.isPending}
                manageTypes={manageTypes}
                setManageTypes={setManageTypes}
                editingType={editingType}
                typeDraft={typeDraft}
                setTypeDraft={setTypeDraft}
                onSaveType={() => void saveOperationType()}
                onEditType={startEditType}
                onCancelEditType={() => {
                  setEditingType(null);
                  setTypeDraft({ name: '', effect: 'BUY', color: '#16a34a' });
                }}
                userEmail={user?.email ?? ''}
                hasUnsavedChanges={operationEditor.isDirty}
              />
            ) : (
              <>
                {activeNav === 'overview' && (
                  <DashboardPage
                    error={error}
                    value={value}
                    invested={invested}
                    change={portfolioChange}
                    changePercent={portfolioChangePercent}
                    operationCount={operations.length}
                    holdings={holdings}
                    trackedSymbols={trackedSymbols}
                    quoteHistory={quoteHistory}
                    prices={prices.prices}
                    operationsByMonth={operationsByMonth}
                    activityMonths={activityMonths}
                    onActivityMonthsChange={setActivityMonths}
                    pricesRefreshing={pricesRefreshing}
                    formatCurrency={formatCurrency}
                    formatPortfolioCurrency={formatPortfolioCurrency}
                    assetLogo={assetLogo}
                    assetName={assetName}
                    compositionColors={portfolioCompositionColors}
                    onCreateOperation={createOperation}
                    onViewAssets={() => navTo('assets')}
                    onRefreshPrices={() => void load(true)}
                  />
                )}
                {activeNav !== 'overview' && error && <div className="error">{error}</div>}
                {activeNav === 'assets' && (
                  <AssetsPage
                    trackedSymbols={trackedSymbols}
                    holdings={holdings}
                    holdingsBySymbol={holdingsBySymbol}
                    prices={prices.prices}
                    currencyMultiplier={currencyMultiplier}
                    pricesRefreshing={pricesRefreshing}
                    portfolioValue={value}
                    portfolioChange={portfolioChange}
                    portfolioChangePercent={portfolioChangePercent}
                    formatPortfolioCurrency={formatPortfolioCurrency}
                    formatSelectedCurrency={formatSelectedCurrency}
                    assetLogo={assetLogo}
                    assetName={assetName}
                    onRefresh={() => void load(true)}
                    onOpenSettings={() => navTo('settings', 'application')}
                    onCreateOperation={createOperation}
                    compositionColors={portfolioCompositionColors}
                    operations={operations}
                    operationTypes={operationTypes}
                    quoteHistory={quoteHistory}
                  />
                )}
                {activeNav === 'operations' && (
                  <OperationsPage
                    operations={operations}
                    operationTypes={operationTypes}
                    operationPriceChanges={portfolio?.operationPriceChanges ?? {}}
                    operationTotals={portfolio?.operationTotals ?? {}}
                    table={operationsTable}
                    search={operationSearch}
                    onSearchChange={setOperationSearch}
                    filters={operationFilters}
                    onFiltersChange={setOperationFilters}
                    onClearFilters={() => {
                      setOperationFilters({ types: [], symbols: [], dateFrom: '', dateTo: '' });
                      operationsTable.setPageIndex(0);
                    }}
                    selectedCount={Object.values(operationRowSelection).filter(Boolean).length}
                    onClearSelection={() => setOperationRowSelection({})}
                    onDeleteSelected={() => setDeleteSelectedOpen(true)}
                    onExportSelected={exportSelectedOperations}
                    onCreate={createOperation}
                    onEdit={editOperation}
                    onDelete={setDeleteOperationTarget}
                    importOpen={importPurchasesOpen}
                    onImportOpenChange={setImportPurchasesOpen}
                    onImported={() => void load()}
                    assetLogo={assetLogo}
                    formatCurrency={formatCurrency}
                    formatPortfolioCurrency={formatPortfolioCurrency}
                    userEmail={user?.email ?? ''}
                  />
                )}
              </>
            )}
          </main>
        </SidebarInset>
      </SidebarProvider>
      <GlobalCommandMenu
        open={commandOpen}
        onOpenChange={setCommandOpen}
        operations={operations}
        isAdmin={isAdmin}
        onNavigate={navTo}
        onThemeChange={setTheme}
      />
      <NotificationSlideout
        isOpen={notificationsOpen}
        unread={notificationUnread}
        onUnreadChange={setNotificationUnread}
        onClose={() => setNotificationsOpen(false)}
        onSettings={() => navTo('settings', 'profile')}
        formatCurrency={formatCurrency}
        formatSelectedCurrency={formatSelectedCurrency}
      />
      <ConfirmActionDialog
        open={deleteOperationTarget !== null}
        title={t('dashboard.deleteOperation')}
        description={t('dashboard.confirmDelete')}
        cancelLabel={t('admin.cancel')}
        confirmLabel={t('admin.delete')}
        busy={deletePending}
        onOpenChange={(open) => {
          if (!open && !deletePending) setDeleteOperationTarget(null);
        }}
        onConfirm={() => {
          if (deleteOperationTarget) void remove(deleteOperationTarget);
        }}
      />
      <ConfirmActionDialog
        open={deleteSelectedOpen}
        title={t('dashboard.deleteSelected')}
        description={t('dashboard.confirmDeleteSelected', {
          count: operations.filter((operation) => operationRowSelection[operation.id]).length,
        })}
        cancelLabel={t('admin.cancel')}
        confirmLabel={t('admin.delete')}
        busy={deletePending}
        onOpenChange={(open) => {
          if (!open && !deletePending) setDeleteSelectedOpen(false);
        }}
        onConfirm={() => void removeSelectedOperations()}
      />
      <ConfirmActionDialog
        open={blocker.state === 'blocked'}
        title={t('operation.unsavedChangesTitle')}
        description={t('operation.unsavedChangesDescription')}
        cancelLabel={t('operation.keepEditing')}
        confirmLabel={t('operation.discardChanges')}
        onOpenChange={(open) => {
          if (!open && blocker.state === 'blocked') {
            blocker.reset();
            setPendingSignOut(false);
          }
        }}
        onConfirm={() => {
          if (blocker.state === 'blocked') {
            blocker.proceed();
            if (pendingSignOut) {
              setPendingSignOut(false);
              void completeSignOut(false);
            }
          }
        }}
      />
    </div>
  );
}
