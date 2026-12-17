import { useCallback, useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { NavigateFunction } from 'react-router-dom';
import { useI18n } from '@/i18n/context';
import { Currency } from '@/domain/currency';
import type {
  OperationTypeDraft,
  OperationTypeOption,
} from '@/components/operations/operation-type-manager-dialog';
import type {
  OperationEditorForm,
  OperationEditorQuote,
} from '@/pages/operations/OperationEditorPage';
import type { OperationsPageOperation } from '@/pages/operations/types';

type OperationType = OperationTypeOption;

function serializeDraft(
  form: OperationEditorForm,
  feeEurInput: string,
  manualPriceEnabled: boolean,
  manualUnitPriceInput: string,
) {
  return JSON.stringify({
    form,
    feeEurInput,
    manualPriceEnabled,
    manualUnitPriceInput: manualPriceEnabled ? manualUnitPriceInput : '',
  });
}

export function useOperationEditor({
  operationTypes,
  setOperationTypes,
  displayCurrency,
  currencyMultiplier,
  eurUsdRate,
  prices,
  load,
  navigate,
  setError,
}: {
  operationTypes: OperationType[];
  setOperationTypes: (types: OperationType[]) => void;
  displayCurrency: Currency;
  currencyMultiplier: number;
  eurUsdRate: number | null;
  prices: Record<string, number | null>;
  load: (refreshQuotes?: boolean) => Promise<void>;
  navigate: NavigateFunction;
  setError: (message: string) => void;
}) {
  const { t } = useI18n();
  const [todayUtc] = useState(() => new Date().toISOString().slice(0, 10));
  const [editingOperation, setEditingOperation] = useState<OperationsPageOperation | null>(null);
  const [creatingOperation, setCreatingOperation] = useState(false);
  const [manualPriceEnabled, setManualPriceEnabled] = useState(false);
  const [manualUnitPriceInput, setManualUnitPriceInput] = useState('');
  const [manageTypes, setManageTypes] = useState(false);
  const [editingType, setEditingType] = useState<OperationType | null>(null);
  const [typeDraft, setTypeDraft] = useState<OperationTypeDraft>({
    name: '',
    effect: 'BUY',
    color: '#16a34a',
  });
  const [form, setForm] = useState<OperationEditorForm>(() => ({
    type: 'BUY',
    symbol: 'DOGE',
    date: new Date().toISOString().slice(0, 10),
    quantity: '',
    unitPriceEur: '',
    notes: '',
  }));
  const [feeEurInput, setFeeEurInput] = useState('0');
  const [savedDraft, setSavedDraft] = useState(() =>
    serializeDraft(form, feeEurInput, manualPriceEnabled, manualUnitPriceInput),
  );
  const currentDraft = serializeDraft(form, feeEurInput, manualPriceEnabled, manualUnitPriceInput);
  const isDirty = (creatingOperation || editingOperation !== null) && currentDraft !== savedDraft;

  useEffect(() => {
    if (!isDirty) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [isDirty]);

  const operationQuoteQuery = useQuery<OperationEditorQuote>({
    queryKey: ['prices', 'operation-quote', form.symbol, form.date],
    enabled:
      creatingOperation &&
      !editingOperation &&
      !manualPriceEnabled &&
      Boolean(form.symbol && form.date),
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const params = new URLSearchParams({ symbol: form.symbol, date: form.date });
      const response = await fetch(`/api/prices/quote?${params}`);
      if (!response.ok) throw new Error('OPERATION_QUOTE_UNAVAILABLE');
      return (await response.json()) as OperationEditorQuote;
    },
  });
  const currentOperationQuoteQuery = useQuery<{ price: number; priceEur: number }>({
    queryKey: ['prices', 'current-operation-quote', form.symbol, todayUtc],
    enabled: (creatingOperation || Boolean(editingOperation)) && Boolean(form.symbol),
    staleTime: 5 * 60 * 1000,
    queryFn: async () => {
      const params = new URLSearchParams({ symbol: form.symbol, date: todayUtc });
      const response = await fetch(`/api/prices/quote?${params}`);
      if (!response.ok) throw new Error('CURRENT_OPERATION_QUOTE_UNAVAILABLE');
      return (await response.json()) as { price: number; priceEur: number };
    },
  });
  const displayedUnitPrice = manualPriceEnabled
    ? (() => {
        const value = Number(manualUnitPriceInput) / currencyMultiplier;
        return Number.isFinite(value) && value > 0 ? String(Number(value.toFixed(12))) : '';
      })()
    : editingOperation
      ? form.unitPriceEur
      : operationQuoteQuery.data?.priceEur == null
        ? ''
        : String(operationQuoteQuery.data.priceEur);
  const currentOperationPrice =
    currentOperationQuoteQuery.data?.priceEur ?? prices[form.symbol] ?? null;

  const initializeNewOperation = useCallback(() => {
    const nextForm = {
      type: operationTypes.find((type) => type.effect === 'BUY')?.code ?? 'BUY',
      symbol: 'DOGE',
      date: new Date().toISOString().slice(0, 10),
      quantity: '',
      unitPriceEur: '',
      notes: '',
    };
    setSavedDraft(serializeDraft(nextForm, '0', false, ''));
    setEditingOperation(null);
    setCreatingOperation(true);
    setManualPriceEnabled(false);
    setManualUnitPriceInput('');
    setForm(nextForm);
    setFeeEurInput('0');
    setManageTypes(false);
    setEditingType(null);
    setError('');
  }, [operationTypes, setError]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (displayCurrency === Currency.USD && !Number.isFinite(eurUsdRate)) {
      setError(t('settings.currencyRateUnavailable'));
      return;
    }
    if (manualPriceEnabled && (!displayedUnitPrice || Number(displayedUnitPrice) <= 0)) {
      setError(t('operation.manualPriceInvalid'));
      return;
    }
    if (creatingOperation && !manualPriceEnabled && !operationQuoteQuery.data) {
      setError(t('operation.quoteUnavailable'));
      return;
    }
    const feeEur = feeEurInput.trim() ? feeEurInput : '0';
    if (!Number.isFinite(Number(feeEur)) || Number(feeEur) < 0) {
      setError(t('operation.saveError'));
      return;
    }
    const response = await fetch(
      editingOperation ? `/api/operations/${editingOperation.id}` : '/api/operations',
      {
        method: editingOperation ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          editingOperation
            ? {
                type: form.type,
                date: form.date,
                quantity: form.quantity,
                ...(manualPriceEnabled
                  ? { manualPrice: true, unitPriceEur: displayedUnitPrice }
                  : {}),
                feeEur,
                notes: form.notes,
              }
            : {
                type: form.type,
                symbol: form.symbol,
                date: form.date,
                quantity: form.quantity,
                ...(manualPriceEnabled
                  ? { manualPrice: true, unitPriceEur: displayedUnitPrice }
                  : {}),
                feeEur,
                notes: form.notes,
              },
        ),
      },
    );
    if (!response.ok) {
      setError(t('operation.saveError'));
      return;
    }
    setSavedDraft(serializeDraft(form, feeEur, manualPriceEnabled, manualUnitPriceInput));
    setCreatingOperation(false);
    setEditingOperation(null);
    navigate('/operations');
    setForm((current) => ({ ...current, quantity: '', unitPriceEur: '', notes: '' }));
    setFeeEurInput('0');
    await load();
  }

  function editOperation(operation: OperationsPageOperation) {
    const nextForm = {
      type: operation.type,
      symbol: operation.symbol,
      date: operation.date,
      quantity: operation.quantity,
      unitPriceEur: operation.unitPriceEur,
      notes: operation.notes,
    };
    setSavedDraft(serializeDraft(nextForm, operation.feeEur, false, ''));
    setCreatingOperation(false);
    setManageTypes(false);
    setEditingOperation(operation);
    setManualPriceEnabled(false);
    setManualUnitPriceInput('');
    navigate(`/operations/${encodeURIComponent(operation.id)}/edit`);
    setForm(nextForm);
    setFeeEurInput(operation.feeEur);
  }

  function createOperation() {
    initializeNewOperation();
    navigate('/operations/new');
  }

  async function saveOperationType() {
    const response = await fetch(
      editingType ? `/api/operations/types/${editingType.code}` : '/api/operations/types',
      {
        method: editingType ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(typeDraft),
      },
    );
    if (!response.ok) {
      setError(t('operation.typeSaveError'));
      return;
    }
    const types = (await fetch('/api/operations/types').then((result) =>
      result.json(),
    )) as OperationType[];
    setOperationTypes(types);
    const saved =
      types.find((type) => type.code === editingType?.code) ??
      types.find((type) => type.name === typeDraft.name.trim());
    if (saved && !editingType) setForm((current) => ({ ...current, type: saved.code }));
    setEditingType(null);
    setTypeDraft({ name: '', effect: 'BUY', color: '#16a34a' });
    setError('');
  }

  function startEditType(type: OperationType) {
    setEditingType(type);
    setTypeDraft({
      name: type.name,
      effect: type.effect,
      color: type.color ?? (type.effect === 'BUY' ? '#16a34a' : '#dc2626'),
    });
  }

  function closeOperationEditor() {
    navigate('/operations');
  }

  const resetEditingOperation = useCallback((operation: OperationsPageOperation) => {
    const nextForm = {
      type: operation.type,
      symbol: operation.symbol,
      date: operation.date,
      quantity: operation.quantity,
      unitPriceEur: operation.unitPriceEur,
      notes: operation.notes,
    };
    setSavedDraft(serializeDraft(nextForm, operation.feeEur, false, ''));
    setCreatingOperation(false);
    setEditingOperation(operation);
    setManualPriceEnabled(false);
    setManualUnitPriceInput('');
    setForm(nextForm);
    setFeeEurInput(operation.feeEur);
  }, []);

  return {
    editingOperation,
    setEditingOperation,
    creatingOperation,
    setCreatingOperation,
    manualPriceEnabled,
    setManualPriceEnabled,
    manualUnitPriceInput,
    setManualUnitPriceInput,
    manageTypes,
    setManageTypes,
    editingType,
    setEditingType,
    typeDraft,
    setTypeDraft,
    form,
    setForm,
    feeEurInput,
    setFeeEurInput,
    operationQuoteQuery,
    currentOperationQuoteQuery,
    displayedUnitPrice,
    currentOperationPrice,
    isDirty,
    initializeNewOperation,
    save,
    editOperation,
    createOperation,
    saveOperationType,
    startEditType,
    closeOperationEditor,
    resetEditingOperation,
  };
}
