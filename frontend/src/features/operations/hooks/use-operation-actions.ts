import { useState } from 'react';
import { toast } from 'sonner';
import { useI18n } from '@/i18n/context';
import { downloadOperationsExcel } from '@/lib/export-operations';
import type { OperationTypeRecord, OperationRecord } from '../model/types';
import { Currency } from '@/domain/currency';
import type { RowSelectionState } from '@tanstack/react-table';

export function useOperationActions({
  operations,
  operationTypes,
  load,
  displayCurrency,
  currencyMultiplier,
}: {
  operations: OperationRecord[];
  operationTypes: OperationTypeRecord[];
  load: (refreshQuotes?: boolean) => Promise<void>;
  displayCurrency: Currency;
  currencyMultiplier: number;
}) {
  const { t, language } = useI18n();
  const [deleteOperationTarget, setDeleteOperationTarget] = useState<string | null>(null);
  const [deleteSelectedOpen, setDeleteSelectedOpen] = useState(false);
  const [deletePending, setDeletePending] = useState(false);
  const [operationRowSelection, setOperationRowSelection] = useState<RowSelectionState>({});

  async function remove(id: string) {
    setDeletePending(true);
    try {
      const response = await fetch(`/api/operations/${id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error(t('dashboard.deleteOperationError'));
      await load();
      toast.success(t('dashboard.operationDeleted'));
      setDeleteOperationTarget(null);
    } catch {
      toast.error(t('dashboard.deleteOperationError'));
    } finally {
      setDeletePending(false);
    }
  }

  async function removeSelected() {
    const selected = operations.filter((operation) => operationRowSelection[operation.id]);
    if (!selected.length) return;
    setDeletePending(true);
    try {
      const responses = await Promise.all(
        selected.map((operation) => fetch(`/api/operations/${operation.id}`, { method: 'DELETE' })),
      );
      if (responses.some((response) => !response.ok))
        throw new Error(t('dashboard.deleteSelectedError'));
      toast.success(t('dashboard.operationsDeleted', { count: selected.length }));
      setDeleteSelectedOpen(false);
      setOperationRowSelection({});
      await load();
    } catch {
      toast.error(t('dashboard.deleteSelectedError'));
    } finally {
      setDeletePending(false);
    }
  }

  function exportSelected() {
    const selected = operations.filter((operation) => operationRowSelection[operation.id]);
    if (!selected.length) return;
    downloadOperationsExcel(
      selected.map((operation) => ({
        ...operation,
        typeName: operationTypes.find((type) => type.code === operation.type)?.name,
      })),
      language,
      {
        asset: t('dashboard.operationAsset'),
        type: t('dashboard.type'),
        date: t('dashboard.date'),
        quantity: t('dashboard.quantity'),
        unitPrice: `${t('dashboard.unitPrice')} (${displayCurrency})`,
        fee: `${t('operation.fee')} (${displayCurrency})`,
        total: `${t('dashboard.total')} (${displayCurrency})`,
        notes: t('operation.notes'),
        buy: t('dashboard.buy'),
        sell: t('dashboard.sell'),
      },
      currencyMultiplier,
    );
  }

  return {
    deleteOperationTarget,
    setDeleteOperationTarget,
    deleteSelectedOpen,
    setDeleteSelectedOpen,
    deletePending,
    operationRowSelection,
    setOperationRowSelection,
    remove,
    removeSelected,
    exportSelected,
  };
}
