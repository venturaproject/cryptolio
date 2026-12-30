import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { useQuery } from '@tanstack/react-query';
import { Currency } from '@/domain/currency';
import { useI18n } from '@/i18n/context';

type CachedRate = { rate: number; date: string };
type DisplayPreferences = {
  displayCurrency: Currency;
  setDisplayCurrency: (currency: Currency) => void;
  portfolioEurUsdRate: number | null;
  setPortfolioEurUsdRate: (rate: number | null) => void;
  eurUsdRateData: CachedRate | null;
  eurUsdRate: number | null;
  currencyMultiplier: number;
  formatCurrency: (amountEur: number) => string;
  formatSelectedCurrency: (amount: number, currency?: Currency) => string;
  formatCurrencyInput: (amountEur: string, maximumFractionDigits?: number) => string;
  currencyInputToEur: (amount: string) => string;
};

const DisplayPreferencesContext = createContext<DisplayPreferences | null>(null);

function initialCurrency() {
  return localStorage.getItem('cryptolio-currency') === Currency.USD ? Currency.USD : Currency.EUR;
}

function initialCachedRate(): CachedRate | null {
  try {
    const saved = JSON.parse(localStorage.getItem('cryptolio-eur-usd-rate') ?? 'null') as
      | (CachedRate & { savedAt?: number })
      | null;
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

export function DisplayPreferencesProvider({ children }: { children: ReactNode }) {
  const { language } = useI18n();
  const [displayCurrency, setDisplayCurrency] = useState(initialCurrency);
  const [portfolioEurUsdRate, setPortfolioEurUsdRate] = useState<number | null>(null);
  const [cachedEurUsdRate] = useState(initialCachedRate);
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

  const value = useMemo(
    () => ({
      displayCurrency,
      setDisplayCurrency,
      portfolioEurUsdRate,
      setPortfolioEurUsdRate,
      eurUsdRateData,
      eurUsdRate,
      currencyMultiplier,
      formatCurrency,
      formatSelectedCurrency,
      formatCurrencyInput,
      currencyInputToEur,
    }),
    [
      displayCurrency,
      portfolioEurUsdRate,
      eurUsdRateData,
      eurUsdRate,
      currencyMultiplier,
      formatCurrency,
      formatSelectedCurrency,
      formatCurrencyInput,
      currencyInputToEur,
    ],
  );
  return (
    <DisplayPreferencesContext.Provider value={value}>
      {children}
    </DisplayPreferencesContext.Provider>
  );
}

export function useDisplayPreferences() {
  const context = useContext(DisplayPreferencesContext);
  if (!context)
    throw new Error('useDisplayPreferences must be used within DisplayPreferencesProvider');
  return context;
}
