import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/tooltip';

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
}: {
  data: MonthlyOperationVolume[];
  title: string;
  description: string;
  buyLabel: string;
  sellLabel: string;
  emptyLabel: string;
  formatValue: (value: number) => string;
}) {
  const peak = Math.max(1, ...data.map((month) => Math.max(month.buys, month.sells)));

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle>{title}</CardTitle>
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
              <div
                className="grid h-40 grid-cols-6 items-end gap-3 border-b bg-[linear-gradient(to_bottom,transparent_32%,hsl(var(--border))_32%,transparent_33%,transparent_65%,hsl(var(--border))_65%,transparent_66%)] px-2 sm:h-48 sm:gap-6"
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
            </TooltipProvider>
          </>
        )}
      </CardContent>
    </Card>
  );
}
