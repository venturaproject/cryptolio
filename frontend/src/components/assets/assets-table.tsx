import { useMemo, useState } from 'react';
import {
  flexRender,
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type Column,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import { ChevronsUpDown, Search } from 'lucide-react';
import { DataTablePaginationFooter } from '@/components/data-table/data-table-pagination';
import { DataTableViewOptions } from '@/components/data-table/data-table-view-options';
import { OperationPriceComparison } from '@/components/operations/operation-price-comparison';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useI18n } from '@/i18n/context';

export type AssetsTableRow = {
  symbol: string;
  name: string;
  logoUrl: string | null | undefined;
  marketPrice: number | null;
  averageCost: number | null;
  quantity: number | null;
  gain: number | null;
  averageCostDifference: number | null;
  averageCostChangePercent: number | null;
  currentValue: number | null;
};

function sortableColumn(
  id: string,
  label: string,
  accessorFn: (row: AssetsTableRow) => string | number,
): ColumnDef<AssetsTableRow> {
  return {
    id,
    accessorFn,
    header: ({ column }: { column: Column<AssetsTableRow> }) => (
      <button
        type="button"
        className="-ml-3 inline-flex h-8 cursor-pointer items-center gap-2 rounded-md px-3 text-xs font-medium hover:bg-accent"
        onClick={column.getToggleSortingHandler()}
      >
        {label}
        <ChevronsUpDown className="size-3.5 text-muted-foreground" />
      </button>
    ),
  };
}

