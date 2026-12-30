import { Plus, Shield } from 'lucide-react';
import { useI18n } from '@/i18n/context';
import { AssetSelector } from '@/shared/assets/asset-selector';
import type { AssetCatalogItem } from '@/shared/assets/catalog-types';
import { Button } from '@/shared/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import type { Currency } from '@/domain/currency';

export function ApplicationSettingsPanel({
  currency,
  coinCatalog,
  tracked,
  assetToAdd,
  setAssetToAdd,
  addTrackedAsset,
  updateAssets,
  isAdmin,
  newsRefreshHours,
  updateNewsFrequency,
}: {
  currency: Currency;
  coinCatalog: AssetCatalogItem[];
  tracked: string[];
  assetToAdd: string;
  setAssetToAdd: (symbol: string) => void;
  addTrackedAsset: () => void;
  updateAssets: (symbol: string, enabled: boolean) => void;
  isAdmin: boolean;
  newsRefreshHours: string;
  updateNewsFrequency: (value: string) => Promise<void>;
}) {
  const { t } = useI18n();

  return (
    <div className="settings-application">
      <div className="settings-provider">
        <span className="provider-mark">CC</span>
        <span>
          <b>{t('settings.quoteProviderName')}</b>
          <small>{t('settings.quoteProviderDescription')}</small>
        </span>
        <span className="provider-badge">
          {t('settings.quoteCurrency')}: {currency}
        </span>
      </div>
      <div className="settings-assets-select">
        <div>
          <b>{t('settings.quoteAssets')}</b>
          <p>{t('settings.quoteAssetsDescription')}</p>
        </div>
        <div className="mb-3 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
          <AssetSelector
            value={assetToAdd}
            coins={coinCatalog}
            personalSymbols={tracked}
            onChange={setAssetToAdd}
          />
          <Button
            type="button"
            className="min-h-9"
            disabled={!assetToAdd || tracked.includes(assetToAdd)}
            onClick={addTrackedAsset}
          >
            <Plus className="size-4" />
            {t('settings.addAsset')}
          </Button>
        </div>
        {tracked.map((symbol) => (
          <label key={symbol}>
            <span>
              {symbol}
              <small>
                {coinCatalog.find((coin) => coin.symbol === symbol)?.name ??
                  t(`asset.${symbol}` as never)}
              </small>
            </span>
            <input type="checkbox" checked onChange={() => updateAssets(symbol, false)} />
          </label>
        ))}
        {!tracked.length && <p className="settings-note">{t('settings.noTrackedAssets')}</p>}
      </div>
      {isAdmin && (
        <div className="settings-assets-select">
          <div>
            <b>{t('settings.newsFrequency')}</b>
            <p>{t('settings.newsFrequencyDescription')}</p>
          </div>
          <label className="settings-select-row">
            <span className="whitespace-nowrap">{t('settings.newsUpdateEvery')}</span>
            <Select
              value={newsRefreshHours}
              onValueChange={(value) => void updateNewsFrequency(value)}
            >
              <SelectTrigger className="w-full" aria-label={t('settings.newsFrequency')}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {[4, 8, 12, 24].map((hours) => (
                  <SelectItem key={hours} value={`${hours}`}>
                    {t('settings.hours', { count: hours })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </label>
        </div>
      )}
      <p className="settings-note">
        <Shield size={15} />
        {t('settings.quoteSource')}
      </p>
    </div>
  );
}
