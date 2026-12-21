import { useMemo, useState } from 'react';
import {
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type SortingState,
} from '@tanstack/react-table';
import { ArrowLeft, ChevronsUpDown, Search } from 'lucide-react';
import { DataTableFrame } from '@/components/data-table/data-table-frame';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useI18n } from '@/i18n/context';
import type { OperationsPageOperation, OperationsPageType } from '@/pages/operations/types';
import type { AssetsTableRow } from './assets-table';

type QuotePoint = { capturedAt: string; priceEur: number };

function MiniChart({ values, color }: { values: number[]; color: string }) {
  if (values.length < 2) {
    return <div className="h-10 w-24 shrink-0 rounded bg-muted/50" aria-hidden="true" />;
  }
  const min = Math.min(...values);
  const range = Math.max(...values) - min || 1;
  const points = values
    .map((value, index) => {
      const x = (index / (values.length - 1)) * 100;
      const y = 34 - ((value - min) / range) * 28;
      return `${x},${y}`;
    })
    .join(' ');
  return (
    <svg viewBox="0 0 100 40" className="h-10 w-24 shrink-0" aria-hidden="true">
      <polyline points={points} fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function AssetDetailView({
  asset,
  holding,
  operations,
  operationTypes,
  quoteHistory,
  formatPortfolioCurrency,
  formatSelectedCurrency,
  onBack,
}: {
  asset: AssetsTableRow;
  holding?: { quantity: number; invested: number };
  operations: OperationsPageOperation[];
  operationTypes: OperationsPageType[];
  quoteHistory: QuotePoint[];
  formatPortfolioCurrency: (value: number) => string;
  formatSelectedCurrency: (value: number) => string;
  onBack: () => void;
}) {
  const { t, language } = useI18n();
  const locale = language === 'es' ? 'es-ES' : 'en-US';
  const [sorting, setSorting] = useState<SortingState>([]);
  const [search, setSearch] = useState('');
  const history = useMemo(
    () =>
      [...operations]
        .filter((operation) => operation.symbol === asset.symbol)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [asset.symbol, operations],
  );
  const columns = useMemo<ColumnDef<OperationsPageOperation>[]>(
    () => [
      {
        accessorKey: 'date',
        header: ({ column }) => (
          <button
            type="button"
            className="inline-flex items-center gap-2"
            onClick={column.getToggleSortingHandler()}
          >
            {t('dashboard.date')} <ChevronsUpDown className="size-3.5 text-muted-foreground" />
          </button>
        ),
        cell: ({ row }) =>
          new Intl.DateTimeFormat(locale).format(new Date(`${row.original.date}T12:00:00`)),
      },
      {
        accessorKey: 'type',
        header: ({ column }) => (
          <button
            type="button"
            className="inline-flex items-center gap-2"
            onClick={column.getToggleSortingHandler()}
          >
            {t('dashboard.type')} <ChevronsUpDown className="size-3.5 text-muted-foreground" />
          </button>
        ),
        cell: ({ row }) =>
          operationTypes.find((type) => type.code === row.original.type)?.name ?? row.original.type,
      },
      {
        accessorKey: 'quantity',
        header: ({ column }) => (
          <button
            type="button"
            className="inline-flex items-center gap-2"
            onClick={column.getToggleSortingHandler()}
          >
            {t('dashboard.quantity')} <ChevronsUpDown className="size-3.5 text-muted-foreground" />
          </button>
        ),
        cell: ({ row }) => row.original.quantity,
      },
      {
        accessorKey: 'unitPriceEur',
        header: ({ column }) => (
          <button
            type="button"
            className="inline-flex items-center gap-2"
            onClick={column.getToggleSortingHandler()}
          >
            {t('dashboard.unitPrice')} <ChevronsUpDown className="size-3.5 text-muted-foreground" />
          </button>
        ),
        cell: ({ row }) => formatPortfolioCurrency(Number(row.original.unitPriceEur)),
      },
      {
        id: 'total',
        accessorFn: (row) => Number(row.quantity) * Number(row.unitPriceEur) + Number(row.feeEur),
        header: ({ column }) => (
          <button
            type="button"
            className="inline-flex items-center gap-2"
            onClick={column.getToggleSortingHandler()}
          >
            {t('dashboard.total')} <ChevronsUpDown className="size-3.5 text-muted-foreground" />
          </button>
        ),
        cell: ({ getValue }) => formatPortfolioCurrency(Number(getValue())),
      },
    ],
    [formatPortfolioCurrency, locale, operationTypes, t],
  );
  // TanStack Table's stateful API is intentionally used outside React Compiler memoization.
  // oxlint-disable-next-line react(incompatible-library)
  const table = useReactTable({
    data: history,
    columns,
    state: { sorting, globalFilter: search },
    onSortingChange: setSorting,
    onGlobalFilterChange: setSearch,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: { pagination: { pageSize: 10 } },
  });
  const quoteValues = quoteHistory.map(({ priceEur }) => priceEur);
  const metrics = [
    {
      label: t('dashboard.marketPrice'),
      value: asset.marketPrice == null ? '—' : formatSelectedCurrency(asset.marketPrice),
      color: '#3b82f6',
    },
    {
      label: t('dashboard.quantity'),
      value: new Intl.NumberFormat(locale, { maximumFractionDigits: 8 }).format(
        holding?.quantity ?? 0,
      ),
      color: '#8b5cf6',
    },
    {
      label: t('dashboard.averagePurchasePrice'),
      value: asset.averageCost == null ? '—' : formatPortfolioCurrency(asset.averageCost),
      color: '#f97316',
    },
    {
      label: t('dashboard.positionValue'),
      value: asset.currentValue == null ? '—' : formatPortfolioCurrency(asset.currentValue),
      color: '#10b981',
    },
    {
      label: t('assets.invested'),
      value: holding == null ? '—' : formatPortfolioCurrency(holding.invested),
      color: '#6366f1',
    },
    {
      label: t('dashboard.estimatedGain'),
      value:
        asset.gain == null
          ? '—'
          : `${asset.gain > 0 ? '+' : ''}${formatPortfolioCurrency(asset.gain)}`,
      color: asset.gain != null && asset.gain < 0 ? '#ef4444' : '#22c55e',
    },
    {
      label: t('assets.returnPercent'),
      value:
        asset.averageCostChangePercent == null
          ? '—'
          : `${asset.averageCostChangePercent >= 0 ? '+' : ''}${asset.averageCostChangePercent.toLocaleString(locale, { maximumFractionDigits: 2 })}%`,
      color:
        asset.averageCostChangePercent != null && asset.averageCostChangePercent < 0
          ? '#ef4444'
          : '#22c55e',
    },
  ];

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-6 pt-6">
          <div className="space-y-3">
            <Button variant="ghost" size="sm" className="-ml-2 w-fit" onClick={onBack}>
              <ArrowLeft className="size-4" />
              {t('assets.backToList')}
            </Button>
            <div className="flex items-center gap-3">
              {asset.logoUrl ? (
                <img src={asset.logoUrl} alt="" className="size-9 rounded-full" />
              ) : (
                <span className={`coin-mark small ${asset.symbol.toLowerCase()}`}>
                  {asset.symbol.slice(0, 1)}
                </span>
              )}
              <div>
                <h2 className="text-xl font-semibold">{asset.name}</h2>
                <p className="text-sm text-muted-foreground">{asset.symbol}</p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground">{t('assets.detailDescription')}</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {metrics.map((metric) => (
              <div
                className="flex min-w-0 items-end justify-between gap-2 rounded-lg border p-4"
                key={metric.label}
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium text-muted-foreground">
                    {metric.label}
                  </p>
                  <p className="mt-1 truncate text-lg font-semibold tabular-nums">{metric.value}</p>
                </div>
                <MiniChart values={quoteValues} color={metric.color} />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
      <DataTableFrame
        table={table}
        title={t('assets.operationHistory')}
        description={t('assets.operationHistoryDescription')}
        toolbar={
          <label className="flex h-9 min-w-0 items-center gap-2 rounded-md border border-input bg-background px-3 text-muted-foreground sm:ml-auto sm:w-72">
            <Search className="size-4 shrink-0" />
            <input
              className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                table.setPageIndex(0);
              }}
              placeholder={t('admin.search')}
              aria-label={t('admin.search')}
            />
          </label>
        }
      >
        <div className="overflow-x-auto rounded-md border">
          <Table>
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
                table.getRowModel().rows.map((row) => (
                  <TableRow key={row.id}>
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        {flexRender(cell.column.columnDef.cell, cell.getContext())}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={columns.length} className="h-28 text-center">
                    {t('assets.noOperations')}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </DataTableFrame>
    </div>
  );
}
