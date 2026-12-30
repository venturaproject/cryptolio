import type { ReactNode } from 'react';
import { CheckSquare, ChevronDown, MoreVertical, X } from 'lucide-react';
import { useI18n } from '@/i18n/context';
import { Button } from '@/shared/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from '@/shared/ui/dropdown-menu';

export function OperationsBulkActions({
  selectedCount,
  total,
  onClear,
  children,
}: {
  selectedCount: number;
  total: number;
  onClear: () => void;
  children: ReactNode;
}) {
  const { t } = useI18n();
  if (!selectedCount) return null;

  return (
    <div className="mb-2 flex flex-wrap items-center gap-3 rounded-lg border border-primary/20 bg-primary/5 px-4 py-2.5">
      <CheckSquare className="size-4 shrink-0 text-primary" />
      <span className="text-sm font-medium">
        {t('dashboard.selectedOperations', { count: selectedCount, total })}
      </span>
      <div className="h-4 w-px bg-border" />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" size="sm" className="h-8 gap-1.5 text-sm font-medium">
            <MoreVertical className="size-3.5" />
            {t('dashboard.bulkActions')}
            <ChevronDown className="size-3.5" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-48">
          {children}
        </DropdownMenuContent>
      </DropdownMenu>
      <Button
        variant="ghost"
        size="sm"
        className="ml-auto h-8 px-2 text-xs text-muted-foreground"
        onClick={onClear}
      >
        <X className="mr-1 size-3" />
        {t('dashboard.clearSelection')}
      </Button>
    </div>
  );
}
