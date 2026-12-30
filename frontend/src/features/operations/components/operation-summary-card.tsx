import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { PriceChangeComparison } from '@/shared/components/price-change-comparison';
import { useI18n } from '@/i18n/context';

export function OperationSummaryCard({
  typeName,
  date,
  symbol,
  assetName,
  assetLogo,
  quantity,
  unitPrice,
  fee,
  total,
  effect,
  currentPrice,
  quotePending,
  formatCurrency,
}: {
  typeName: string;
  date: string;
  symbol: string;
  assetName: string;
  assetLogo?: string | null;
  quantity: string;
  unitPrice: number;
  fee: number;
  total: number;
  effect: 'BUY' | 'SELL';
  currentPrice: number | null;
  quotePending: boolean;
  formatCurrency: (value: number) => string;
}) {
  const { t, language } = useI18n();
  const locale = language === 'es' ? 'es-ES' : 'en-US';

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('operation.summaryTitle')}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-muted-foreground">{t('operation.type')}</p>
            <p className="font-semibold">{typeName}</p>
          </div>
          <div>
            <p className="text-muted-foreground">{t('operation.date')}</p>
            <p className="font-semibold">
              {date
                ? new Date(`${date}T12:00:00`).toLocaleDateString(locale, {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })
                : '—'}
            </p>
          </div>
        </div>
        <div>
          <p className="text-muted-foreground">{t('operation.asset')}</p>
          <div className="mt-1 flex items-center gap-3">
            {assetLogo ? (
              <img src={assetLogo} alt="" className="size-9 rounded-full object-contain" />
            ) : (
              <span className={`coin-mark ${symbol.toLowerCase()}`}>
                {symbol.slice(0, 1) || '◆'}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate font-semibold">{assetName}</p>
              <p className="text-xs text-muted-foreground">{symbol || '—'}</p>
            </div>
          </div>
        </div>
        <div>
          <p className="text-muted-foreground">{t('operation.quantity')}</p>
          <p className="font-semibold">{quantity || '—'}</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <p className="text-muted-foreground">{t('operation.unitPrice')}</p>
            <p className="font-semibold">{unitPrice > 0 ? formatCurrency(unitPrice) : '—'}</p>
          </div>
          <div>
            <p className="text-muted-foreground">{t('operation.fee')}</p>
            <p className="font-semibold">{formatCurrency(fee)}</p>
          </div>
        </div>
        <div>
          <p className="text-muted-foreground">{t('operation.total')}</p>
          <p className="text-lg font-bold">{formatCurrency(total)}</p>
        </div>
        {effect === 'BUY' && (
          <div className="rounded-md border bg-muted/20 p-3 sm:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-muted-foreground">{t('operation.currentQuote')}</p>
                <p className="font-semibold">
                  {currentPrice == null
                    ? quotePending
                      ? t('operation.quoteLoading')
                      : '—'
                    : formatCurrency(currentPrice)}
                </p>
              </div>
              {unitPrice > 0 && currentPrice != null && (
                <PriceChangeComparison
                  purchasePrice={unitPrice}
                  currentPrice={currentPrice}
                  difference={currentPrice - unitPrice}
                  percent={((currentPrice - unitPrice) / unitPrice) * 100}
                  purchaseLabel={t('operation.purchasePrice')}
                  currentLabel={t('operation.currentQuote')}
                  changeLabel={t('operation.priceChange')}
                  formatValue={formatCurrency}
                  locale={locale}
                />
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
