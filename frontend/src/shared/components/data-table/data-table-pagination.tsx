import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import type { Table as TableInstance } from '@tanstack/react-table';
import { CardFooter } from '@/shared/ui/card';
import { Button } from '@/shared/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/shared/ui/select';
import { useI18n } from '@/i18n/context';

export function DataTablePagination<TData>({ table }: { table: TableInstance<TData> }) {
  const { t } = useI18n();
  return (
    <div className="flex w-full items-center justify-between gap-3 overflow-auto px-2">
      <div className="hidden flex-1 text-sm text-muted-foreground sm:block">
        {t('table.selectedCount', {
          selected: table.getFilteredSelectedRowModel().rows.length,
          total: table.getFilteredRowModel().rows.length,
        })}
      </div>
      <div className="flex items-center gap-3 lg:gap-6">
        <div className="flex items-center gap-2">
          <p className="hidden text-sm font-medium sm:block">{t('table.rowsPerPage')}</p>
          <Select
            value={`${table.getState().pagination.pageSize}`}
            onValueChange={(value) => table.setPageSize(Number(value))}
          >
            <SelectTrigger className="h-8 w-[70px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent side="top">
              {[10, 20, 30, 40, 50].map((size) => (
                <SelectItem key={size} value={`${size}`}>
                  {size}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex w-[100px] items-center justify-center text-sm font-medium">
          {t('table.page')} {table.getState().pagination.pageIndex + 1} {t('table.of')}{' '}
          {table.getPageCount()}
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            className="hidden h-8 w-8 p-0 lg:flex"
            onClick={() => table.setPageIndex(0)}
            disabled={!table.getCanPreviousPage()}
            aria-label={t('table.firstPage')}
          >
            <ChevronsLeft className="size-4" />
          </Button>
          <Button
            variant="outline"
            className="h-8 w-8 p-0"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
            aria-label={t('table.previousPage')}
          >
            <ChevronLeft className="size-4" />
          </Button>
          <Button
            variant="outline"
            className="h-8 w-8 p-0"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
            aria-label={t('table.nextPage')}
          >
            <ChevronRight className="size-4" />
          </Button>
          <Button
            variant="outline"
            className="hidden h-8 w-8 p-0 lg:flex"
            onClick={() => table.setPageIndex(table.getPageCount() - 1)}
            disabled={!table.getCanNextPage()}
            aria-label={t('table.lastPage')}
          >
            <ChevronsRight className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

export function DataTablePaginationFooter<TData>({
  table,
  inset = false,
}: {
  table: TableInstance<TData>;
  inset?: boolean;
}) {
  const content = <DataTablePagination table={table} />;
  return inset ? (
    <div className="-mx-6 -mb-6 border-t px-6 py-4">{content}</div>
  ) : (
    <CardFooter className="border-t py-4">{content}</CardFooter>
  );
}
