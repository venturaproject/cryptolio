import type { ComponentProps } from 'react';
import type { Currency } from '@/domain/currency';
import { getOperationQuantityPrecision } from '@/domain/operation';
import type { AssetCatalogItem } from '@/shared/assets/catalog-types';
import type { useOperationEditor } from './use-operation-editor';
import type { OperationRecord, OperationFilterValues, OperationTypeRecord } from '../model/types';
import type { OperationEditor } from '../pages/OperationEditorPage';
import type { OperationsPage } from '../pages/OperationsPage';
import type { useOperationsTable } from './use-operations-table';

type EditorPageProps = ComponentProps<typeof OperationEditor>;
type OperationsPageProps = ComponentProps<typeof OperationsPage>;

export function useOperationEditorPageModel({
  editor,
  operationTypes,
  userId,
  coinCatalog,
  operations,
  displayCurrency,
  currencyMultiplier,
  formatCurrencyInput,
  currencyInputToEur,
  formatCurrency,
  assetName,
  assetLogo,
  assetPrecision,
  error,
  userEmail,
}: {
  editor: ReturnType<typeof useOperationEditor>;
  operationTypes: OperationTypeRecord[];
  userId: string | undefined;
  coinCatalog: AssetCatalogItem[];
  operations: OperationRecord[];
  displayCurrency: Currency;
  currencyMultiplier: number;
  formatCurrencyInput: (amount: string, maximumFractionDigits?: number) => string;
  currencyInputToEur: (amount: string) => string;
  formatCurrency: (amount: number) => string;
  assetName: (symbol: string) => string;
  assetLogo: (symbol: string) => string | null | undefined;
  assetPrecision: Record<string, number>;
  error: string;
  userEmail: string;
}): EditorPageProps {
  const availableOperationTypes = editor.editingOperation
    ? operationTypes.filter((type) => {
        const isCurrentType = type.code === editor.editingOperation?.type;
        const belongsToOperationOwner = type.ownerId === (editor.editingOperation?.ownerId ?? null);
        const duplicatesCurrentDefault =
          !isCurrentType &&
          type.isDefault &&
          operationTypes.some(
            (candidate) =>
              candidate.code === editor.editingOperation?.type &&
              candidate.isDefault &&
              candidate.effect === type.effect,
          );
        return (belongsToOperationOwner || isCurrentType) && !duplicatesCurrentDefault;
      })
    : operationTypes.filter((type) => type.ownerId === userId);

  return {
    editingOperation: editor.editingOperation,
    creatingOperation: editor.creatingOperation,
    form: editor.form,
    setForm: editor.setForm,
    error,
    onSubmit: editor.save,
    onClose: editor.closeOperationEditor,
    availableOperationTypes,
    coinCatalog,
    personalSymbols: [...new Set(operations.map((operation) => operation.symbol))],
    displayCurrency,
    manualPriceEnabled: editor.manualPriceEnabled,
    setManualPriceEnabled: editor.setManualPriceEnabled,
    manualUnitPriceInput: editor.manualUnitPriceInput,
    setManualUnitPriceInput: editor.setManualUnitPriceInput,
    currencyMultiplier,
    formatCurrencyInput,
    displayedUnitPrice: editor.displayedUnitPrice,
    quote: editor.operationQuoteQuery.data,
    quotePending: editor.operationQuoteQuery.isPending,
    feeEurInput: editor.feeEurInput,
    setFeeEurInput: editor.setFeeEurInput,
    currencyInputToEur,
    formatCurrency,
    assetName,
    assetLogo,
    currentOperationPrice: editor.currentOperationPrice,
    currentQuotePending: editor.currentOperationQuoteQuery.isPending,
    manageTypes: editor.manageTypes,
    setManageTypes: editor.setManageTypes,
    editingType: editor.editingType,
    typeDraft: editor.typeDraft,
    setTypeDraft: editor.setTypeDraft,
    onSaveType: () => void editor.saveOperationType(),
    onEditType: editor.startEditType,
    onCancelEditType: () => {
      editor.setEditingType(null);
      editor.setTypeDraft({ name: '', effect: 'BUY', color: '#16a34a' });
    },
    userEmail,
    hasUnsavedChanges: editor.isDirty,
    quantityDecimals: getOperationQuantityPrecision(assetPrecision, editor.form.symbol),
  };
}

export function useOperationsPageModel({
  operations,
  operationTypes,
  portfolioChanges,
  operationTotals,
  table,
  search,
  setSearch,
  filters,
  setFilters,
  rowSelection,
  setRowSelection,
  setDeleteSelectedOpen,
  exportSelected,
  createOperation,
  editOperation,
  setDeleteOperationTarget,
  importOpen,
  setImportOpen,
  load,
  assetLogo,
  formatCurrency,
  formatPortfolioCurrency,
  userEmail,
  assetPrecision,
}: {
  operations: OperationRecord[];
  operationTypes: OperationTypeRecord[];
  portfolioChanges: OperationsPageProps['operationPriceChanges'];
  operationTotals: Record<string, number>;
  table: ReturnType<typeof useOperationsTable>['table'];
  search: string;
  setSearch: (value: string) => void;
  filters: OperationFilterValues;
  setFilters: (value: OperationFilterValues) => void;
  rowSelection: Record<string, boolean>;
  setRowSelection: (value: Record<string, boolean>) => void;
  setDeleteSelectedOpen: (open: boolean) => void;
  exportSelected: () => void;
  createOperation: () => void;
  editOperation: (operation: OperationRecord) => void;
  setDeleteOperationTarget: (id: string) => void;
  importOpen: boolean;
  setImportOpen: (open: boolean) => void;
  load: () => Promise<void>;
  assetLogo: (symbol: string) => string | null | undefined;
  formatCurrency: (amount: number) => string;
  formatPortfolioCurrency: (amount: number) => string;
  userEmail: string;
  assetPrecision: Record<string, number>;
}): OperationsPageProps {
  return {
    operations,
    operationTypes,
    operationPriceChanges: portfolioChanges,
    operationTotals,
    table,
    search,
    onSearchChange: setSearch,
    filters,
    onFiltersChange: setFilters,
    onClearFilters: () => {
      setFilters({ types: [], symbols: [], dateFrom: '', dateTo: '' });
      table.setPageIndex(0);
    },
    selectedCount: Object.values(rowSelection).filter(Boolean).length,
    onClearSelection: () => setRowSelection({}),
    onDeleteSelected: () => setDeleteSelectedOpen(true),
    onExportSelected: exportSelected,
    onCreate: createOperation,
    onEdit: editOperation,
    onDelete: setDeleteOperationTarget,
    importOpen,
    onImportOpenChange: setImportOpen,
    onImported: () => void load(),
    assetLogo,
    formatCurrency,
    formatPortfolioCurrency,
    userEmail,
    assetPrecision,
  };
}
