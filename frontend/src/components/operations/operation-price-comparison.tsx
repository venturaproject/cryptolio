import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/tooltip';

export function OperationPriceComparison({
  purchasePrice,
  currentPrice,
  purchaseLabel,
  currentLabel,
  changeLabel,
  formatValue,
  locale,
}: {
  purchasePrice: number;
  currentPrice: number | null | undefined;
  purchaseLabel: string;
  currentLabel: string;
  changeLabel: string;
  formatValue: (value: number) => string;
  locale: string;
}) {
  if (currentPrice == null || !Number.isFinite(currentPrice) || purchasePrice <= 0) {
    return <span className="text-muted-foreground">—</span>;
  }

  const difference = currentPrice - purchasePrice;
  const percent = (difference / purchasePrice) * 100;
  const positive = difference >= 0;
  const highestPrice = Math.max(purchasePrice, currentPrice);
  const signedPercent = `${percent > 0 ? '+' : ''}${percent.toLocaleString(locale, {
    maximumFractionDigits: 2,
  })}%`;

  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label={`${changeLabel}: ${signedPercent}`}
          >
            <span aria-hidden="true" className="flex h-6 w-7 items-end gap-1">
              <span
                className="w-2 rounded-t-sm bg-muted-foreground/35"
                style={{ height: `${(purchasePrice / highestPrice) * 100}%` }}
              />
              <span
                className={`w-2 rounded-t-sm ${positive ? 'bg-emerald-500' : 'bg-rose-500'}`}
                style={{ height: `${(currentPrice / highestPrice) * 100}%` }}
              />
            </span>
            <span
              className={`whitespace-nowrap text-xs font-medium ${
                positive
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }`}
            >
              {signedPercent}
            </span>
          </button>
        </TooltipTrigger>
        <TooltipContent className="min-w-52 space-y-1.5 rounded-md border border-border bg-popover px-3 py-2.5 text-popover-foreground shadow-md">
          <p className="mb-2 border-b border-border pb-1.5 text-xs font-semibold">{changeLabel}</p>
          <p className="flex items-center justify-between gap-5 text-xs">
            <span>{purchaseLabel}</span>
            <strong className="font-medium tabular-nums">{formatValue(purchasePrice)}</strong>
          </p>
          <p className="flex items-center justify-between gap-5 text-xs">
            <span>{currentLabel}</span>
            <strong className="font-medium tabular-nums">{formatValue(currentPrice)}</strong>
          </p>
          <p className="flex items-center justify-between gap-5 border-t border-border pt-1.5 text-xs">
            <span>{changeLabel}</span>
            <strong
              className={
                positive
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-rose-600 dark:text-rose-400'
              }
            >
              {difference > 0 ? '+' : ''}
              {formatValue(difference)} · {signedPercent}
            </strong>
          </p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
