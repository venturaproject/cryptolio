import { ArrowRightLeft, Languages, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { Currency } from '@/domain/currency';
import { getOperationQuantityPrecision } from '@/domain/operation';
import type { Language } from '@/i18n/translations';
import type { AssetCatalogItem } from '@/shared/assets/catalog-types';
import { useI18n } from '@/i18n/context';

export function DisplaySettingsPanel({
  assetPrecision,
  saveAssetPrecision,
  coinCatalog,
  precisionSymbol,
  setPrecisionSymbol,
  precisionDecimals,
  setPrecisionDecimals,
  language,
  setLanguage,
  currency,
  setCurrency,
  eurUsdRate,
  eurUsdRateDate,
  dateFormat,
  setDateFormat,
}: {
  assetPrecision: Record<string, number>;
  saveAssetPrecision: (settings: Record<string, number>) => void;
  coinCatalog: AssetCatalogItem[];
  precisionSymbol: string;
  setPrecisionSymbol: (symbol: string) => void;
  precisionDecimals: string;
  setPrecisionDecimals: (decimals: string) => void;
  language: Language;
  setLanguage: (language: Language) => void;
  currency: Currency;
  setCurrency: (currency: Currency) => void;
  eurUsdRate: number | null;
  eurUsdRateDate: string | null;
  dateFormat: string;
  setDateFormat: (format: string) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="settings-form-list">
      <div className="settings-select-row">
        <span>
          <b>{t('settings.quantityDecimals')}</b>
          <small>{t('settings.quantityDecimalsDescription')}</small>
        </span>
        <Select
          value={String(getOperationQuantityPrecision(assetPrecision, '*'))}
          onValueChange={(value) =>
            void saveAssetPrecision({ ...assetPrecision, '*': Number(value) })
          }
        >
          <SelectTrigger className="w-24">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {Array.from({ length: 11 }, (_, value) => (
              <SelectItem key={value} value={String(value)}>
                {value}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-2 rounded-md border p-3">
        <b>{t('settings.assetQuantityDecimals')}</b>
        <div className="flex flex-wrap gap-2">
          <Select value={precisionSymbol} onValueChange={setPrecisionSymbol}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder={t('operation.asset')} />
            </SelectTrigger>
            <SelectContent>
              {coinCatalog.map((coin) => (
                <SelectItem key={coin.symbol} value={coin.symbol}>
                  {coin.symbol}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={precisionDecimals} onValueChange={setPrecisionDecimals}>
            <SelectTrigger className="w-24">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {Array.from({ length: 11 }, (_, value) => (
                <SelectItem key={value} value={String(value)}>
                  {value}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            type="button"
            disabled={!precisionSymbol}
            onClick={() =>
              void saveAssetPrecision({
                ...assetPrecision,
                [precisionSymbol]: Number(precisionDecimals),
              })
            }
          >
            {t('settings.savePreferences')}
          </Button>
        </div>
        {Object.entries(assetPrecision)
          .filter(([symbol]) => symbol !== '*')
          .map(([symbol, decimals]) => (
            <div key={symbol} className="flex items-center justify-between text-sm">
              <span>
                {symbol}: {decimals}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  const next = { ...assetPrecision };
                  delete next[symbol];
                  void saveAssetPrecision(next);
                }}
              >
                {t('settings.removeAssetPrecision')}
              </Button>
            </div>
          ))}
      </div>
      <label className="settings-select-row">
        <span>
          <b>{t('settings.displayLanguage')}</b>
          <small>{t('settings.languageDescription')}</small>
        </span>
        <Select value={language} onValueChange={(value) => setLanguage(value as Language)}>
          <SelectTrigger className="w-full" aria-label={t('settings.displayLanguage')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="es">Español</SelectItem>
            <SelectItem value="en">English</SelectItem>
          </SelectContent>
        </Select>
        <Languages size={15} />
      </label>
      <div className="settings-currency-setting">
        <label className="settings-select-row">
          <span>
            <b>{t('settings.currency')}</b>
            <small>{t('settings.currencyDescription')}</small>
          </span>
          <Select value={currency} onValueChange={(value) => setCurrency(value as Currency)}>
            <SelectTrigger className="w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={Currency.EUR}>EUR (€)</SelectItem>
              <SelectItem value={Currency.USD} disabled={!eurUsdRate}>
                USD ($)
              </SelectItem>
            </SelectContent>
          </Select>
          <SlidersHorizontal size={15} />
        </label>
        {currency === Currency.USD && (
          <small className="settings-currency-rate">
            <ArrowRightLeft size={12} aria-hidden="true" />
            {eurUsdRate && eurUsdRateDate
              ? t('settings.currencyRateNote', {
                  rate: eurUsdRate.toFixed(4),
                  date: eurUsdRateDate,
                })
              : t('settings.currencyRateUnavailable')}
          </small>
        )}
      </div>
      <label className="settings-select-row">
        <span>
          <b>{t('settings.dateFormat')}</b>
          <small>{t('settings.dateFormatDescription')}</small>
        </span>
        <Select
          value={dateFormat}
          onValueChange={(value) => {
            setDateFormat(value);
            localStorage.setItem('crypto-date-format', value);
          }}
        >
          <SelectTrigger className="w-full" aria-label={t('settings.dateFormat')}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="dmy">{t('settings.dateSpanish')}</SelectItem>
            <SelectItem value="ymd">{t('settings.dateInternational')}</SelectItem>
          </SelectContent>
        </Select>
        <SlidersHorizontal size={15} />
      </label>
    </div>
  );
}