export function AssetsTable({
  rows,
  formatPortfolioCurrency,
  formatSelectedCurrency,
  onSelectAsset,
}: {
  rows: AssetsTableRow[];
  formatPortfolioCurrency: (value: number) => string;
  formatSelectedCurrency: (value: number) => string;
  onSelectAsset: (symbol: string) => void;
}) {
  const { t, language } = useI18n();
  const [search, setSearch] = useState('');
  const [sorting, setSorting] = useState<SortingState>([]);
  const quantityFormat = useMemo(
    () =>
      new Intl.NumberFormat(language === 'es' ? 'es-ES' : 'en-US', { maximumFractionDigits: 0 }),
    [language],
  );
  const filteredRows = useMemo(() => {
    const query = search.trim().toLocaleLowerCase(language === 'es' ? 'es-ES' : 'en-US');
    if (!query) return rows;
    return rows.filter(({ name, symbol }) =>
      `${name} ${symbol}`.toLocaleLowerCase(language === 'es' ? 'es-ES' : 'en-US').includes(query),
    );
  }, [language, rows, search]);
  const columns = useMemo<ColumnDef<AssetsTableRow>[]>(
    () => [
      {
        ...sortableColumn(
          'asset',
          t('dashboard.operationAsset'),
          (row) => `${row.name} ${row.symbol}`,
        ),
        cell: ({ row }) => {
          const asset = row.original;
          return (
            <div className="flex items-center gap-3">
              {asset.logoUrl ? (
                <img
                  src={asset.logoUrl}
                  alt=""
                  className="size-8 rounded-full"
                  loading="lazy"
                  decoding="async"
                />
              ) : (
                <span className={`coin-mark small ${asset.symbol.toLowerCase()}`}>
                  {asset.symbol.slice(0, 1)}
                </span>
              )}
              <button
                type="button"
                className="text-left hover:underline"
                onClick={() => onSelectAsset(asset.symbol)}
              >
                <b>{asset.name}</b>
                <span className="ml-2 text-xs text-muted-foreground">{asset.symbol}</span>
              </button>
            </div>
          );
        },
      },
      {
        ...sortableColumn(
          'marketPrice',
          t('dashboard.marketPrice'),
          (row) => row.marketPrice ?? -Infinity,
        ),
        cell: ({ row }) =>
          row.original.marketPrice == null ? '—' : formatSelectedCurrency(row.original.marketPrice),
      },
      {
        ...sortableColumn(
          'averageCost',
          t('dashboard.averagePurchasePrice'),
          (row) => row.averageCost ?? -Infinity,
        ),
        cell: ({ row }) =>
          row.original.averageCost == null
            ? '—'
            : formatPortfolioCurrency(row.original.averageCost),
      },
      {
        ...sortableColumn('quantity', t('dashboard.quantity'), (row) => row.quantity ?? -Infinity),
        cell: ({ row }) =>
          row.original.quantity == null ? '—' : quantityFormat.format(row.original.quantity),
      },
      {
        ...sortableColumn(
          'estimatedGain',
          t('dashboard.estimatedGain'),
          (row) => row.gain ?? -Infinity,
        ),
        cell: ({ row }) => {
          const asset = row.original;
          if (asset.averageCost == null || asset.marketPrice == null || asset.gain == null) {
            return '—';
          }
          return (
            <div className="flex min-w-0 items-center gap-3">
              <OperationPriceComparison
                purchasePrice={asset.averageCost}
                currentPrice={asset.marketPrice}
                difference={asset.averageCostDifference ?? 0}
                percent={asset.averageCostChangePercent ?? 0}
                purchaseLabel={t('operation.averageCost')}
                currentLabel={t('operation.currentQuote')}
                changeLabel={t('dashboard.estimatedGain')}
                formatValue={formatPortfolioCurrency}
                locale={language === 'es' ? 'es-ES' : 'en-US'}
              />
              <p
                className={`whitespace-nowrap text-xs font-medium tabular-nums ${
                  asset.gain >= 0
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {asset.gain > 0 ? '+' : ''}
                {formatPortfolioCurrency(asset.gain)}
              </p>
            </div>
          );
        },
      },
      {
        ...sortableColumn(
          'positionValue',
          t('dashboard.positionValue'),
          (row) => row.currentValue ?? -Infinity,
        ),
        cell: ({ row }) =>
          row.original.averageCost != null && row.original.marketPrice != null
            ? formatPortfolioCurrency(row.original.currentValue ?? 0)
            : '—',
      },
    ],
    [formatPortfolioCurrency, formatSelectedCurrency, language, onSelectAsset, quantityFormat, t],
  );
  // TanStack Table's stateful API is intentionally used outside React Compiler memoization.
  // oxlint-disable-next-line react(incompatible-library)
  const table = useReactTable({
    data: filteredRows,
    columns,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    autoResetPageIndex: false,
    initialState: { pagination: { pageSize: 10 } },
  });

  return (
    <>
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
        <label className="flex h-9 min-w-0 w-full items-center gap-2 rounded-md border border-input bg-background px-3 text-muted-foreground sm:w-72">
          <Search className="size-4 shrink-0" />
          <input
            className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              table.setPageIndex(0);
            }}
            placeholder={t('dashboard.searchAssets')}
          />
        </label>
        <DataTableViewOptions
          table={table}
          columnLabels={{
            asset: t('dashboard.operationAsset'),
            marketPrice: t('dashboard.marketPrice'),
            averageCost: t('dashboard.averagePurchasePrice'),
            quantity: t('dashboard.quantity'),
            estimatedGain: t('dashboard.estimatedGain'),
            positionValue: t('dashboard.positionValue'),
          }}
        />
      </div>
      <div className="overflow-x-auto">
        <Table className="min-w-[1000px] table-fixed">
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.isPlaceholder
                      ? null
                      : flexRender(header.column.columnDef.header, header.getContext())}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.length ? (
              table.getRowModel().rows.map(({ id }) => (
                <TableRow key={id}>
                  {table
                    .getRow(id)
                    ?.getVisibleCells()
                    .map((cell) => (
                      <TableCell key={cell.id}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                </TableRow>
              ))
            ) : (
              <TableRow>
                <TableCell
                  colSpan={table.getVisibleLeafColumns().length}
                  className="h-40 text-center"
                >
                  <b>{t('dashboard.noResults')}</b>
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <DataTablePaginationFooter table={table} inset />
    </>
  );
}
