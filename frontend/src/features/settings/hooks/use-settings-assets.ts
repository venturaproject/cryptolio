import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useI18n } from '@/i18n/context';
import type { SettingsUser } from '../model/types';

export function useSettingsAssets({
  user,
  isAdmin,
  onTrackedSymbolsChange,
  onAssetPrecisionUpdated,
}: {
  user: SettingsUser | null;
  isAdmin: boolean;
  onTrackedSymbolsChange: (symbols: string[]) => void;
  onAssetPrecisionUpdated: () => void;
}) {
  const { t } = useI18n();
  const [tracked, setTracked] = useState(() => {
    try {
      return JSON.parse(
        localStorage.getItem('crypto-tracked-assets') ?? '["BTC","ETH","DOGE","SOL"]',
      ) as string[];
    } catch {
      return ['BTC', 'ETH', 'DOGE', 'SOL'];
    }
  });
  const [assetToAdd, setAssetToAdd] = useState('');
  const [assetPrecision, setAssetPrecision] = useState<Record<string, number>>({ '*': 2 });
  const [precisionSymbol, setPrecisionSymbol] = useState('');
  const [precisionDecimals, setPrecisionDecimals] = useState('8');
  const [newsRefreshHours, setNewsRefreshHours] = useState('8');

  useEffect(() => {
    if (!user) return;
    fetch('/api/operations/asset-preferences')
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((payload: { settings?: Record<string, number> }) =>
        setAssetPrecision({ '*': 2, ...payload.settings }),
      )
      .catch(() => undefined);
  }, [user]);

  useEffect(() => {
    if (!isAdmin) return;
    fetch('/api/v1/admin/settings/news')
      .then((response) => (response.ok ? response.json() : Promise.reject()))
      .then((settings: { refreshHours: number }) =>
        setNewsRefreshHours(String(settings.refreshHours)),
      )
      .catch(() => undefined);
  }, [isAdmin]);

  const saveAssetPrecision = async (settings: Record<string, number>) => {
    setAssetPrecision(settings);
    try {
      const response = await fetch('/api/operations/asset-preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ settings }),
      });
      if (!response.ok) throw new Error();
      onAssetPrecisionUpdated();
      toast.success(t('settings.preferencesUpdated'));
    } catch {
      toast.error(t('settings.currencySaveError'));
    }
  };

  const updateAssets = (symbol: string, enabled: boolean) => {
    const updated = enabled
      ? [...new Set([...tracked, symbol])]
      : tracked.filter((item) => item !== symbol);
    setTracked(updated);
    localStorage.setItem('crypto-tracked-assets', JSON.stringify(updated));
    onTrackedSymbolsChange(updated);
    toast.success(t(enabled ? 'settings.assetTracked' : 'settings.assetUntracked', { symbol }));
  };

  const addTrackedAsset = () => {
    if (!assetToAdd || tracked.includes(assetToAdd)) return;
    updateAssets(assetToAdd, true);
    setAssetToAdd('');
  };

  const updateNewsFrequency = async (value: string) => {
    try {
      const response = await fetch('/api/v1/admin/settings/news', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshHours: Number(value) }),
      });
      if (!response.ok) throw new Error();
      setNewsRefreshHours(value);
      toast.success(t('settings.newsFrequencySaved'));
    } catch {
      toast.error(t('settings.newsFrequencyError'));
    }
  };

  return {
    tracked,
    assetToAdd,
    setAssetToAdd,
    assetPrecision,
    precisionSymbol,
    setPrecisionSymbol,
    precisionDecimals,
    setPrecisionDecimals,
    newsRefreshHours,
    saveAssetPrecision,
    updateAssets,
    addTrackedAsset,
    updateNewsFrequency,
  };
}
