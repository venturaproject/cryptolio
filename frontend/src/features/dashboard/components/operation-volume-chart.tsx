import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/shared/ui/card';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/shared/ui/tooltip';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';

export type MonthlyOperationVolume = {
  key: string;
  label: string;
  buys: number;
  sells: number;
};

export function OperationVolumeChart({
  data,
  title,
  description,
  buyLabel,
  sellLabel,
  emptyLabel,
  formatValue,
  months,
  onMonthsChange,
  periodLabel,
  period6Label,
  period12Label,
  period24Label,
  periodAllLabel,
}: {
  data: MonthlyOperationVolume[];
  title: string;
  description: string;
  buyLabel: string;
  sellLabel: string;
  emptyLabel: string;
  formatValue: (value: number) => string;
  months: 6 | 12 | 24 | 'all';
  onMonthsChange: (months: 6 | 12 | 24 | 'all') => void;
  periodLabel: string;
  period6Label: string;
  period12Label: string;
  period24Label: string;
  periodAllLabel: string;
}) {
  const peak = Math.max(1, ...data.map((month) => Math.max(month.buys, month.sells)));

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <CardTitle>{title}</CardTitle>
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <span>{periodLabel}</span>
            <Select
              value={`${months}`}
              onValueChange={(value) =>
                onMonthsChange(value === 'all' ? 'all' : (Number(value) as 6 | 12 | 24))
              }
            >
              <SelectTrigger aria-label={periodLabel} className="h-9 w-auto min-w-32">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{periodAllLabel}</SelectItem>
                <SelectItem value="6">{period6Label}</SelectItem>
                <SelectItem value="12">{period12Label}</SelectItem>
                <SelectItem value="24">{period24Label}</SelectItem>
              </SelectContent>
            </Select>
          </label>
        </div>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {!data.some((month) => month.buys > 0 || month.sells > 0) ? (
          <p className="py-12 text-center text-sm text-muted-foreground">{emptyLabel}</p>
        ) : (
          <>
            <div className="mb-3 flex justify-end gap-4 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-sm bg-emerald-500" />
                {buyLabel}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-sm bg-rose-500" />
                {sellLabel}
              </span>
            </div>
            <TooltipProvider delayDuration={100}>
              <div className="overflow-x-auto">
                <div
                  className="grid h-40 min-w-full items-end gap-1 border-b bg-[linear-gradient(to_bottom,transparent_32%,hsl(var(--border))_32%,transparent_33%,transparent_65%,hsl(var(--border))_65%,transparent_66%)] px-1 sm:h-48 sm:gap-2 sm:px-2"
                  style={{
                    gridTemplateColumns: `repeat(${data.length}, minmax(${months === 'all' ? 36 : 0}px, 1fr))`,
                    minWidth: months === 'all' ? `${data.length * 38}px` : undefined,
                  }}
                  aria-label={description}
                >
                  {data.map((month) => (
                    <div
                      key={month.key}
                      className="flex h-full min-w-0 flex-col items-center justify-end"
                    >
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <div
                            tabIndex={0}
                            aria-label={`${month.label}: ${buyLabel} ${formatValue(month.buys)}, ${sellLabel} ${formatValue(month.sells)}`}
                            className="flex h-[calc(100%-1.5rem)] w-full max-w-16 cursor-help items-end justify-center gap-1 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <div
                              className="w-1/3 rounded-t bg-emerald-500 transition-[height]"
                              style={{
                                height: `${(month.buys / peak) * 100}%`,
                                minHeight: month.buys ? '3px' : 0,
                              }}
                            />
                            <div
                              className="w-1/3 rounded-t bg-rose-500 transition-[height]"
                              style={{
                                height: `${(month.sells / peak) * 100}%`,
                                minHeight: month.sells ? '3px' : 0,
                              }}
                            />
                          </div>
                        </TooltipTrigger>
                        <TooltipContent className="min-w-40 space-y-1.5 rounded-md border border-border bg-popover px-3 py-2.5 text-popover-foreground shadow-md">
                          <p className="mb-2 border-b border-border pb-1.5 text-xs font-semibold capitalize">
                            {month.label}
                          </p>
                          <p className="flex items-center justify-between gap-5 text-xs">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="size-2 rounded-sm bg-emerald-500" />
                              {buyLabel}
                            </span>
                            <strong className="font-medium tabular-nums">
                              {formatValue(month.buys)}
                            </strong>
                          </p>
                          <p className="flex items-center justify-between gap-5 text-xs">
                            <span className="inline-flex items-center gap-1.5">
                              <span className="size-2 rounded-sm bg-rose-500" />
                              {sellLabel}
                            </span>
                            <strong className="font-medium tabular-nums">
                              {formatValue(month.sells)}
                            </strong>
                          </p>
                        </TooltipContent>
                      </Tooltip>
                      <span className="h-6 pt-1 text-xs capitalize text-muted-foreground">
                        {month.label}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </TooltipProvider>
          </>
        )}
      </CardContent>
    </Card>
  );
}
