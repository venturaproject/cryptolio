import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { BrowserRouter, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  Check,
  CircleDollarSign,
  Coins,
  Copy,
  Download,
  Eye,
  EyeOff,
  LogOut,
  Monitor,
  Moon,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Trash2,
  WalletCards,
  ChevronsUpDown,
  Pencil,
  ChevronLeft,
  TrendingUp,
  TrendingDown,
  Upload,
} from 'lucide-react';
// Vite applies these stylesheets through intentional side-effect imports.
// oxlint-disable-next-line import/no-unassigned-import
import './login.css';
// oxlint-disable-next-line import/no-unassigned-import
import './action-colors.css';
import { useI18n } from '../i18n/context';
import { Currency } from '../domain/currency';
import McpConsentPage from './McpConsentPage';
import SettingsPage from './SettingsPage';
import AdminManagement from './AdminManagement';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../components/ui/dropdown-menu';
import { AppSidebar } from '../components/layout/app-sidebar';
import { LanguageSwitcher } from '../components/layout/language-switcher';
import { NotificationSlideout } from '../components/layout/notification-slideout';
import {
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from '../components/ui/sidebar';
import { StatCard } from '../components/dashboard/stat-card';
import { OperationVolumeChart } from '../components/dashboard/operation-volume-chart';
import { FeaturedNewsCard } from '../components/dashboard/featured-news-card';
import { QuoteTrend } from '../components/dashboard/quote-trend';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table';
import { Button } from '../components/ui/button';
import { QRCodeSVG } from 'qrcode.react';
import {
  flexRender,
  useReactTable,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  type ColumnDef,
  type RowSelectionState,
  type SortingState,
} from '@tanstack/react-table';
import { DataTablePagination } from '../components/data-table/data-table-pagination';
import { DataTableViewOptions } from '../components/data-table/data-table-view-options';
import { Avatar, AvatarFallback, AvatarImage } from '../components/ui/avatar';
import { GlobalCommandMenu } from '../components/layout/global-command-menu';
import { Checkbox } from '../components/ui/checkbox';
import { OperationsBulkActions } from '../components/data-table/operations-bulk-actions';
import { downloadOperationsExcel } from '../lib/export-operations';
import { DatePicker } from '../components/ui/date-picker';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import { AssetSelector, type CryptoAssetOption } from '../components/operations/asset-selector';
import { OperationPriceComparison } from '../components/operations/operation-price-comparison';
import { ImportPurchasesDialog } from '../components/operations/import-purchases-dialog';
import {
  OperationFilters,
  type OperationFilterValues,
} from '../components/operations/operation-filters';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';
import { Badge } from '../components/ui/badge';
import { ConfirmActionDialog } from '../components/ui/confirm-action-dialog';

type Operation = {
  id: string;
  type: string;
  symbol: string;
  date: string;
  quantity: string;
  unitPriceEur: string;
  unitPrice?: number;
  feeEur: string;
  notes: string;
  ownerId?: string | null;
  priceQuotedAt?: string | null;
  priceQuoteSource?: string | null;
};
type OperationType = {
  code: string;
  name: string;
  effect: 'BUY' | 'SELL';
  color: string | null;
  ownerId: string | null;
  isDefault: boolean;
};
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
type UserInfo = {
  id: string;
  name: string;
  email: string;
  roles: string[];
  avatar?: string | null;
  mfaEnabled?: boolean;
  currency?: Currency;
};
const quantityFmt = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 });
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
  if (pathname === '/settings/account') return { nav: 'settings', section: 'account' as const };
  if (pathname === '/settings/application')
    return { nav: 'settings', section: 'application' as const };
  if (pathname.startsWith('/settings')) return { nav: 'settings', section: 'profile' as const };
  if (pathname === '/admin/roles') return { nav: 'roles' };
  if (pathname === '/admin/permissions') return { nav: 'permissions' };
  if (pathname.startsWith('/admin')) return { nav: 'users' };
  return { nav: 'overview' };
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

function CryptoLogo({ symbol, src }: { symbol: string; src?: string | null }) {
  return (
    <span
      aria-hidden="true"
      className="relative inline-flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-[10px] font-semibold text-muted-foreground"
    >
      {symbol.slice(0, 1)}
      {src && (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          className="absolute inset-0 size-full rounded-full bg-background object-contain"
          onError={(event) => {
            event.currentTarget.style.display = 'none';
          }}
        />
      )}
    </span>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AppRouter />
    </BrowserRouter>
  );
}

