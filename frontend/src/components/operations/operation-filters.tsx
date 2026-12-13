import { useMemo, useState } from 'react';
import { ListFilter, X } from 'lucide-react';
import { format } from 'date-fns';
import { enUS, es } from 'date-fns/locale';
import type { DateRange } from 'react-day-picker';
import { Button } from '../ui/button';
import { Calendar } from '../ui/calendar';
import { useI18n } from '../../i18n/context';
import { SearchableMultiSelect } from './searchable-multi-select';

export type OperationFilterValues = {
  types: string[];
  symbols: string[];
  dateFrom: string;
  dateTo: string;
};

const asInputDate = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export function OperationFilters({
  values,
  types,
  symbols,
  onChange,
  onClear,
}: {
  values: OperationFilterValues;
  types: { code: string; name: string; effect: string }[];
  symbols: string[];
  onChange: (values: OperationFilterValues) => void;
  onClear: () => void;
}) {
  const { t, language } = useI18n();
  const activeCount =
    Number(values.types.length > 0) +
    Number(values.symbols.length > 0) +
    Number(Boolean(values.dateFrom)) +
    Number(Boolean(values.dateTo));
  const locale = language === 'en' ? enUS : es;
  const dateRange: DateRange | undefined =
    values.dateFrom || values.dateTo
      ? {
          from: values.dateFrom ? new Date(`${values.dateFrom}T12:00:00`) : undefined,
          to: values.dateTo ? new Date(`${values.dateTo}T12:00:00`) : undefined,
        }
      : undefined;
  const updateDateRange = (range: DateRange | undefined) =>
    onChange({
      ...values,
      dateFrom: range?.from ? asInputDate(range.from) : '',
      dateTo: range?.to ? asInputDate(range.to) : '',
    });
  const [today] = useState(() => new Date());
  const presets = useMemo(
    () => [
      {
        label: t('operationsFilter.last7Days'),
        from: new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6),
        to: today,
      },
      {
        label: t('operationsFilter.last30Days'),
        from: new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29),
        to: today,
      },
      {
        label: t('operationsFilter.thisMonth'),
        from: new Date(today.getFullYear(), today.getMonth(), 1),
        to: today,
      },
    ],
    [t, today],
  );

  return (
    <details className="relative shrink-0">
      <summary className="list-none">
        <Button type="button" variant="outline" className="h-9 gap-2" asChild>
          <span>
            <ListFilter className="size-4" />
            {t('operationsFilter.button')}
            {activeCount > 0 && (
              <span className="grid size-5 place-items-center rounded-full bg-primary text-xs text-primary-foreground">
                {activeCount}
              </span>
            )}
          </span>
        </Button>
      </summary>
      <div className="absolute right-0 z-30 mt-2 w-[min(44rem,calc(100vw-2rem))] rounded-lg border bg-popover p-4 text-popover-foreground shadow-lg">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold">{t('operationsFilter.title')}</h3>
          {activeCount > 0 && (
            <Button type="button" variant="ghost" size="sm" className="h-7" onClick={onClear}>
              <X className="mr-1 size-3.5" />
              {t('operationsFilter.clear')}
            </Button>
          )}
        </div>
        <div className="space-y-4">
          <div className="block space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              {t('operationsFilter.type')}
            </span>
            <SearchableMultiSelect
              options={[
                ...new Map(
                  types.map(({ name, effect }) => [effect, { value: effect, label: name }]),
                ).values(),
              ]}
              selected={values.types}
              onChange={(selected) => onChange({ ...values, types: selected })}
              placeholder={t('operationsFilter.allTypes')}
              searchPlaceholder={t('operationsFilter.searchTypes')}
              emptyMessage={t('operationsFilter.noResults')}
              selectedCountLabel={t('operationsFilter.selected')}
            />
          </div>
          <div className="block space-y-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              {t('operationsFilter.asset')}
            </span>
            <SearchableMultiSelect
              options={symbols.map((symbol) => ({ value: symbol, label: symbol }))}
              selected={values.symbols}
              onChange={(selected) => onChange({ ...values, symbols: selected })}
              placeholder={t('operationsFilter.allAssets')}
              searchPlaceholder={t('operationsFilter.searchAssets')}
              emptyMessage={t('operationsFilter.noResults')}
              selectedCountLabel={t('operationsFilter.selected')}
            />
          </div>
          <div className="space-y-2">
            <span className="block text-xs font-medium text-muted-foreground">
              {t('operationsFilter.date')}
            </span>
            <div className="flex flex-wrap gap-1.5">
              {presets.map(({ label, from, to }) => (
                <Button
                  key={label}
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() =>
                    onChange({ ...values, dateFrom: asInputDate(from), dateTo: asInputDate(to) })
                  }
                >
                  {label}
                </Button>
              ))}
            </div>
            <Calendar
              mode="range"
              selected={dateRange}
              onSelect={updateDateRange}
              locale={locale}
              numberOfMonths={2}
              className="mx-auto rounded-md border"
            />
            {(dateRange?.from || dateRange?.to) && (
              <div className="mt-2 flex items-center justify-between border-t pt-2">
                <span className="text-xs text-muted-foreground">
                  {dateRange.from ? format(dateRange.from, 'dd/MM/yy', { locale }) : '…'}
                  {' – '}
                  {dateRange.to ? format(dateRange.to, 'dd/MM/yy', { locale }) : '…'}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-7 px-2 text-xs"
                  onClick={() => updateDateRange(undefined)}
                >
                  <X className="mr-1 size-3.5" />
                  {t('operationsFilter.clear')}
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>
    </details>
  );
}
