import type { LucideIcon } from 'lucide-react';
import { Info } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/shared/ui/card';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/shared/ui/tooltip';

export function StatCard({
  title,
  value,
  description,
  icon: Icon,
  tooltip,
  sparklineColor,
}: {
  title: string;
  value: string;
  description: string;
  icon: LucideIcon;
  tooltip: string;
  sparklineColor: string;
}) {
  return (
    <Card className="min-w-0 border-border bg-card shadow-sm">
      <CardHeader className="flex flex-row items-center justify-between gap-4 space-y-0 pb-2">
        <CardTitle className="flex min-w-0 items-center gap-2 text-sm font-semibold text-card-foreground">
          <span
            className="grid size-7 shrink-0 place-items-center rounded-md"
            style={{ color: sparklineColor, backgroundColor: `${sparklineColor}18` }}
          >
            <Icon className="size-4" aria-hidden="true" />
          </span>
          <span className="truncate">{title}</span>
        </CardTitle>
        <TooltipProvider delayDuration={150}>
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                aria-label={tooltip}
                className="flex size-6 shrink-0 items-center justify-center rounded-full border border-border text-muted-foreground transition-colors hover:border-input hover:text-foreground"
              >
                <Info className="size-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="left">
              <p>{tooltip}</p>
            </TooltipContent>
          </Tooltip>
        </TooltipProvider>
      </CardHeader>
      <CardContent className="mt-3 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div className="truncate text-[2rem] font-bold leading-[0.95] tracking-[-0.04em] text-foreground">
            {value}
          </div>
          <p className="mt-1.5 truncate text-xs font-medium text-muted-foreground">{description}</p>
        </div>
        <svg
          aria-hidden="true"
          viewBox="0 0 112 40"
          preserveAspectRatio="none"
          className="mb-0.5 h-10 w-24 shrink-0 overflow-visible"
        >
          <path
            d="M1 33 C10 29, 13 31, 20 24 S32 29, 40 20 S51 24, 59 16 S70 21, 78 13 S89 17, 97 8 S105 11, 111 4"
            fill="none"
            stroke={sparklineColor}
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      </CardContent>
    </Card>
  );
}
