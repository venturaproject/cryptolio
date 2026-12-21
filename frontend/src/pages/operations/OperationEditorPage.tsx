import type { Dispatch, FormEvent, SetStateAction } from 'react';
import { useMemo } from 'react';
import { Check, ChevronLeft, FileText, MoreVertical, Pencil, Plus } from 'lucide-react';
import { Currency } from '@/domain/currency';
import { useI18n } from '@/i18n/context';
import type { CryptoAssetOption } from '@/components/operations/asset-selector';
import { AssetSelector } from '@/components/operations/asset-selector';
import { DatePicker } from '@/components/ui/date-picker';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { OperationSummaryCard } from '@/components/operations/operation-summary-card';
import {
  OperationTypeManagerDialog,
  type OperationTypeDraft,
  type OperationTypeOption,
} from '@/components/operations/operation-type-manager-dialog';
import type { OperationsPageOperation } from './types';
import { printOperation } from '@/lib/print-operation';
import { toast } from 'sonner';

export type OperationEditorForm = {
  type: string;
  symbol: string;
  date: string;
  quantity: string;
  unitPriceEur: string;
  notes: string;
};

export type OperationEditorQuote = {
  priceEur: number;
  quotedAt: string;
  source: string;
};

export function OperationEditor({
  editingOperation,
  creatingOperation,
  form,
  setForm,
  error,
  onSubmit,
  onClose,
  availableOperationTypes,
  coinCatalog,
  personalSymbols,
  displayCurrency,
  manualPriceEnabled,
  setManualPriceEnabled,
  manualUnitPriceInput,
  setManualUnitPriceInput,
  currencyMultiplier,
  formatCurrencyInput,
  displayedUnitPrice,
  quote,
  quotePending,
  feeEurInput,
  setFeeEurInput,
  currencyInputToEur,
  formatCurrency,
  assetName,
  assetLogo,
  currentOperationPrice,
  currentQuotePending,
  manageTypes,
  setManageTypes,
  editingType,
  typeDraft,
  setTypeDraft,
  onSaveType,
  onEditType,
  onCancelEditType,
}: {
  editingOperation: OperationsPageOperation | null;
  creatingOperation: boolean;
  form: OperationEditorForm;
  setForm: Dispatch<SetStateAction<OperationEditorForm>>;
  error: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClose: () => void;
  availableOperationTypes: OperationTypeOption[];
  coinCatalog: CryptoAssetOption[];
  personalSymbols: string[];
  displayCurrency: Currency;
  manualPriceEnabled: boolean;
  setManualPriceEnabled: Dispatch<SetStateAction<boolean>>;
  manualUnitPriceInput: string;
  setManualUnitPriceInput: Dispatch<SetStateAction<string>>;
  currencyMultiplier: number;
  formatCurrencyInput: (amount: string, maximumFractionDigits?: number) => string;
  displayedUnitPrice: string;
  quote?: OperationEditorQuote;
  quotePending: boolean;
  feeEurInput: string;
  setFeeEurInput: Dispatch<SetStateAction<string>>;
  currencyInputToEur: (amount: string) => string;
  formatCurrency: (amount: number) => string;
  assetName: (symbol: string) => string;
  assetLogo: (symbol: string) => string | null | undefined;
  currentOperationPrice: number | null;
  currentQuotePending: boolean;
  manageTypes: boolean;
  setManageTypes: Dispatch<SetStateAction<boolean>>;
  editingType: OperationTypeOption | null;
  typeDraft: OperationTypeDraft;
  setTypeDraft: Dispatch<SetStateAction<OperationTypeDraft>>;
  onSaveType: () => void;
  onEditType: (type: OperationTypeOption) => void;
  onCancelEditType: () => void;
}) {
  const { t, language } = useI18n();
  const formOperationEffect =
    availableOperationTypes.find((type) => type.code === form.type)?.effect ??
    (form.type === 'BUY' ? 'BUY' : 'SELL');
  const formOperationTypeName =
    availableOperationTypes.find((type) => type.code === form.type)?.name ??
    (formOperationEffect === 'BUY' ? t('dashboard.buy') : t('dashboard.sell'));
  const formTotal =
    (Number(form.quantity) || 0) * (Number(displayedUnitPrice) || 0) +
    (formOperationEffect === 'BUY' ? 1 : -1) * (Number(feeEurInput) || 0);
  const locale = language === 'es' ? 'es-ES' : 'en-US';
  const operationDateLabel = useMemo(
    () =>
      editingOperation
        ? `${editingOperation.symbol} · ${new Date(`${editingOperation.date}T12:00:00`).toLocaleDateString(locale)}`
        : t('operation.dialogDescription'),
    [editingOperation, locale, t],
  );
  const exportOperationPdf = () => {
    if (!editingOperation) return;
    const source =
      editingOperation.priceQuoteSource === 'manual'
        ? t('operation.quoteSourceManual')
        : editingOperation.priceQuoteSource === 'coingecko-daily'
          ? t('operation.quoteSourceHistorical')
          : editingOperation.priceQuoteSource === 'coingecko-spot'
            ? t('operation.quoteSourceMarket')
            : (editingOperation.priceQuoteSource ?? '');
    const currentPrice = currentOperationPrice;
    const unitPrice = Number(displayedUnitPrice) || 0;
    const change =
      currentPrice != null && unitPrice > 0
        ? `${formatCurrency(currentPrice - unitPrice)} (${(currentPrice - unitPrice) / unitPrice > 0 ? '+' : ''}${(((currentPrice - unitPrice) / unitPrice) * 100).toFixed(2)}%)`
        : '';
    const opened = printOperation(
      {
        id: editingOperation.id,
        type: form.type,
        typeName: formOperationTypeName,
        typeColor: availableOperationTypes.find((type) => type.code === form.type)?.color,
        symbol: form.symbol,
        assetName: assetName(form.symbol),
        assetLogo: assetLogo(form.symbol),
        date: form.date
          ? new Date(`${form.date}T12:00:00`).toLocaleDateString(locale, {
              day: '2-digit',
              month: 'long',
              year: 'numeric',
            })
          : '',
        quantity: new Intl.NumberFormat(locale, { maximumFractionDigits: 12 }).format(
          Number(form.quantity) || 0,
        ),
        unitPrice: formatCurrency(unitPrice),
        fee: formatCurrency(Number(feeEurInput) || 0),
        total: formatCurrency(formTotal),
        notes: form.notes,
        priceQuotedAt: editingOperation.priceQuotedAt
          ? new Date(editingOperation.priceQuotedAt).toLocaleString(locale)
          : '',
        priceQuoteSource: source,
        currentQuote: currentPrice == null ? '' : formatCurrency(currentPrice),
        priceChange: change,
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
    <form onSubmit={onSubmit} className="grid gap-4">
      <div className="flex items-center gap-3">
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={t('operation.cancel')}
          onClick={onClose}
        >
          <ChevronLeft className="size-4" />
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight">
            {t(editingOperation ? 'operation.editTitle' : 'operation.dialogTitle')}
          </h1>
          <p className="text-sm text-muted-foreground">{operationDateLabel}</p>
        </div>
        <Button type="button" variant="outline" onClick={onClose}>
          {t('operation.cancel')}
        </Button>
        <Button
          type="submit"
          disabled={creatingOperation && !manualPriceEnabled && (quotePending || !quote)}
        >
          {editingOperation ? <Check className="size-4" /> : <Plus className="size-4" />}
          {t(editingOperation ? 'operation.saveChanges' : 'operation.save')}
        </Button>
        {editingOperation && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label={t('operation.actions')}
                title={t('operation.actions')}
              >
                <MoreVertical className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              <DropdownMenuItem onClick={exportOperationPdf}>
                <FileText />
                {t('operation.exportPdf')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      {error && <div className="error">{error}</div>}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_350px]">
        <Card>
          <CardHeader>
            <CardTitle>{t('operation.detailsTitle')}</CardTitle>
            <CardDescription>{t('operation.dialogDescription')}</CardDescription>
          </CardHeader>
          <CardContent className="grid items-start gap-5 sm:grid-cols-2">
            <label className="grid gap-2 text-sm font-medium">
              {t('operation.type')}
              <Select
                value={form.type}
                onValueChange={(type) => {
                  if (type === '__manage_types__') {
                    setManageTypes(true);
                    return;
                  }
                  setForm((current) => ({ ...current, type }));
                }}
              >
                <SelectTrigger className="font-normal">
                  <SelectValue placeholder={t('operation.selectType')} />
                </SelectTrigger>
                <SelectContent>
                  {availableOperationTypes.map((type) => {
                    const color = type.color ?? (type.effect === 'BUY' ? '#16a34a' : '#dc2626');
                    return (
                      <SelectItem
                        key={type.code}
                        value={type.code}
                        className="justify-between gap-3"
                      >
                        <span className="flex min-w-0 flex-1 items-center justify-between gap-3">
                          <span className="truncate">{type.name}</span>
                          <Badge
                            variant="outline"
                            className="shrink-0 px-2 py-0 text-[10px]"
                            style={{
                              borderColor: `${color}66`,
                              backgroundColor: `${color}18`,
                              color,
                            }}
                          >
                            {t(
                              type.effect === 'BUY'
                                ? 'operation.effectBuy'
                                : 'operation.effectSell',
                            )}
                          </Badge>
                        </span>
                      </SelectItem>
                    );
                  })}
                  <SelectSeparator />
                  <SelectItem value="__manage_types__">
                    <span className="flex items-center gap-2">
                      <Pencil className="size-4" />
                      {t('operation.manageTypes')}
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </label>
            <label className="grid gap-2 text-sm font-medium">
              {t('operation.asset')}
              <AssetSelector
                value={form.symbol}
                coins={coinCatalog}
                disabled={!!editingOperation}
                personalSymbols={personalSymbols}
                onChange={(symbol) => setForm((current) => ({ ...current, symbol }))}
              />
            </label>
            <label className="grid gap-2 text-sm font-medium">
              {t('operation.date')}
              <DatePicker
                value={form.date}
                onChange={(date) => setForm((current) => ({ ...current, date }))}
              />
              {editingOperation && (
                <small className="font-normal text-muted-foreground">
                  {t('operation.quotedAssetDateEditableNote')}
                </small>
              )}
            </label>
            <label className="grid gap-2 text-sm font-medium">
              {t('operation.quantity')}
              <input
                className="h-10 rounded-md border border-input bg-background px-3 font-normal"
                required
                type="number"
                min="1"
                step="1"
                inputMode="numeric"
                value={form.quantity}
                onChange={(event) =>
                  setForm((current) => ({ ...current, quantity: event.target.value }))
                }
              />
            </label>
            <div className="grid gap-3">
              <label className="grid gap-2 text-sm font-medium">
                {t('operation.unitPrice')} ({displayCurrency})
                <input
                  className={`h-10 rounded-md border border-input px-3 font-normal ${manualPriceEnabled ? 'bg-background' : 'cursor-not-allowed bg-muted text-muted-foreground'}`}
                  required
                  type="number"
                  min="0"
                  step="any"
                  readOnly={!manualPriceEnabled}
                  aria-readonly={!manualPriceEnabled}
                  value={
                    manualPriceEnabled
                      ? manualUnitPriceInput
                      : editingOperation
                        ? String(
                            editingOperation.unitPrice ??
                              Number(form.unitPriceEur) * currencyMultiplier,
                          )
                        : formatCurrencyInput(displayedUnitPrice, 12)
                  }
                  onChange={(event) => setManualUnitPriceInput(event.target.value)}
                />
                {manualPriceEnabled ? (
                  <small className="font-normal text-muted-foreground">
                    {t('operation.manualPriceNote')}
                  </small>
                ) : creatingOperation ? (
                  quotePending ? (
                    <small className="font-normal text-muted-foreground">
                      {t('operation.quoteLoading')}
                    </small>
                  ) : quote ? (
                    <small className="font-normal text-muted-foreground">
                      {t(
                        quote.source === 'coingecko-daily'
                          ? 'operation.dailyQuoteNote'
                          : 'operation.spotQuoteNote',
                        {
                          date: new Intl.DateTimeFormat(locale, {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                            timeZone: 'UTC',
                          }).format(new Date(quote.quotedAt)),
                        },
                      )}
                    </small>
                  ) : (
                    <small className="font-normal text-destructive">
                      {t('operation.quoteUnavailable')}
                    </small>
                  )
                ) : editingOperation?.priceQuoteSource === 'manual' ? (
                  <small className="font-normal text-muted-foreground">
                    {t('operation.manualPriceNote')}
                  </small>
                ) : editingOperation?.priceQuotedAt ? (
                  <small className="font-normal text-muted-foreground">
                    {t(
                      editingOperation.priceQuoteSource === 'coingecko-daily'
                        ? 'operation.dailyQuoteNote'
                        : 'operation.spotQuoteNote',
                      {
                        date: new Intl.DateTimeFormat(locale, {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                          timeZone: 'UTC',
                        }).format(new Date(editingOperation.priceQuotedAt)),
                      },
                    )}
                  </small>
                ) : (
                  <small className="font-normal text-muted-foreground">
                    {t('operation.quoteLegacyNote')}
                  </small>
                )}
              </label>
              {(creatingOperation || editingOperation) && (
                <label className="flex items-start gap-2 text-sm font-medium">
                  <Checkbox
                    checked={manualPriceEnabled}
                    onCheckedChange={(checked) => {
                      const enabled = checked === true;
                      setManualPriceEnabled(enabled);
                      setManualUnitPriceInput(
                        enabled && editingOperation
                          ? String(
                              editingOperation.unitPrice ??
                                Number(form.unitPriceEur) * currencyMultiplier,
                            )
                          : '',
                      );
                    }}
                  />
                  <span className="grid gap-1">
                    <span>
                      {t(
                        editingOperation
                          ? 'operation.manualPriceEditToggle'
                          : 'operation.manualPriceToggle',
                      )}
                    </span>
                    <small className="font-normal text-muted-foreground">
                      {t('operation.manualPriceDescription')}
                    </small>
                  </span>
                </label>
              )}
            </div>
            <label className="grid gap-2 text-sm font-medium">
              {t('operation.fee')} ({displayCurrency})
              <input
                className="h-10 rounded-md border border-input bg-background px-3 font-normal"
                type="number"
                min="0"
                step="any"
                value={formatCurrencyInput(feeEurInput)}
                onChange={(event) => setFeeEurInput(currencyInputToEur(event.target.value))}
              />
            </label>
            <label className="grid gap-2 text-sm font-medium sm:col-span-2">
              {t('operation.notes')}
              <textarea
                className="min-h-24 rounded-md border border-input bg-background p-3 font-normal"
                value={form.notes}
                onChange={(event) =>
                  setForm((current) => ({ ...current, notes: event.target.value }))
                }
              />
            </label>
          </CardContent>
        </Card>
        <OperationSummaryCard
          typeName={formOperationTypeName}
          date={form.date}
          symbol={form.symbol}
          assetName={assetName(form.symbol)}
          assetLogo={assetLogo(form.symbol)}
          quantity={form.quantity}
          unitPrice={Number(displayedUnitPrice) || 0}
          fee={Number(feeEurInput) || 0}
          total={formTotal}
          effect={formOperationEffect}
          currentPrice={currentOperationPrice}
          quotePending={currentQuotePending}
          formatCurrency={formatCurrency}
        />
      </div>
      <OperationTypeManagerDialog
        open={manageTypes}
        onOpenChange={(open) => {
          setManageTypes(open);
          if (!open) onCancelEditType();
        }}
        types={availableOperationTypes}
        editingType={editingType}
        typeDraft={typeDraft}
        setTypeDraft={setTypeDraft}
        onSave={onSaveType}
        onEdit={onEditType}
        onCancelEdit={onCancelEditType}
      />
    </form>
  );
}
