import { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from './button';
import { useI18n } from '../../i18n/context';

const iso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export function DatePicker({
  value: selectedDate,
  onChange,
  disabled = false,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const { language, t } = useI18n();
  const [today] = useState(() => new Date());
  const selected = selectedDate ? new Date(`${selectedDate}T12:00:00`) : today;
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(
    () => new Date(selected.getFullYear(), selected.getMonth(), 1),
  );
  const days = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const mondayOffset = (first.getDay() + 6) % 7;
    const start = new Date(first);
    start.setDate(first.getDate() - mondayOffset);
    return Array.from({ length: 42 }, (_, index) => {
      const day = new Date(start);
      day.setDate(start.getDate() + index);
      return day;
    });
  }, [month]);
  const locale = language === 'es' ? 'es-ES' : 'en-US';
  const weekdays = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(2024, 0, 1 + index);
    return new Intl.DateTimeFormat(locale, { weekday: 'short' }).format(day).slice(0, 2);
  });

  return (
    <div className="relative">
      <Button
        type="button"
        variant="outline"
        className="w-full justify-start text-left font-normal"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((isOpen) => !isOpen)}
      >
        <CalendarDays className="size-4 text-muted-foreground" />
        {selectedDate
          ? selected.toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' })
          : t('operation.pickDate')}
      </Button>
      {open && (
        <div
          role="dialog"
          aria-label={t('operation.pickDate')}
          className="absolute left-0 top-full z-50 mt-2 w-[min(20rem,calc(100vw-2rem))] rounded-md border bg-popover p-3 text-popover-foreground shadow-md"
        >
          <div className="mb-2 flex items-center justify-between">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label={t('operation.previousMonth')}
              onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
            >
              <ChevronLeft />
            </Button>
            <span className="text-sm font-medium">
              {month.toLocaleDateString(locale, { month: 'long', year: 'numeric' })}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-8"
              aria-label={t('operation.nextMonth')}
              onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
            >
              <ChevronRight />
            </Button>
          </div>
          <div className="grid grid-cols-7 text-center">
            {weekdays.map((day) => (
              <span key={day} className="py-1 text-xs font-medium text-muted-foreground">
                {day}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {days.map((day) => {
              const selectedDay = iso(day) === selectedDate;
              const inMonth = day.getMonth() === month.getMonth();
              return (
                <Button
                  key={iso(day)}
                  type="button"
                  variant={selectedDay ? 'default' : 'ghost'}
                  size="icon"
                  className={`size-9 p-0 text-sm ${!inMonth ? 'text-muted-foreground opacity-50' : ''}`}
                  aria-pressed={selectedDay}
                  onClick={() => {
                    onChange(iso(day));
                    setOpen(false);
                  }}
                >
                  {day.getDate()}
                </Button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
