import { flexRender, type Table as TableInstance } from '@tanstack/react-table';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Download,
  FileText,
  MoreVertical,
  Pencil,
  Plus,
  ReceiptText,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useI18n } from '@/i18n/context';
import { ImportPurchasesDialog } from '@/components/operations/import-purchases-dialog';
import {
  OperationFilters,
  type OperationFilterValues,
} from '@/components/operations/operation-filters';
import { OperationPriceComparison } from '@/components/operations/operation-price-comparison';
import { OperationsBulkActions } from '@/components/data-table/operations-bulk-actions';
import { DataTableFrame } from '@/components/data-table/data-table-frame';
import { DataTableViewOptions } from '@/components/data-table/data-table-view-options';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { StatCard } from '@/components/dashboard/stat-card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import type { OperationsPageOperation, OperationsPageType } from './types';
import { printOperation } from '@/lib/print-operation';
import { toast } from 'sonner';

type OperationPriceChange = {
  purchasePrice: number;
  currentPrice: number;
  difference: number;
  percent: number;
};

export function OperationsPage({
  operations,
  operationTypes,
  operationPriceChanges,
  operationTotals,
  table,
  search,
  onSearchChange,
  filters,
  onFiltersChange,
  onClearFilters,
  selectedCount,
  onClearSelection,
  onDeleteSelected,
  onExportSelected,
  onCreate,
  onEdit,
  onDelete,
  importOpen,
  onImportOpenChange,
  onImported,
  assetLogo,
  formatCurrency,
  formatPortfolioCurrency,
}: {
  operations: OperationsPageOperation[];
  operationTypes: OperationsPageType[];
  operationPriceChanges: Record<string, OperationPriceChange>;
  operationTotals: Record<string, number>;
  table: TableInstance<OperationsPageOperation>;
  search: string;
  onSearchChange: (value: string) => void;
  filters: OperationFilterValues;
  onFiltersChange: (value: OperationFilterValues) => void;
  onClearFilters: () => void;
  selectedCount: number;
  onClearSelection: () => void;
  onDeleteSelected: () => void;
  onExportSelected: () => void;
  onCreate: () => void;
  onEdit: (operation: OperationsPageOperation) => void;
  onDelete: (id: string) => void;
  importOpen: boolean;
  onImportOpenChange: (open: boolean) => void;
  onImported: () => void;
  assetLogo: (symbol: string) => string | null | undefined;
  formatCurrency: (value: number) => string;
  formatPortfolioCurrency: (value: number) => string;
}) {
  const { t, language } = useI18n();
  const quantityFmt = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 0 });
  const symbols = [...new Set(operations.map((operation) => operation.symbol))].sort();
  const exportOperationPdf = (
    operation: OperationsPageOperation,
    typeName: string,
    priceChange?: OperationPriceChange,
  ) => {
    const source =
      operation.priceQuoteSource === 'manual'
        ? t('operation.quoteSourceManual')
        : operation.priceQuoteSource === 'coingecko-daily'
          ? t('operation.quoteSourceHistorical')
          : operation.priceQuoteSource === 'coingecko-spot'
            ? t('operation.quoteSourceMarket')
            : (operation.priceQuoteSource ?? '');
    const unitPrice = Number(operation.unitPriceEur);
    const opened = printOperation(
      {
        id: operation.id,
        type: operation.type,
        typeName,
        typeColor: operationTypes.find((candidate) => candidate.code === operation.type)?.color,
        symbol: operation.symbol,
        assetName: operation.symbol,
        assetLogo: assetLogo(operation.symbol),
        date: new Date(`${operation.date}T12:00:00`).toLocaleDateString(
          language === 'es' ? 'es-ES' : 'en-US',
          { day: '2-digit', month: 'long', year: 'numeric' },
        ),
        quantity: quantityFmt.format(Number(operation.quantity)),
        unitPrice: formatCurrency(unitPrice),
        fee: formatPortfolioCurrency(Number(operation.feeEur)),
        total: formatPortfolioCurrency(operationTotals[operation.id] ?? 0),
        notes: operation.notes,
        priceQuotedAt: operation.priceQuotedAt
          ? new Date(operation.priceQuotedAt).toLocaleString(language === 'es' ? 'es-ES' : 'en-US')
          : '',
        priceQuoteSource: source,
        currentQuote: priceChange ? formatPortfolioCurrency(priceChange.currentPrice) : '',
        priceChange: priceChange
          ? `${formatPortfolioCurrency(priceChange.difference)} (${priceChange.percent > 0 ? '+' : ''}${priceChange.percent.toFixed(2)}%)`
          : '',
      },
      {
        language,
        documentTitle: t('operation.pdfTitle'),
        eyebrow: t('operation.pdfEyebrow'),
        details: t('operation.detailsTitle'),
        operationId: t('operation.id'),
        asset: t('operation.asset'),
        type: t('operation.type'),
        date: t('operation.date'),
        quantity: t('operation.quantity'),
        unitPrice: t('operation.unitPrice'),
        fee: t('operation.pdfFee'),
        total: t('operation.total'),
        notes: t('operation.pdfNotes'),
        quoteDate: t('operation.pdfQuoteDate'),
        quoteSource: t('operation.pdfQuoteSource'),
        currentQuote: t('operation.currentQuote'),
        priceChange: t('operation.priceChange'),
        noNotes: t('operation.pdfNoNotes'),
        footer: t('operation.pdfFooter'),
      },
    );
    if (!opened) toast.error(t('operation.pdfPopupBlocked'));
  };

  return (
    <>
      <ImportPurchasesDialog
        open={importOpen}
        onOpenChange={onImportOpenChange}
        onImported={onImported}
      />
      <section
        id="operations"
        className="flex flex-col gap-4 pt-3 sm:flex-row sm:items-end sm:justify-between"
      >
        <div className="space-y-2">
          <p className="text-sm font-medium text-muted-foreground">
            {t('dashboard.activityEyebrow')}
          </p>
          <h1 className="text-2xl font-bold tracking-tight md:text-3xl">
            {t('dashboard.operationsTitle')}
          </h1>
          <p className="max-w-2xl text-sm text-muted-foreground">
            {t('dashboard.operationsSubtitle')}
          </p>
        </div>
      </section>
      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <StatCard
          title={t('dashboard.allOperations')}
          value={String(operations.length)}
          description={t('dashboard.allOperationsDescription')}
          icon={ReceiptText}
          tooltip={t('dashboard.allOperationsDescription')}
          sparklineColor="#6366f1"
        />
        <StatCard
          title={t('dashboard.buyOperations')}
          value={String(
            operations.filter(
              (operation) =>
                operationTypes.find((type) => type.code === operation.type)?.effect === 'BUY' ||
                operation.type === 'BUY',
            ).length,
          )}
          description={t('dashboard.buyOperationsDescription')}
          icon={ArrowDownLeft}
          tooltip={t('dashboard.buyOperationsDescription')}
          sparklineColor="#10b981"
        />
        <StatCard
          title={t('dashboard.sellOperations')}
          value={String(
            operations.filter(
              (operation) =>
                operationTypes.find((type) => type.code === operation.type)?.effect === 'SELL' ||
                operation.type === 'SELL',
            ).length,
          )}
          description={t('dashboard.sellOperationsDescription')}
          icon={ArrowUpRight}
          tooltip={t('dashboard.sellOperationsDescription')}
          sparklineColor="#f97316"
        />
      </section>
      <DataTableFrame
        table={table}
        title={t('dashboard.operationsTitle')}
        description={t('dashboard.operationsSubtitle')}
        cardId="operations-table"
        cardClassName="scroll-mt-20"
        toolbar={
          <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
            <label className="flex h-9 min-w-0 w-full items-center gap-2 rounded-md border border-input bg-background px-3 text-muted-foreground sm:w-72">
              <Search className="size-4 shrink-0" />
              <input
                className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
                value={search}
                onChange={(event) => {
                  onSearchChange(event.target.value);
                  table.setPageIndex(0);
                }}
                placeholder={t('header.search')}
              />
            </label>
            <div className="flex shrink-0 items-center gap-2">
              <Button variant="outline" onClick={() => onImportOpenChange(true)}>
                <Upload className="size-4" />
                {t('operation.importAction')}
              </Button>
              <OperationFilters
                values={filters}
                types={operationTypes}
                symbols={symbols}
                onChange={(next) => {
                  onFiltersChange(next);
                  table.setPageIndex(0);
                }}
                onClear={onClearFilters}
              />
              <DataTableViewOptions
                table={table}
                columnLabels={{
                  select: t('dashboard.selectOperation'),
                  symbol: t('dashboard.operationAsset'),
                  type: t('dashboard.type'),
                  date: t('dashboard.date'),
                  quantity: t('dashboard.quantity'),
                  unitPriceEur: t('dashboard.unitPrice'),
                  marketChange: t('dashboard.operationChange'),
                  total: t('dashboard.total'),
                }}
              />
              <Button onClick={onCreate}>
                <Plus className="size-4" />
                {t('dashboard.newOperation')}
              </Button>
            </div>
          </div>
        }
        beforeCard={
          <OperationsBulkActions
            selectedCount={selectedCount}
            total={operations.length}
            onClear={onClearSelection}
          >
            <DropdownMenuItem
              className="text-destructive focus:text-destructive"
              onClick={onDeleteSelected}
            >
              <Trash2 className="mr-2 size-4" />
              {t('dashboard.deleteSelected')}
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onExportSelected}>
              <Download className="mr-2 size-4" />
              {t('dashboard.exportExcel')}
            </DropdownMenuItem>
          </OperationsBulkActions>
        }
      >
        <div className="overflow-x-auto">
          <Table className="min-w-[700px]">
            <TableHeader>
              <TableRow>
                {table
                  .getHeaderGroups()
                  .map((group) =>
                    group.headers.map((header) => (
                      <TableHead key={header.id}>
                        {header.isPlaceholder
                          ? null
                          : flexRender(header.column.columnDef.header, header.getContext())}
                      </TableHead>
                    )),
                  )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="h-40 text-center">
                    <div className="mx-auto flex max-w-sm flex-col items-center gap-2">
                      <span className="text-2xl text-muted-foreground">↗</span>
                      <b>
                        {operations.length ? t('dashboard.noResults') : t('dashboard.noOperations')}
                      </b>
                      <span className="text-sm text-muted-foreground">
                        {operations.length
                          ? t('dashboard.searchHint')
                          : t('dashboard.firstOperationHint')}
                      </span>
                      <button
                        className="text-sm font-medium text-primary hover:underline"
                        onClick={onCreate}
                      >
                        {t('dashboard.addOperation')} →
                      </button>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                table.getRowModel().rows.map(({ original: operation, id }) => {
                  const type = operationTypes.find((item) => item.code === operation.type);
                  const effect = type?.effect ?? (operation.type === 'BUY' ? 'BUY' : 'SELL');
                  const color = type?.color ?? (effect === 'BUY' ? '#16a34a' : '#dc2626');
                  const priceChange = operationPriceChanges[operation.id];
                  return (
                    <TableRow
                      key={id}
                      className="cursor-pointer"
                      tabIndex={0}
                      onClick={(event) => {
                        const target = event.target as HTMLElement;
                        if (target.closest('button, a, input, [role="menu"], [role="menuitem"]')) {
                          return;
                        }
                        onEdit(operation);
                      }}
                      onKeyDown={(event) => {
                        if (event.target === event.currentTarget && event.key === 'Enter') {
                          event.preventDefault();
                          onEdit(operation);
                        }
                      }}
                    >
                      <TableCell>
                        <Checkbox
                          aria-label={t('dashboard.selectOperation')}
                          checked={table.getRow(id)?.getIsSelected() ?? false}
                          onCheckedChange={(checked) => table.getRow(id)?.toggleSelected(!!checked)}
                        />
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center gap-2">
                          <CryptoLogo symbol={operation.symbol} src={assetLogo(operation.symbol)} />
                          <b>{operation.symbol}</b>
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className="gap-1.5 whitespace-nowrap"
                          style={{
                            backgroundColor: `${color}20`,
                            borderColor: `${color}55`,
                            color,
                          }}
                        >
                          {effect === 'BUY' ? (
                            <ArrowDownLeft size={14} aria-hidden="true" />
                          ) : (
                            <ArrowUpRight size={14} aria-hidden="true" />
                          )}
                          {type?.name ??
                            (effect === 'BUY' ? t('dashboard.buy') : t('dashboard.sell'))}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {new Date(`${operation.date}T12:00:00`).toLocaleDateString(
                          language === 'es' ? 'es-ES' : 'en-US',
                          { day: '2-digit', month: 'short', year: 'numeric' },
                        )}
                      </TableCell>
                      <TableCell>{quantityFmt.format(Number(operation.quantity))}</TableCell>
                      <TableCell>{formatCurrency(Number(operation.unitPriceEur))}</TableCell>
                      <TableCell>
                        {!priceChange ? (
                          <span className="text-muted-foreground">—</span>
                        ) : (
                          <OperationPriceComparison
                            purchasePrice={priceChange.purchasePrice}
                            currentPrice={priceChange.currentPrice}
                            difference={priceChange.difference}
                            percent={priceChange.percent}
                            purchaseLabel={t('operation.purchasePrice')}
                            currentLabel={t('operation.currentQuote')}
                            changeLabel={t('operation.priceChange')}
                            formatValue={formatPortfolioCurrency}
                            locale={language === 'es' ? 'es-ES' : 'en-US'}
                          />
                        )}
                      </TableCell>
                      <TableCell>
                        <b>{formatPortfolioCurrency(operationTotals[operation.id] ?? 0)}</b>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center justify-end gap-1">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-8"
                                aria-label={t('operation.actions')}
                                title={t('operation.actions')}
                              >
                                <MoreVertical className="size-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-48">
                              <DropdownMenuItem onClick={() => onEdit(operation)}>
                                <Pencil />
                                {t('operation.editTitle')}
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                onClick={() =>
                                  exportOperationPdf(
                                    operation,
                                    type?.name ??
                                      (effect === 'BUY' ? t('dashboard.buy') : t('dashboard.sell')),
                                    priceChange,
                                  )
                                }
                              >
                                <FileText />
                                {t('operation.exportPdf')}
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onClick={() => onDelete(operation.id)}
                              >
                                <Trash2 />
                                {t('dashboard.deleteOperation')}
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </DataTableFrame>
    </>
  );
}

function CryptoLogo({ symbol, src }: { symbol: string; src?: string | null }) {
  return (
    <span
      aria-hidden="true"
      className="relative inline-flex size-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted text-[10px] font-semibold text-muted-foreground"
    >
      {symbol.slice(0, 1)}
      {src && (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          className="absolute inset-0 size-full rounded-full bg-background object-contain"
          onError={(event) => {
            event.currentTarget.style.display = 'none';
          }}
        />
      )}
    </span>
  );
}