function AppRouter() {
  const location = useLocation();
  return location.pathname === '/oauth/consent' ? <McpConsentPage /> : <AppContent />;
}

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
  const [operationTypes, setOperationTypes] = useState<OperationType[]>([]);
  const [manageTypes, setManageTypes] = useState(false);
  const [editingType, setEditingType] = useState<OperationType | null>(null);
  const [typeDraft, setTypeDraft] = useState({
    name: '',
    effect: 'BUY' as 'BUY' | 'SELL',
    color: '#16a34a',
  });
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
  const [todayUtc] = useState(() => new Date().toISOString().slice(0, 10));
  const [editingOperation, setEditingOperation] = useState<Operation | null>(null);
  const [creatingOperation, setCreatingOperation] = useState(false);
  const [importPurchasesOpen, setImportPurchasesOpen] = useState(false);
  const [manualPriceEnabled, setManualPriceEnabled] = useState(false);
  const [manualUnitPriceInput, setManualUnitPriceInput] = useState('');
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    type: 'BUY',
    symbol: 'DOGE',
    date: new Date().toISOString().slice(0, 10),
    quantity: '',
    unitPriceEur: '',
    notes: '',
  });
  const [feeEurInput, setFeeEurInput] = useState('0');
  const operationQuoteQuery = useQuery({
    queryKey: ['prices', 'operation-quote', form.symbol, form.date],
    enabled:
      creatingOperation &&
      !editingOperation &&
      !manualPriceEnabled &&
      Boolean(form.symbol && form.date),
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const params = new URLSearchParams({ symbol: form.symbol, date: form.date });
      const response = await fetch(`/api/prices/quote?${params}`);
      if (!response.ok) throw new Error('OPERATION_QUOTE_UNAVAILABLE');
      return (await response.json()) as {
        symbol: string;
        date: string;
        price: number;
        priceEur: number;
        currency: Currency;
        exchangeRate: number;
        quotedAt: string;
        source: 'coingecko-spot' | 'coingecko-daily';
      };
    },
  });
  const currentOperationQuoteQuery = useQuery({
    queryKey: ['prices', 'current-operation-quote', form.symbol, todayUtc],
    enabled: (creatingOperation || Boolean(editingOperation)) && Boolean(form.symbol),
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const params = new URLSearchParams({ symbol: form.symbol, date: todayUtc });
      const response = await fetch(`/api/prices/quote?${params}`);
      if (!response.ok) throw new Error('CURRENT_OPERATION_QUOTE_UNAVAILABLE');
      return (await response.json()) as { price: number; priceEur: number };
    },
  });
  const portfolioSummaryQuery = useQuery({
    queryKey: ['portfolio', 'summary'],
    enabled: authenticated,
    refetchInterval: 60_000,
    queryFn: async () => {
      const response = await fetch('/api/portfolio/summary');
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
  const displayedUnitPrice = manualPriceEnabled
    ? (() => {
        const value = Number(manualUnitPriceInput) / currencyMultiplier;
        return Number.isFinite(value) && value > 0 ? String(Number(value.toFixed(12))) : '';
      })()
    : editingOperation
      ? form.unitPriceEur
      : operationQuoteQuery.data?.priceEur == null
        ? ''
        : String(operationQuoteQuery.data.priceEur);
  const currentOperationPrice =
    currentOperationQuoteQuery.data?.priceEur ?? prices.prices[form.symbol] ?? null;
  const formOperationEffect =
    operationTypes.find((type) => type.code === form.type)?.effect ??
    (form.type === 'BUY' ? 'BUY' : 'SELL');
  const formOperationTypeName =
    operationTypes.find((type) => type.code === form.type)?.name ??
    (formOperationEffect === 'BUY' ? t('dashboard.buy') : t('dashboard.sell'));
  const formTotal =
    (Number(form.quantity) || 0) * (Number(displayedUnitPrice) || 0) +
    (formOperationEffect === 'BUY' ? 1 : -1) * (Number(feeEurInput) || 0);
  const load = useCallback(
    async (refreshQuotes = false) => {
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
        const symbols = [...new Set([...trackedSymbols, ...ops.map((o: Operation) => o.symbol)])];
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
      if (Array.isArray(symbols))
        setTrackedSymbols([...new Set(symbols.map((symbol) => symbol.toUpperCase()))]);
    };
    window.addEventListener('crypto-assets-updated', updateTracked);
    return () => window.removeEventListener('crypto-assets-updated', updateTracked);
  }, []);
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
      setEditingOperation(null);
      setCreatingOperation(true);
      return;
    }
    if ('operationId' in route) {
      const operation = operations.find((item) => item.id === route.operationId);
      if (operation) {
        setCreatingOperation(false);
        setEditingOperation(operation);
        setManualPriceEnabled(false);
        setManualUnitPriceInput('');
        setForm({
          type: operation.type,
          symbol: operation.symbol,
          date: operation.date,
          quantity: operation.quantity,
          unitPriceEur: operation.unitPriceEur,
          notes: operation.notes,
        });
        setFeeEurInput(operation.feeEur);
      } else if (operations.length) {
        navigate('/operations', { replace: true });
      }
      return;
    }
    setCreatingOperation(false);
    setEditingOperation(null);
  }, [formatCurrencyInput, location.pathname, navigate, operations]);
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
        { month: 'short' },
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
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (displayCurrency === Currency.USD && !Number.isFinite(eurUsdRate)) {
      setError(t('settings.currencyRateUnavailable'));
      return;
    }
    if (manualPriceEnabled && (!displayedUnitPrice || Number(displayedUnitPrice) <= 0)) {
      setError(t('operation.manualPriceInvalid'));
      return;
    }
    if (creatingOperation && !manualPriceEnabled && !operationQuoteQuery.data) {
      setError(t('operation.quoteUnavailable'));
      return;
    }
    const feeEur = feeEurInput.trim() ? feeEurInput : '0';
    if (!Number.isFinite(Number(feeEur)) || Number(feeEur) < 0) {
      setError(t('operation.saveError'));
      return;
    }
    const response = await fetch(
      editingOperation ? `/api/operations/${editingOperation.id}` : '/api/operations',
      {
        method: editingOperation ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          editingOperation
            ? {
                type: form.type,
                date: form.date,
                quantity: form.quantity,
                ...(manualPriceEnabled
                  ? { manualPrice: true, unitPriceEur: displayedUnitPrice }
                  : {}),
                feeEur,
                notes: form.notes,
              }
            : {
                type: form.type,
                symbol: form.symbol,
                date: form.date,
                quantity: form.quantity,
                ...(manualPriceEnabled
                  ? { manualPrice: true, unitPriceEur: displayedUnitPrice }
                  : {}),
                feeEur,
                notes: form.notes,
              },
        ),
      },
    );
    if (!response.ok) {
      setError(t('operation.saveError'));
      return;
    }
    setCreatingOperation(false);
    setEditingOperation(null);
    navigate('/operations');
    setForm({ ...form, quantity: '', unitPriceEur: '', notes: '' });
    setFeeEurInput('0');
    await load();
  }
  function editOperation(operation: Operation) {
    setCreatingOperation(false);
    setManageTypes(false);
    setEditingOperation(operation);
    setManualPriceEnabled(false);
    setManualUnitPriceInput('');
    navigate(`/operations/${encodeURIComponent(operation.id)}/edit`);
    setForm({
      type: operation.type,
      symbol: operation.symbol,
      date: operation.date,
      quantity: operation.quantity,
      unitPriceEur: operation.unitPriceEur,
      notes: operation.notes,
    });
    setFeeEurInput(operation.feeEur);
  }
  function createOperation() {
    setEditingOperation(null);
    setCreatingOperation(true);
    setManualPriceEnabled(false);
    setManualUnitPriceInput('');
    navigate('/operations/new');
    setError('');
    setForm({
      type: operationTypes.find((type) => type.effect === 'BUY')?.code ?? 'BUY',
      symbol: 'DOGE',
      date: new Date().toISOString().slice(0, 10),
      quantity: '',
      unitPriceEur: '',
      notes: '',
    });
    setFeeEurInput('0');
    setManageTypes(false);
    setEditingType(null);
  }
  async function saveOperationType() {
    const response = await fetch(
      editingType ? `/api/operations/types/${editingType.code}` : '/api/operations/types',
      {
        method: editingType ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(typeDraft),
      },
    );
    if (!response.ok) {
      setError(t('operation.typeSaveError'));
      return;
    }
    const types = (await fetch('/api/operations/types').then((result) =>
      result.json(),
    )) as OperationType[];
    setOperationTypes(types);
    const saved =
      types.find((type) => type.code === editingType?.code) ??
      types.find((type) => type.name === typeDraft.name.trim());
    if (saved && !editingType) setForm((current) => ({ ...current, type: saved.code }));
    setEditingType(null);
    setTypeDraft({ name: '', effect: 'BUY', color: '#16a34a' });
    setError('');
  }
  function startEditType(type: OperationType) {
    setEditingType(type);
    setTypeDraft({
      name: type.name,
      effect: type.effect,
      color: type.color ?? (type.effect === 'BUY' ? '#16a34a' : '#dc2626'),
    });
  }
  function closeOperationEditor() {
    setCreatingOperation(false);
    setManageTypes(false);
    setEditingOperation(null);
    setError('');
    navigate('/operations');
  }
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
    if (id === 'settings') setSettingsSection(section);
    setActiveNav(id);
    const paths: Record<string, string> = {
      overview: '/',
      operations: '/operations',
      assets: '/assets',
      settings: `/settings/${section}`,
      users: '/admin/users',
      roles: '/admin/roles',
      permissions: '/admin/permissions',
    };
    navigate(paths[id] ?? '/');
  };
  const signOut = async () => {
    await fetch('/api/v1/auth/logout', { method: 'POST' });
    setUser(null);
    setAuthenticated(false);
    navigate('/');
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
              />
            ) : activeNav === 'users' && isAdmin ? (
              <AdminManagement />
            ) : editingOperation || creatingOperation ? (
              <form onSubmit={(event) => void save(event)} className="grid gap-4">
                <div className="flex items-center gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    aria-label={t('operation.cancel')}
                    onClick={closeOperationEditor}
                  >
                    <ChevronLeft className="size-4" />
                  </Button>
                  <div className="min-w-0 flex-1">
                    <h1 className="text-2xl font-bold tracking-tight">
                      {t(editingOperation ? 'operation.editTitle' : 'operation.dialogTitle')}
                    </h1>
                    <p className="text-sm text-muted-foreground">
                      {editingOperation
                        ? `${editingOperation.symbol} · ${new Date(`${editingOperation.date}T12:00:00`).toLocaleDateString(language === 'es' ? 'es-ES' : 'en-US')}`
                        : t('operation.dialogDescription')}
                    </p>
                  </div>
                  <Button type="button" variant="outline" onClick={closeOperationEditor}>
                    {t('operation.cancel')}
                  </Button>
                  <Button
                    type="submit"
                    disabled={
                      creatingOperation &&
                      !manualPriceEnabled &&
                      (operationQuoteQuery.isPending || !operationQuoteQuery.data)
                    }
                  >
                    {editingOperation ? <Check className="size-4" /> : <Plus className="size-4" />}
                    {t(editingOperation ? 'operation.saveChanges' : 'operation.save')}
                  </Button>
                </div>
                {error && <div className="error">{error}</div>}
                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_350px]">
                  <Card>
                    <CardHeader>
                      <CardTitle>{t('operation.detailsTitle')}</CardTitle>
                      <CardDescription>{t('operation.dialogDescription')}</CardDescription>
                    </CardHeader>
                    <CardContent className="grid items-start gap-5 sm:grid-cols-2">
                      <label className="grid gap-2 text-sm font-medium">
                        {t('operation.type')}
                        <Select
                          value={form.type}
                          onValueChange={(type) => {
                            if (type === '__manage_types__') {
                              setManageTypes(true);
                              return;
                            }
                            setForm({ ...form, type });
                          }}
                        >
                          <SelectTrigger className="font-normal">
                            <SelectValue placeholder={t('operation.selectType')} />
                          </SelectTrigger>
                          <SelectContent>
                            {availableOperationTypes.map((type) => (
                              <SelectItem key={type.code} value={type.code}>
                                {type.name}
                              </SelectItem>
                            ))}
                            <SelectSeparator />
                            <SelectItem value="__manage_types__">
                              <span className="flex items-center gap-2">
                                <Pencil className="size-4" />
                                {t('operation.manageTypes')}
                              </span>
                            </SelectItem>
                          </SelectContent>
                        </Select>
                      </label>
                      <label className="grid gap-2 text-sm font-medium">
                        {t('operation.asset')}
                        <AssetSelector
                          value={form.symbol}
                          coins={coinCatalog}
                          disabled={!!editingOperation}
                          personalSymbols={[
                            ...new Set(operations.map((operation) => operation.symbol)),
                          ]}
                          onChange={(symbol) => setForm({ ...form, symbol })}
                        />
                      </label>
                      <label className="grid gap-2 text-sm font-medium">
                        {t('operation.date')}
                        <DatePicker
                          value={form.date}
                          onChange={(date) => setForm({ ...form, date })}
                        />
                        {editingOperation && (
                          <small className="font-normal text-muted-foreground">
                            {t('operation.quotedAssetDateEditableNote')}
                          </small>
                        )}
                      </label>
                      <label className="grid gap-2 text-sm font-medium">
                        {t('operation.quantity')}
                        <input
                          className="h-10 rounded-md border border-input bg-background px-3 font-normal"
                          required
                          type="number"
                          min="1"
                          step="1"
                          inputMode="numeric"
                          value={form.quantity}
                          onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                        />
                      </label>
                      <div className="grid gap-3">
                        <label className="grid gap-2 text-sm font-medium">
                          {t('operation.unitPrice')} ({displayCurrency})
                          <input
                            className={`h-10 rounded-md border border-input px-3 font-normal ${manualPriceEnabled ? 'bg-background' : 'cursor-not-allowed bg-muted text-muted-foreground'}`}
                            required
                            type="number"
                            min="0"
                            step="any"
                            readOnly={!manualPriceEnabled}
                            aria-readonly={!manualPriceEnabled}
                            value={
                              manualPriceEnabled
                                ? manualUnitPriceInput
                                : editingOperation
                                  ? String(
                                      editingOperation.unitPrice ??
                                        Number(form.unitPriceEur) * currencyMultiplier,
                                    )
                                  : formatCurrencyInput(displayedUnitPrice, 12)
                            }
                            onChange={(event) => setManualUnitPriceInput(event.target.value)}
                          />
                          {manualPriceEnabled ? (
                            <small className="font-normal text-muted-foreground">
                              {t('operation.manualPriceNote')}
                            </small>
                          ) : creatingOperation ? (
                            operationQuoteQuery.isPending ? (
                              <small className="font-normal text-muted-foreground">
                                {t('operation.quoteLoading')}
                              </small>
                            ) : operationQuoteQuery.data ? (
                              <small className="font-normal text-muted-foreground">
                                {t(
                                  operationQuoteQuery.data.source === 'coingecko-daily'
                                    ? 'operation.dailyQuoteNote'
                                    : 'operation.spotQuoteNote',
                                  {
                                    date: new Intl.DateTimeFormat(
                                      language === 'es' ? 'es-ES' : 'en-US',
                                      {
                                        dateStyle: 'medium',
                                        timeStyle: 'short',
                                        timeZone: 'UTC',
                                      },
                                    ).format(new Date(operationQuoteQuery.data.quotedAt)),
                                  },
                                )}
                              </small>
                            ) : (
                              <small className="font-normal text-destructive">
                                {t('operation.quoteUnavailable')}
                              </small>
                            )
                          ) : editingOperation?.priceQuoteSource === 'manual' ? (
                            <small className="font-normal text-muted-foreground">
                              {t('operation.manualPriceNote')}
                            </small>
                          ) : editingOperation?.priceQuotedAt ? (
                            <small className="font-normal text-muted-foreground">
                              {t(
                                editingOperation.priceQuoteSource === 'coingecko-daily'
                                  ? 'operation.dailyQuoteNote'
                                  : 'operation.spotQuoteNote',
                                {
                                  date: new Intl.DateTimeFormat(
                                    language === 'es' ? 'es-ES' : 'en-US',
                                    {
                                      dateStyle: 'medium',
                                      timeStyle: 'short',
                                      timeZone: 'UTC',
                                    },
                                  ).format(new Date(editingOperation.priceQuotedAt)),
                                },
                              )}
                            </small>
                          ) : (
                            <small className="font-normal text-muted-foreground">
                              {t('operation.quoteLegacyNote')}
                            </small>
                          )}
                        </label>
                        {(creatingOperation || editingOperation) && (
                          <label className="flex items-start gap-2 text-sm font-medium">
                            <Checkbox
                              checked={manualPriceEnabled}
                              onCheckedChange={(checked) => {
                                const enabled = checked === true;
                                setManualPriceEnabled(enabled);
                                setManualUnitPriceInput(
                                  enabled && editingOperation
                                    ? String(
                                        editingOperation.unitPrice ??
                                          Number(form.unitPriceEur) * currencyMultiplier,
                                      )
                                    : '',
                                );
                              }}
                            />
                            <span className="grid gap-1">
                              <span>
                                {t(
                                  editingOperation
                                    ? 'operation.manualPriceEditToggle'
                                    : 'operation.manualPriceToggle',
                                )}
                              </span>
                              <small className="font-normal text-muted-foreground">
                                {t('operation.manualPriceDescription')}
                              </small>
                            </span>
                          </label>
                        )}
                      </div>
                      <label className="grid gap-2 text-sm font-medium">
                        {t('operation.fee')} ({displayCurrency})
                        <input
                          className="h-10 rounded-md border border-input bg-background px-3 font-normal"
                          type="number"
                          min="0"
                          step="any"
                          value={formatCurrencyInput(feeEurInput)}
                          onChange={(e) => setFeeEurInput(currencyInputToEur(e.target.value))}
                        />
                      </label>
                      <label className="grid gap-2 text-sm font-medium sm:col-span-2">
                        {t('operation.notes')}
                        <textarea
                          className="min-h-24 rounded-md border border-input bg-background p-3 font-normal"
                          value={form.notes}
                          onChange={(e) => setForm({ ...form, notes: e.target.value })}
                        />
                      </label>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardHeader>
                      <CardTitle>{t('operation.summaryTitle')}</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4 text-sm">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <p className="text-muted-foreground">{t('operation.type')}</p>
                          <p className="font-semibold">{formOperationTypeName}</p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">{t('operation.date')}</p>
                          <p className="font-semibold">
                            {form.date
                              ? new Date(`${form.date}T12:00:00`).toLocaleDateString(
                                  language === 'es' ? 'es-ES' : 'en-US',
                                  { day: '2-digit', month: 'short', year: 'numeric' },
                                )
                              : '—'}
                          </p>
                        </div>
                      </div>
                      <div>
                        <p className="text-muted-foreground">{t('operation.asset')}</p>
                        <div className="mt-1 flex items-center gap-3">
                          {assetLogo(form.symbol) ? (
                            <img
                              src={assetLogo(form.symbol)!}
                              alt=""
                              className="size-9 rounded-full object-contain"
                            />
                          ) : (
                            <span className={`coin-mark ${form.symbol.toLowerCase()}`}>
                              {form.symbol.slice(0, 1) || '◆'}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="truncate font-semibold">{assetName(form.symbol)}</p>
                            <p className="text-xs text-muted-foreground">{form.symbol || '—'}</p>
                          </div>
                        </div>
                      </div>
                      <div>
                        <p className="text-muted-foreground">{t('operation.quantity')}</p>
                        <p className="font-semibold">{form.quantity || '—'}</p>
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <p className="text-muted-foreground">{t('operation.unitPrice')}</p>
                          <p className="font-semibold">
                            {Number(displayedUnitPrice) > 0
                              ? formatCurrency(Number(displayedUnitPrice))
                              : '—'}
                          </p>
                        </div>
                        <div>
                          <p className="text-muted-foreground">{t('operation.fee')}</p>
                          <p className="font-semibold">
                            {formatCurrency(Number(feeEurInput) || 0)}
                          </p>
                        </div>
                      </div>
                      <div>
                        <p className="text-muted-foreground">{t('operation.total')}</p>
                        <p className="text-lg font-bold">{formatCurrency(formTotal)}</p>
                      </div>
                      {formOperationEffect === 'BUY' && (
                        <div className="rounded-md border bg-muted/20 p-3 sm:col-span-2">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <p className="text-xs text-muted-foreground">
                                {t('operation.currentQuote')}
                              </p>
                              <p className="font-semibold">
                                {currentOperationPrice == null
                                  ? currentOperationQuoteQuery.isPending
                                    ? t('operation.quoteLoading')
                                    : '—'
                                  : formatCurrency(currentOperationPrice)}
                              </p>
                            </div>
                            {Number(displayedUnitPrice) > 0 && currentOperationPrice != null && (
                              <OperationPriceComparison
                                purchasePrice={Number(displayedUnitPrice)}
                                currentPrice={currentOperationPrice}
                                difference={currentOperationPrice - Number(displayedUnitPrice)}
                                percent={
                                  ((currentOperationPrice - Number(displayedUnitPrice)) /
                                    Number(displayedUnitPrice)) *
                                  100
                                }
                                purchaseLabel={t('operation.purchasePrice')}
                                currentLabel={t('operation.currentQuote')}
                                changeLabel={t('operation.priceChange')}
                                formatValue={formatCurrency}
                                locale={language === 'es' ? 'es-ES' : 'en-US'}
                              />
                            )}
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>
                <Dialog
                  open={manageTypes}
                  onOpenChange={(open) => {
                    setManageTypes(open);
                    if (!open) {
                      setEditingType(null);
                      setTypeDraft({ name: '', effect: 'BUY', color: '#16a34a' });
                    }
                  }}
                >
                  <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
                    <DialogHeader>
                      <DialogTitle>{t('operation.typesTitle')}</DialogTitle>
                      <DialogDescription>{t('operation.typesDescription')}</DialogDescription>
                    </DialogHeader>
                    <div className="space-y-5">
                      <div className="grid gap-3 rounded-md border p-4 sm:grid-cols-[minmax(0,1fr)_200px_110px_auto] sm:items-end">
                        <label className="grid gap-2 text-sm font-medium">
                          {t('operation.typeName')}
                          <input
                            className="h-10 rounded-md border border-input bg-background px-3 font-normal"
                            maxLength={80}
                            value={typeDraft.name}
                            onChange={(event) =>
                              setTypeDraft({ ...typeDraft, name: event.target.value })
                            }
                          />
                        </label>
                        <label className="grid gap-2 text-sm font-medium">
                          {t('operation.typeEffect')}
                          <Select
                            value={typeDraft.effect}
                            onValueChange={(effect: 'BUY' | 'SELL') =>
                              setTypeDraft({
                                ...typeDraft,
                                effect,
                                color:
                                  typeDraft.color || (effect === 'BUY' ? '#16a34a' : '#dc2626'),
                              })
                            }
                          >
                            <SelectTrigger className="font-normal">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="BUY">{t('operation.effectBuy')}</SelectItem>
                              <SelectItem value="SELL">{t('operation.effectSell')}</SelectItem>
                            </SelectContent>
                          </Select>
                        </label>
                        <label className="grid gap-2 text-sm font-medium">
                          {t('operation.badgeColor')}
                          <input
                            className="h-10 w-full cursor-pointer rounded-md border border-input bg-background p-1"
                            type="color"
                            value={typeDraft.color}
                            aria-label={t('operation.badgeColor')}
                            onChange={(event) =>
                              setTypeDraft({ ...typeDraft, color: event.target.value })
                            }
                          />
                        </label>
                        <div className="flex gap-2">
                          <Button
                            type="button"
                            disabled={!typeDraft.name.trim()}
                            onClick={() => void saveOperationType()}
                          >
                            {editingType ? t('operation.saveType') : t('operation.createType')}
                          </Button>
                          {editingType && (
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => {
                                setEditingType(null);
                                setTypeDraft({ name: '', effect: 'BUY', color: '#16a34a' });
                              }}
                            >
                              {t('operation.cancel')}
                            </Button>
                          )}
                        </div>
                      </div>
                      <div className="divide-y rounded-md border">
                        {availableOperationTypes.map((type) => (
                          <div key={type.code} className="flex items-center gap-3 p-3">
                            <span
                              className="size-3 rounded-full border"
                              style={{
                                backgroundColor:
                                  type.color ?? (type.effect === 'BUY' ? '#16a34a' : '#dc2626'),
                              }}
                            />
                            <span className="min-w-0 flex-1 truncate text-sm font-medium">
                              {type.name}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {t(
                                type.effect === 'BUY'
                                  ? 'operation.effectBuy'
                                  : 'operation.effectSell',
                              )}
                            </span>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => startEditType(type)}
                            >
                              <Pencil className="size-4" />
                              {t('operation.editType')}
                            </Button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </DialogContent>
                </Dialog>
              </form>
            ) : (
              <>
                {activeNav === 'overview' && (
                  <section
                    id="overview"
                    className="flex flex-col gap-4 pt-3 sm:flex-row sm:items-end sm:justify-between"
                  >
                    <div className="space-y-2">
                      <p className="text-sm font-medium text-muted-foreground">
                        {t('dashboard.eyebrow')}
                      </p>
                      <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
                        {t('dashboard.titleStart')}{' '}
                        <span className="text-primary">{t('dashboard.titleAccent')}</span>
                      </h1>
                      <p className="max-w-2xl text-sm text-muted-foreground">
                        {t('dashboard.description')}
                      </p>
                    </div>
                    <Button onClick={createOperation}>
                      <Plus className="size-4" />
                      {t('dashboard.newOperation')}
                    </Button>
                  </section>
                )}
                {error && <div className="error">{error}</div>}
                {activeNav === 'overview' && (
                  <>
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
                        value={`${portfolioChange >= 0 ? '+' : ''}${formatPortfolioCurrency(portfolioChange)}`}
                        description={`${portfolioChangePercent >= 0 ? '+' : ''}${portfolioChangePercent.toLocaleString(language === 'es' ? 'es-ES' : 'en-US', { maximumFractionDigits: 2 })}% ${t('dashboard.vsInvested')}`}
                        icon={portfolioChange >= 0 ? TrendingUp : TrendingDown}
                        tooltip={t('dashboard.performanceHelp')}
                        sparklineColor={portfolioChange >= 0 ? '#22c55e' : '#ef4444'}
                      />
                      <StatCard
                        title={t('dashboard.allOperations')}
                        value={String(operations.length)}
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
                          <Button variant="ghost" size="sm" onClick={() => navTo('assets')}>
                            {t('dashboard.viewAssets')}
                            <ArrowUpRight className="size-4" />
                          </Button>
                        </CardHeader>
                        <CardContent>
                          {holdings.length ? (
                            <div className="space-y-5">
                              {holdings.map((holding, index) => {
                                const { symbol } = holding;
                                const share = holding.compositionPercent;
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
                                          <span
                                            className={`coin-mark small ${symbol.toLowerCase()}`}
                                          >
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
                                          {share.toLocaleString(
                                            language === 'es' ? 'es-ES' : 'en-US',
                                            { maximumFractionDigits: 1 },
                                          )}
                                          %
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
                                          backgroundColor:
                                            portfolioCompositionColors[
                                              index % portfolioCompositionColors.length
                                            ],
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
                              <Button size="sm" onClick={createOperation}>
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
                            onClick={() => void load(true)}
                          >
                            <RefreshCw
                              className={`size-4${pricesRefreshing ? ' animate-spin' : ''}`}
                            />
                          </Button>
                        </CardHeader>
                        <CardContent className="space-y-1">
                          {trackedSymbols.length ? (
                            <>
                              <div className="flex items-center gap-2 px-2 pb-1 text-[9px] font-medium uppercase tracking-wide text-muted-foreground sm:gap-3">
                                <span className="min-w-0 flex-1" />
                                <span
                                  className="w-36 shrink-0 text-left"
                                  style={{ textAlign: 'left' }}
                                >
                                  {t('dashboard.trend24h')}
                                </span>
                                <span className="shrink-0 text-right">
                                  {t('dashboard.marketPrice')}
                                </span>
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
                                      <span
                                        className={`coin-mark small shrink-0 ${symbol.toLowerCase()}`}
                                      >
                                        {symbol.slice(0, 1)}
                                      </span>
                                    )}
                                    <div className="min-w-0">
                                      <p className="truncate text-sm font-semibold">
                                        {assetName(symbol)}
                                      </p>
                                      <p className="text-xs text-muted-foreground">{symbol}</p>
                                    </div>
                                  </div>
                                  <div
                                    className="w-36 shrink-0 text-left"
                                    style={{ textAlign: 'left' }}
                                  >
                                    <QuoteTrend
                                      points={quoteHistory[symbol] ?? []}
                                      locale={language === 'es' ? 'es-ES' : 'en-US'}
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
                                    {prices.prices[symbol] == null
                                      ? '—'
                                      : formatCurrency(prices.prices[symbol]!)}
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
                        title={t('dashboard.operationVolume')}
                        description={t('dashboard.operationVolumeDescription')}
                        buyLabel={t('dashboard.buy')}
                        sellLabel={t('dashboard.sell')}
                        emptyLabel={t('dashboard.operationVolumeEmpty')}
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
                )}
                {activeNav === 'assets' && (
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
                      <Button
                        variant="outline"
                        disabled={pricesRefreshing}
                        onClick={() => void load(true)}
                      >
                        <RefreshCw className={`size-4${pricesRefreshing ? ' animate-spin' : ''}`} />
                        {t('dashboard.update')}
                      </Button>
                    </section>
                    <section className="grid gap-4 sm:grid-cols-3">
                      <StatCard
                        title={t('dashboard.portfolioValue')}
                        value={formatPortfolioCurrency(value)}
                        description={t('dashboard.estimatedValue')}
                        icon={WalletCards}
                        tooltip={t('dashboard.estimatedValue')}
                        sparklineColor="#22c55e"
                      />
                      <StatCard
                        title={t('dashboard.performance')}
                        value={`${portfolioChange >= 0 ? '+' : ''}${formatPortfolioCurrency(portfolioChange)}`}
                        description={`${portfolioChangePercent >= 0 ? '+' : ''}${portfolioChangePercent.toLocaleString(language === 'es' ? 'es-ES' : 'en-US', { maximumFractionDigits: 2 })}% ${t('dashboard.vsInvested')}`}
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
                    <Card>
                      <CardHeader>
                        <CardTitle>{t('dashboard.watchlist')}</CardTitle>
                        <CardDescription>{t('dashboard.watchlistDescription')}</CardDescription>
                      </CardHeader>
                      <CardContent>
                        {trackedSymbols.length ? (
                          <div className="overflow-x-auto">
                            <Table className="min-w-[1280px] table-fixed">
                              <TableHeader>
                                <TableRow>
                                  <TableHead className="w-[24%]">
                                    {t('dashboard.operationAsset')}
                                  </TableHead>
                                  <TableHead className="w-[16%]">
                                    {t('dashboard.marketPrice')}
                                  </TableHead>
                                  <TableHead className="w-[17%]">
                                    {t('dashboard.averagePurchasePrice')}
                                  </TableHead>
                                  <TableHead className="w-[12%]">
                                    {t('dashboard.quantity')}
                                  </TableHead>
                                  <TableHead className="w-[19%]">
                                    {t('dashboard.estimatedGain')}
                                  </TableHead>
                                  <TableHead className="w-[12%] text-right">
                                    {t('dashboard.positionValue')}
                                  </TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {trackedSymbols.map((symbol) => {
                                  const holding = holdingsBySymbol.get(symbol);
                                  const euroQuote = prices.prices[symbol];
                                  const quote =
                                    euroQuote == null ? null : euroQuote * currencyMultiplier;
                                  const estimatedGain = holding?.gain ?? null;
                                  return (
                                    <TableRow key={symbol}>
                                      <TableCell>
                                        <div className="flex items-center gap-3">
                                          {assetLogo(symbol) ? (
                                            <img
                                              src={assetLogo(symbol)!}
                                              alt=""
                                              className="size-8 rounded-full"
                                            />
                                          ) : (
                                            <span
                                              className={`coin-mark small ${symbol.toLowerCase()}`}
                                            >
                                              {symbol.slice(0, 1)}
                                            </span>
                                          )}
                                          <span>
                                            <b>{assetName(symbol)}</b>
                                            <span className="ml-2 text-xs text-muted-foreground">
                                              {symbol}
                                            </span>
                                          </span>
                                        </div>
                                      </TableCell>
                                      <TableCell>
                                        {quote == null ? '—' : formatSelectedCurrency(quote)}
                                      </TableCell>
                                      <TableCell className="whitespace-nowrap">
                                        {holding
                                          ? formatPortfolioCurrency(holding.averageCost)
                                          : '—'}
                                      </TableCell>
                                      <TableCell>
                                        {holding ? quantityFmt.format(holding.quantity) : '—'}
                                      </TableCell>
                                      <TableCell className="whitespace-nowrap">
                                        {holding && quote != null && estimatedGain !== null ? (
                                          <div className="flex min-w-0 items-center gap-3">
                                            <OperationPriceComparison
                                              purchasePrice={holding.averageCost}
                                              currentPrice={quote}
                                              difference={holding.averageCostDifference ?? 0}
                                              percent={holding.averageCostChangePercent ?? 0}
                                              purchaseLabel={t('operation.averageCost')}
                                              currentLabel={t('operation.currentQuote')}
                                              changeLabel={t('dashboard.estimatedGain')}
                                              formatValue={formatPortfolioCurrency}
                                              locale={language === 'es' ? 'es-ES' : 'en-US'}
                                            />
                                            <p
                                              className={`whitespace-nowrap text-xs font-medium tabular-nums ${
                                                estimatedGain >= 0
                                                  ? 'text-emerald-600 dark:text-emerald-400'
                                                  : 'text-rose-600 dark:text-rose-400'
                                              }`}
                                            >
                                              {estimatedGain > 0 ? '+' : ''}
                                              {formatPortfolioCurrency(estimatedGain)}
                                            </p>
                                          </div>
                                        ) : (
                                          '—'
                                        )}
                                      </TableCell>
                                      <TableCell className="text-right font-semibold">
                                        {holding && quote != null
                                          ? formatPortfolioCurrency(holding.currentValue ?? 0)
                                          : '—'}
                                      </TableCell>
                                    </TableRow>
                                  );
                                })}
                              </TableBody>
                            </Table>
                          </div>
                        ) : (
                          <div className="py-10 text-center">
                            <p className="font-medium">{t('dashboard.watchlistEmpty')}</p>
                            <p className="mt-1 text-sm text-muted-foreground">
                              {t('dashboard.watchlistSetupHint')}
                            </p>
                            <Button
                              className="mt-4"
                              variant="outline"
                              onClick={() => navTo('settings', 'application')}
                            >
                              <Settings className="size-4" />
                              {t('nav.settings')}
                            </Button>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                    <Card>
                      <CardHeader>
                        <CardTitle>{t('dashboard.composition')}</CardTitle>
                        <CardDescription>{t('dashboard.netBalance')}</CardDescription>
                      </CardHeader>
                      <CardContent>
                        {holdings.length ? (
                          <div className="grid gap-x-8 sm:grid-cols-2">
                            {holdings.map((holding, index) => {
                              const { symbol } = holding;
                              const share = holding.compositionPercent;
                              const marketValue = holding.currentValue;
                              const gain = holding.gain;
                              return (
                                <div
                                  className="min-w-0 space-y-2 border-b py-3 text-sm"
                                  key={symbol}
                                >
                                  <div className="flex min-w-0 items-center gap-3">
                                    {assetLogo(symbol) ? (
                                      <img
                                        src={assetLogo(symbol)!}
                                        alt=""
                                        className="size-8 rounded-full"
                                      />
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
                                        {marketValue == null
                                          ? '—'
                                          : formatPortfolioCurrency(marketValue)}
                                      </strong>
                                      <p className="text-xs text-muted-foreground">
                                        {share.toLocaleString(
                                          language === 'es' ? 'es-ES' : 'en-US',
                                          {
                                            maximumFractionDigits: 1,
                                          },
                                        )}
                                        % {t('dashboard.portfolioValue')}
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
                                        backgroundColor:
                                          portfolioCompositionColors[
                                            index % portfolioCompositionColors.length
                                          ],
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
                            <p className="text-sm text-muted-foreground">
                              {t('dashboard.holdingsEmpty')}
                            </p>
                            <Button size="sm" onClick={createOperation}>
                              <Plus className="size-4" />
                              {t('dashboard.addOperation')}
                            </Button>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </>
                )}
                {activeNav === 'operations' && (
                  <>
                    <ImportPurchasesDialog
                      open={importPurchasesOpen}
                      onOpenChange={setImportPurchasesOpen}
                      onImported={() => void load()}
                    />
                    <section
                      id="operations"
                      className="flex flex-col gap-4 pt-3 sm:flex-row sm:items-end sm:justify-between"
                    >
                      <div className="space-y-2">
                        <p className="text-sm font-medium text-muted-foreground">
                          {t('dashboard.activityEyebrow')}
                        </p>
                        <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
                          {t('dashboard.operationsTitle')}
                        </h1>
                        <p className="max-w-2xl text-sm text-muted-foreground">
                          {t('dashboard.operationsSubtitle')}
                        </p>
                      </div>
                    </section>
                    <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                      <StatCard
                        title={t('dashboard.allOperations')}
                        value={String(operations.length)}
                        description={t('dashboard.allOperationsDescription')}
                        icon={ReceiptText}
                        tooltip={t('dashboard.allOperationsDescription')}
                        sparklineColor="#6366f1"
                      />
                      <StatCard
                        title={t('dashboard.buyOperations')}
                        value={String(
                          operations.filter(
                            (operation) =>
                              operationTypes.find((type) => type.code === operation.type)
                                ?.effect === 'BUY' || operation.type === 'BUY',
                          ).length,
                        )}
                        description={t('dashboard.buyOperationsDescription')}
                        icon={ArrowDownLeft}
                        tooltip={t('dashboard.buyOperationsDescription')}
                        sparklineColor="#10b981"
                      />
                      <StatCard
                        title={t('dashboard.sellOperations')}
                        value={String(
                          operations.filter(
                            (operation) =>
                              operationTypes.find((type) => type.code === operation.type)
                                ?.effect === 'SELL' || operation.type === 'SELL',
                          ).length,
                        )}
                        description={t('dashboard.sellOperationsDescription')}
                        icon={ArrowUpRight}
                        tooltip={t('dashboard.sellOperationsDescription')}
                        sparklineColor="#f97316"
                      />
                    </section>
                    <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
                      <label className="flex h-9 min-w-0 w-full items-center gap-2 rounded-md border border-input bg-background px-3 text-muted-foreground sm:w-72">
                        <Search className="size-4 shrink-0" />
                        <input
                          className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
                          value={operationSearch}
                          onChange={(event) => {
                            setOperationSearch(event.target.value);
                            operationsTable.setPageIndex(0);
                          }}
                          placeholder={t('header.search')}
                        />
                      </label>
                      <div className="flex shrink-0 items-center gap-2">
                        <Button variant="outline" onClick={() => setImportPurchasesOpen(true)}>
                          <Upload className="size-4" />
                          {t('operation.importAction')}
                        </Button>
                        <OperationFilters
                          values={operationFilters}
                          types={operationTypes}
                          symbols={[...new Set(operations.map((operation) => operation.symbol))]
                            // oxlint-disable-next-line unicorn(no-array-sort)
                            .sort()}
                          onChange={(next) => {
                            setOperationFilters(next);
                            operationsTable.setPageIndex(0);
                          }}
                          onClear={() => {
                            setOperationFilters({
                              types: [],
                              symbols: [],
                              dateFrom: '',
                              dateTo: '',
                            });
                            operationsTable.setPageIndex(0);
                          }}
                        />
                        <DataTableViewOptions
                          table={operationsTable}
                          columnLabels={{
                            select: t('dashboard.selectOperation'),
                            symbol: t('dashboard.operationAsset'),
                            type: t('dashboard.type'),
                            date: t('dashboard.date'),
                            quantity: t('dashboard.quantity'),
                            unitPriceEur: t('dashboard.unitPrice'),
                            marketChange: t('dashboard.operationChange'),
                            total: t('dashboard.total'),
                          }}
                        />
                        <Button onClick={createOperation}>
                          <Plus className="size-4" />
                          {t('dashboard.newOperation')}
                        </Button>
                      </div>
                    </div>
                    <OperationsBulkActions
                      selectedCount={Object.values(operationRowSelection).filter(Boolean).length}
                      total={operations.length}
                      onClear={() => setOperationRowSelection({})}
                    >
                      <DropdownMenuItem
                        className="text-destructive focus:text-destructive"
                        onClick={() => setDeleteSelectedOpen(true)}
                      >
                        <Trash2 className="mr-2 size-4" />
                        {t('dashboard.deleteSelected')}
                      </DropdownMenuItem>
                      <DropdownMenuItem onClick={exportSelectedOperations}>
                        <Download className="mr-2 size-4" />
                        {t('dashboard.exportExcel')}
                      </DropdownMenuItem>
                    </OperationsBulkActions>
                    <Card id="operations-table" className="scroll-mt-20">
                      <CardHeader>
                        <CardTitle>{t('dashboard.operationsTitle')}</CardTitle>
                        <CardDescription>{t('dashboard.operationsSubtitle')}</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="overflow-x-auto">
                          <Table className="min-w-[700px]">
                            <TableHeader>
                              <TableRow>
                                {operationsTable
                                  .getHeaderGroups()
                                  .map((group) =>
                                    group.headers.map((header) => (
                                      <TableHead key={header.id}>
                                        {header.isPlaceholder
                                          ? null
                                          : flexRender(
                                              header.column.columnDef.header,
                                              header.getContext(),
                                            )}
                                      </TableHead>
                                    )),
                                  )}
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {operationsTable.getRowModel().rows.length === 0 ? (
                                <TableRow>
                                  <TableCell colSpan={9} className="h-40 text-center">
                                    <div className="mx-auto flex max-w-sm flex-col items-center gap-2">
                                      <span className="text-2xl text-muted-foreground">↗</span>
                                      <b>
                                        {operations.length
                                          ? t('dashboard.noResults')
                                          : t('dashboard.noOperations')}
                                      </b>
                                      <span className="text-sm text-muted-foreground">
                                        {operations.length
                                          ? t('dashboard.searchHint')
                                          : t('dashboard.firstOperationHint')}
                                      </span>
                                      <button
                                        className="text-sm font-medium text-primary hover:underline"
                                        onClick={createOperation}
                                      >
                                        {t('dashboard.addOperation')} →
                                      </button>
                                    </div>
                                  </TableCell>
                                </TableRow>
                              ) : (
                                operationsTable.getRowModel().rows.map(({ original: op, id }) => {
                                  const opType = operationTypes.find(
                                    (type) => type.code === op.type,
                                  );
                                  const effect =
                                    opType?.effect ?? (op.type === 'BUY' ? 'BUY' : 'SELL');
                                  const badgeColor =
                                    opType?.color ?? (effect === 'BUY' ? '#16a34a' : '#dc2626');
                                  const priceChange = portfolio?.operationPriceChanges[op.id];
                                  return (
                                    <TableRow key={id}>
                                      <TableCell>
                                        <Checkbox
                                          aria-label={t('dashboard.selectOperation')}
                                          checked={
                                            operationsTable.getRow(id)?.getIsSelected() ?? false
                                          }
                                          onCheckedChange={(checked) =>
                                            operationsTable.getRow(id)?.toggleSelected(!!checked)
                                          }
                                        />
                                      </TableCell>
                                      <TableCell>
                                        <span className="inline-flex items-center gap-2">
                                          <CryptoLogo
                                            symbol={op.symbol}
                                            src={assetLogo(op.symbol)}
                                          />
                                          <b>{op.symbol}</b>
                                        </span>
                                      </TableCell>
                                      <TableCell>
                                        <Badge
                                          variant="outline"
                                          className="gap-1.5 whitespace-nowrap"
                                          style={{
                                            backgroundColor: `${badgeColor}20`,
                                            borderColor: `${badgeColor}55`,
                                            color: badgeColor,
                                          }}
                                        >
                                          {effect === 'BUY' ? (
                                            <ArrowDownLeft size={14} aria-hidden="true" />
                                          ) : (
                                            <ArrowUpRight size={14} aria-hidden="true" />
                                          )}
                                          {opType?.name ??
                                            (effect === 'BUY'
                                              ? t('dashboard.buy')
                                              : t('dashboard.sell'))}
                                        </Badge>
                                      </TableCell>
                                      <TableCell>
                                        {new Date(`${op.date}T12:00:00`).toLocaleDateString(
                                          language === 'es' ? 'es-ES' : 'en-US',
                                          { day: '2-digit', month: 'short', year: 'numeric' },
                                        )}
                                      </TableCell>
                                      <TableCell>
                                        {quantityFmt.format(Number(op.quantity))}
                                      </TableCell>
                                      <TableCell>
                                        {formatCurrency(Number(op.unitPriceEur))}
                                      </TableCell>
                                      <TableCell>
                                        {!priceChange ? (
                                          <span className="text-muted-foreground">—</span>
                                        ) : (
                                          <OperationPriceComparison
                                            purchasePrice={priceChange.purchasePrice}
                                            currentPrice={priceChange.currentPrice}
                                            difference={priceChange.difference}
                                            percent={priceChange.percent}
                                            purchaseLabel={t('operation.purchasePrice')}
                                            currentLabel={t('operation.currentQuote')}
                                            changeLabel={t('operation.priceChange')}
                                            formatValue={formatPortfolioCurrency}
                                            locale={language === 'es' ? 'es-ES' : 'en-US'}
                                          />
                                        )}
                                      </TableCell>
                                      <TableCell>
                                        <b>
                                          {formatPortfolioCurrency(
                                            portfolio?.operationTotals[op.id] ?? 0,
                                          )}
                                        </b>
                                      </TableCell>
                                      <TableCell>
                                        <div className="flex items-center justify-end gap-1">
                                          <Button
                                            variant="ghost"
                                            size="icon"
                                            className="size-8"
                                            onClick={() => editOperation(op)}
                                            aria-label={t('operation.editTitle')}
                                            title={t('operation.editTitle')}
                                          >
                                            <Pencil className="size-4" />
                                          </Button>
                                          <button
                                            className="delete"
                                            onClick={() => setDeleteOperationTarget(op.id)}
                                            aria-label={t('dashboard.deleteOperation')}
                                          >
                                            <Trash2 size={15} />
                                          </button>
                                        </div>
                                      </TableCell>
                                    </TableRow>
                                  );
                                })
                              )}
                            </TableBody>
                          </Table>
                        </div>
                        <DataTablePagination table={operationsTable} />
                      </CardContent>
                    </Card>
                  </>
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
    </div>
  );
}

function LoginPage({ onLogin }: { onLogin: (user: UserInfo) => void }) {
  const { t, language, setLanguage } = useI18n();
  const [copyrightYear] = useState(() => new Date().getFullYear());
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [mfaMode, setMfaMode] = useState<'password' | 'setup' | 'verify'>('password');
  const [mfaDigits, setMfaDigits] = useState<string[]>(Array(6).fill(''));
  const mfaCode = mfaDigits.join('');
  const mfaCodeComplete = mfaDigits.every(Boolean);
  const mfaInputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const [mfaSecret, setMfaSecret] = useState('');
  const [mfaUri, setMfaUri] = useState('');
  const [mfaCopied, setMfaCopied] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, remember }),
      });
      if (!response.ok)
        throw new Error(
          response.status >= 500 ? t('login.serviceUnavailable') : t('login.invalidCredentials'),
        );
      const payload = (await response.json()) as {
        user?: UserInfo;
        mfaRequired?: boolean;
        mfaSetupRequired?: boolean;
      };
      if (payload.mfaSetupRequired) {
        const setup = await fetch('/api/v1/auth/mfa/setup', { method: 'POST' });
        if (!setup.ok) throw new Error(t('login.failed'));
        const data = (await setup.json()) as { secret: string; otpauthUri: string };
        setMfaSecret(data.secret);
        setMfaUri(data.otpauthUri);
        setMfaMode('setup');
      } else if (payload.mfaRequired) {
        setMfaMode('verify');
      } else if (payload.user) onLogin(payload.user);
      else throw new Error(t('login.failed'));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('login.failed'));
    } finally {
      setBusy(false);
    }
  }

  async function submitMfa(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const endpoint = mfaMode === 'setup' ? 'mfa/verify' : 'mfa/verify';
      const response = await fetch(`/api/v1/auth/${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: mfaCode }),
      });
      if (!response.ok) {
        if (response.status === 401) {
          let message = '';
          try {
            message = String(((await response.json()) as { message?: string }).message ?? '');
          } catch {
            // Use the generic MFA error when the API response has no JSON body.
          }
          throw new Error(
            message === 'AUTH_MFA_CHALLENGE_EXPIRED'
              ? t('login.mfaChallengeExpired')
              : t('login.mfaInvalidCode'),
          );
        }
        if (response.status === 403) throw new Error(t('login.mfaRequestRejected'));
        if (response.status === 429) throw new Error(t('login.mfaRateLimited'));
        if (response.status >= 500) throw new Error(t('login.serviceUnavailable'));
        throw new Error(t('login.failed'));
      }
      const payload = (await response.json()) as { user: UserInfo };
      onLogin(payload.user);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('login.failed'));
      setMfaDigits(Array(6).fill(''));
    } finally {
      setBusy(false);
    }
  }

  async function copyMfaSecret() {
    try {
      await navigator.clipboard.writeText(mfaSecret);
      setMfaCopied(true);
      window.setTimeout(() => setMfaCopied(false), 1800);
    } catch {
      setError(t('login.mfaCopyFailed'));
    }
  }

  function setMfaDigit(index: number, value: string) {
    const digit = value.replace(/\D/g, '').slice(-1);
    const next = [...mfaDigits];
    next[index] = digit;
    setMfaDigits(next);
    if (digit && index < 5) mfaInputRefs.current[index + 1]?.focus();
  }

  function pasteMfaCode(event: React.ClipboardEvent<HTMLInputElement>) {
    const pasted = event.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    event.preventDefault();
    setMfaDigits(
      pasted
        .padEnd(6, ' ')
        .slice(0, 6)
        .split('')
        .map((digit) => digit.trim()),
    );
    mfaInputRefs.current[Math.min(pasted.length, 5)]?.focus();
  }

  return (
    <main className="auth-shell">
      <section className="auth-brand-panel">
        <a href="/" className="auth-brand-lockup" aria-label={t('brand.name')}>
          <span className="auth-brand-icon">
            <Coins size={23} />
          </span>
        </a>
        <div className="auth-brand-center">
          <div className="auth-symbol">
            <Coins size={35} />
          </div>
          <p className="auth-eyebrow">{t('login.eyebrow')}</p>
          <h1>{t('login.headline')}</h1>
          <p className="auth-brand-description">{t('login.description')}</p>
          <ul className="auth-points">
            <li>
              <Check size={15} />
              {t('login.featureOperations')}
            </li>
            <li>
              <Check size={15} />
              {t('login.featurePortfolio')}
            </li>
            <li>
              <Check size={15} />
              {t('login.featurePrices')}
            </li>
          </ul>
          <div className="auth-secure-note">
            <ShieldCheck size={14} />
            {t('login.secureAccess')}
          </div>
        </div>
        <small className="auth-copyright">© {copyrightYear} Cryptolio</small>
        <div className="auth-orbit orbit-one" />
        <div className="auth-orbit orbit-two" />
      </section>
      <section className="auth-form-side">
        <div className="auth-language">
          <span className="auth-welcome">{t('login.welcome')}</span>
          <button
            type="button"
            className="auth-locale"
            onClick={() => setLanguage(language === 'es' ? 'en' : 'es')}
          >
            {t('header.languageSwitch')}
          </button>
        </div>
        <div className="auth-card">
          <div className={`auth-title${mfaMode !== 'password' ? ' auth-title-mfa' : ''}`}>
            <span className="auth-mobile-mark">
              <Coins size={20} />
            </span>
            <h2>
              {mfaMode === 'setup'
                ? t('login.mfaSetupTitle')
                : mfaMode === 'verify'
                  ? t('login.mfaVerifyTitle')
                  : t('login.title')}
            </h2>
            <p>
              {mfaMode === 'setup'
                ? t('login.mfaSetupDescription')
                : mfaMode === 'verify'
                  ? t('login.mfaVerifyDescription')
                  : t('login.subtitle')}
            </p>
          </div>
          {mfaMode !== 'password' &&
            (mfaMode === 'setup' ? (
              <section className="mfa-enrollment" aria-label={t('login.mfaSetupTitle')}>
                <div className="mfa-step">
                  <span className="mfa-step-number">1</span>
                  <div className="mfa-step-content">
                    <b>{t('login.mfaScanStep')}</b>
                    <p>{t('login.mfaScanDescription')}</p>
                  </div>
                </div>
                <div className="mfa-qr-stage">
                  <div className="mfa-qr-frame">
                    <QRCodeSVG value={mfaUri} size={176} level="M" />
                  </div>
                  <span>{t('login.mfaQrCaption')}</span>
                </div>
                <details className="mfa-manual-key">
                  <summary>{t('login.mfaManualEntry')}</summary>
                  <div>
                    <code>{mfaSecret}</code>
                    <button type="button" onClick={() => void copyMfaSecret()}>
                      <Copy size={14} />
                      {mfaCopied ? t('login.mfaCopied') : t('login.mfaCopy')}
                    </button>
                  </div>
                </details>
                <div className="mfa-step mfa-step-verify">
                  <span className="mfa-step-number">2</span>
                  <div className="mfa-step-content">
                    <b>{t('login.mfaVerifyStep')}</b>
                    <p>{t('login.mfaVerifyDescription')}</p>
                  </div>
                </div>
              </section>
            ) : (
              <div className="mfa-verify-note">
                <ShieldCheck size={18} />
                <span>{t('login.mfaVerifyDescription')}</span>
              </div>
            ))}
          <form
            className="auth-form"
            onSubmit={(event) => void (mfaMode === 'password' ? submit(event) : submitMfa(event))}
          >
            {mfaMode === 'password' && (
              <>
                <label>
                  {t('login.email')}
                  <input
                    type="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder={t('login.emailPlaceholder')}
                  />
                </label>
                <label className="password-label">
                  {t('login.password')}
                  <div className="password-field">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      required
                      value={password}
                      onChange={(event) => setPassword(event.target.value)}
                      placeholder={t('login.passwordPlaceholder')}
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? t('login.hidePassword') : t('login.showPassword')}
                    >
                      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </label>
                <label className="remember-option">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(event) => setRemember(event.target.checked)}
                  />
                  <span>{t('login.remember')}</span>
                </label>
              </>
            )}
            {mfaMode !== 'password' && (
              <label>
                {t('login.mfaCodeLabel')}
                <div className="mfa-code-inputs" role="group" aria-label={t('login.mfaCodeLabel')}>
                  {Array.from({ length: 6 }, (_, index) => (
                    <input
                      key={index}
                      ref={(element) => {
                        mfaInputRefs.current[index] = element;
                      }}
                      type="text"
                      inputMode="numeric"
                      autoComplete={index === 0 ? 'one-time-code' : 'off'}
                      aria-label={t('login.mfaDigitLabel', { count: index + 1 })}
                      maxLength={1}
                      value={mfaDigits[index]}
                      onChange={(event) => {
                        const entered = event.target.value.replace(/\D/g, '').slice(0, 6);
                        if (entered.length > 1) {
                          setMfaDigits(
                            entered
                              .padEnd(6, ' ')
                              .slice(0, 6)
                              .split('')
                              .map((digit) => digit.trim()),
                          );
                          mfaInputRefs.current[Math.min(entered.length - 1, 5)]?.focus();
                        } else {
                          setMfaDigit(index, entered);
                        }
                      }}
                      onPaste={pasteMfaCode}
                      onKeyDown={(event) => {
                        if (event.key === 'Backspace' && !mfaCode[index] && index > 0) {
                          setMfaDigit(index - 1, '');
                          mfaInputRefs.current[index - 1]?.focus();
                        }
                        if (event.key === 'ArrowLeft' && index > 0)
                          mfaInputRefs.current[index - 1]?.focus();
                        if (event.key === 'ArrowRight' && index < 5)
                          mfaInputRefs.current[index + 1]?.focus();
                      }}
                    />
                  ))}
                </div>
              </label>
            )}
            {error && (
              <div className="auth-error" role="alert">
                {error}
              </div>
            )}
            <button type="submit" disabled={busy || (mfaMode !== 'password' && !mfaCodeComplete)}>
              {busy
                ? t('login.submitting')
                : mfaMode === 'password'
                  ? t('login.submit')
                  : mfaMode === 'setup'
                    ? t('login.mfaConfirm')
                    : t('login.mfaContinue')}
            </button>
          </form>
          <p className="auth-card-footer">{t('login.privateNotice')}</p>
        </div>
      </section>
    </main>
  );
}
