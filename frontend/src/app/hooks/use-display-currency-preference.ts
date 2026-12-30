import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Currency } from '@/domain/currency';
import { useI18n } from '@/i18n/context';
import type { UserIdentity } from '@/domain/user';

export function useDisplayCurrencyPreference({
  displayCurrency,
  setDisplayCurrency,
  setUser,
}: {
  displayCurrency: Currency;
  setDisplayCurrency: (currency: Currency) => void;
  setUser: (update: (current: UserIdentity | null) => UserIdentity | null) => void;
}) {
  const { t } = useI18n();
  const queryClient = useQueryClient();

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

  return updateDisplayCurrency;
}
