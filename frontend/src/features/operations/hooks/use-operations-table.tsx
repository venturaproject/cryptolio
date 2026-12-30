import { useMemo, useState } from 'react';
import {
  getCoreRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type OnChangeFn,
  type RowSelectionState,
  type SortingState,
} from '@tanstack/react-table';
import { ChevronsUpDown } from 'lucide-react';
import { Checkbox } from '@/shared/ui/checkbox';
import { useI18n } from '@/i18n/context';
import type { OperationFilterValues, OperationRecord, OperationTypeRecord } from '../model/types';

export function useOperationsTable({
  operations,
  operationTypes,
  operationFilters,
  operationSearch,
  operationPriceChanges,
  operationTotals,
  rowSelection,
  onRowSelectionChange,
}: {
  operations: OperationRecord[];
  operationTypes: OperationTypeRecord[];
  operationFilters: OperationFilterValues;
  operationSearch: string;
  operationPriceChanges: Record<
    string,
    { purchasePrice: number; currentPrice: number; difference: number; percent: number }
  >;
  operationTotals: Record<string, number>;
  rowSelection: RowSelectionState;
  onRowSelectionChange: OnChangeFn<RowSelectionState>;
}) {
  const { t } = useI18n();
  const [sorting, setSorting] = useState<SortingState>([]);
  const filteredOperations = useMemo(
    () =>
      operations.filter(
        (operation) =>
          (!operationFilters.types.length ||
            operationFilters.types.includes(
              operationTypes.find((type) => type.code === operation.type)?.effect ?? operation.type,
            )) &&
          (!operationFilters.symbols.length ||
            operationFilters.symbols.includes(operation.symbol)) &&
          (!operationFilters.dateFrom || operation.date >= operationFilters.dateFrom) &&
          (!operationFilters.dateTo || operation.date <= operationFilters.dateTo) &&
          `${operation.symbol} ${operation.type} ${operationTypes.find((type) => type.code === operation.type)?.name ?? ''} ${operation.notes}`
            .toLowerCase()
            .includes(operationSearch.toLowerCase()),
      ),
    [operations, operationSearch, operationTypes, operationFilters],
  );
  const columns = useMemo(() => {
    const sortable = (
      key: string,
      label: string,
      getValue: (operation: OperationRecord) => string | number,
    ) => ({
      id: key,
      accessorFn: getValue,
      header: ({ column }: { column: import('@tanstack/react-table').Column<OperationRecord> }) => (
        <button
          type="button"
          className="-ml-3 inline-flex h-8 cursor-pointer items-center gap-2 rounded-md px-3 text-xs font-medium hover:bg-accent"
          onClick={column.getToggleSortingHandler()}
        >
          {label}
          <ChevronsUpDown className="size-3.5 text-muted-foreground" />
        </button>
      ),
    });
    return [
      {
        id: 'select',
        enableSorting: false,
        header: ({ table }: { table: import('@tanstack/react-table').Table<OperationRecord> }) => (
          <Checkbox
            aria-label={t('dashboard.selectAllOperations')}
            checked={
              table.getIsAllPageRowsSelected() ||
              (table.getIsSomePageRowsSelected() && 'indeterminate')
            }
            onCheckedChange={(checked) => table.toggleAllPageRowsSelected(!!checked)}
          />
        ),
        cell: ({ row }: { row: import('@tanstack/react-table').Row<OperationRecord> }) => (
          <Checkbox
            aria-label={t('dashboard.selectOperation')}
            checked={row.getIsSelected()}
            onCheckedChange={(checked) => row.toggleSelected(!!checked)}
          />
        ),
      },
      sortable('symbol', t('dashboard.operationAsset'), (operation) => operation.symbol),
      sortable('type', t('dashboard.type'), (operation) => operation.type),
      sortable('date', t('dashboard.date'), (operation) => operation.date),
      sortable('quantity', t('dashboard.quantity'), (operation) => Number(operation.quantity)),
      sortable('unitPriceEur', t('dashboard.unitPrice'), (operation) =>
        Number(operation.unitPriceEur),
      ),
      sortable(
        'marketChange',
        t('dashboard.operationChange'),
        (operation) => operationPriceChanges[operation.id]?.percent ?? Number.NEGATIVE_INFINITY,
      ),
      sortable(
        'total',
        t('dashboard.total'),
        (operation) => operationTotals[operation.id] ?? Number.NEGATIVE_INFINITY,
      ),
      { id: 'actions', enableSorting: false, header: '' },
    ];
  }, [operationPriceChanges, operationTotals, t]);

  // TanStack Table's stateful API is intentionally used outside React Compiler memoization.
  // oxlint-disable-next-line react(incompatible-library)
  const table = useReactTable({
    data: filteredOperations,
    columns,
    state: { sorting, rowSelection },
    onSortingChange: setSorting,
    onRowSelectionChange,
    getRowId: (operation) => operation.id,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    autoResetPageIndex: false,
    initialState: { pagination: { pageSize: 10 } },
  });

  return { table, filteredOperations };
}
