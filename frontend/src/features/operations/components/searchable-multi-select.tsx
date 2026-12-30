import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/shared/ui/command';

export function SearchableMultiSelect({
  options,
  selected,
  onChange,
  placeholder,
  searchPlaceholder,
  emptyMessage,
  selectedCountLabel,
}: {
  options: { value: string; label: string }[];
  selected: string[];
  onChange: (selected: string[]) => void;
  placeholder: string;
  searchPlaceholder: string;
  emptyMessage: string;
  selectedCountLabel: string;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    return () => document.removeEventListener('pointerdown', closeOnOutsideClick);
  }, [open]);

  const selectedLabels = options
    .filter(({ value }) => selected.includes(value))
    .map(({ label }) => label);
  const triggerLabel =
    selectedLabels.length === 0
      ? placeholder
      : selectedLabels.length <= 2
        ? selectedLabels.join(', ')
        : `${selectedLabels.length} ${selectedCountLabel}`;

  return (
    <div className="relative" ref={containerRef}>
      <Button
        type="button"
        variant="outline"
        role="combobox"
        aria-expanded={open}
        className="h-9 w-full justify-between px-3 font-normal"
        onClick={() => setOpen((current) => !current)}
      >
        <span className="truncate">{triggerLabel}</span>
        <ChevronDown className="ml-2 size-4 shrink-0 opacity-50" />
      </Button>
      {open && (
        <div
          className="absolute left-0 top-full z-50 mt-1 w-full min-w-[14rem] rounded-md border bg-popover text-popover-foreground shadow-md"
          onKeyDown={(event) => {
            if (event.key === 'Escape') setOpen(false);
          }}
        >
          <Command shouldFilter>
            <CommandInput placeholder={searchPlaceholder} />
            <CommandList>
              <CommandEmpty>{emptyMessage}</CommandEmpty>
              {options.map(({ value, label }) => {
                const isSelected = selected.includes(value);
                return (
                  <CommandItem
                    key={value}
                    value={`${label} ${value}`}
                    onSelect={() =>
                      onChange(
                        isSelected
                          ? selected.filter((item) => item !== value)
                          : [...selected, value],
                      )
                    }
                  >
                    <span className="flex size-4 items-center justify-center rounded-sm border">
                      {isSelected && <Check className="size-3.5" />}
                    </span>
                    <span className="truncate">{label}</span>
                  </CommandItem>
                );
              })}
            </CommandList>
          </Command>
        </div>
      )}
    </div>
  );
}
