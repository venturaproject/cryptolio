import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowRight,
  Coins,
  LayoutDashboard,
  Moon,
  ReceiptText,
  Settings,
  Sun,
  Users,
  Monitor,
} from 'lucide-react';
import { useI18n } from '../../i18n/context';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '../ui/command';
import { DialogDescription, DialogTitle } from '../ui/dialog';

type Operation = {
  id: string;
  type: string;
  symbol: string;
  date: string;
  quantity: string;
  unitPriceEur: string;
  notes: string;
};

export function GlobalCommandMenu({
  open,
  onOpenChange,
  operations,
  isAdmin,
  onNavigate,
  onThemeChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  operations: Operation[];
  isAdmin: boolean;
  onNavigate: (id: string, setting?: 'profile' | 'account') => void;
  onThemeChange: (theme: 'light' | 'dark' | 'system') => void;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const matches = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return normalized
      ? operations
          .filter((operation) =>
            `${operation.symbol} ${operation.type} ${operation.date} ${operation.notes}`
              .toLowerCase()
              .includes(normalized),
          )
          .slice(0, 8)
      : [];
  }, [operations, query]);
  const pages = [
    { key: 'overview', label: t('nav.summary'), icon: LayoutDashboard },
    { key: 'operations', label: t('nav.operations'), icon: ReceiptText },
    { key: 'assets', label: t('nav.assets'), icon: Coins },
    ...(isAdmin ? [{ key: 'users', label: t('nav.users'), icon: Users }] : []),
    { key: 'settings', label: t('nav.settings'), icon: Settings },
  ];

  function run(action: () => void) {
    action();
    setQuery('');
    onOpenChange(false);
  }

  return (
    <CommandDialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setQuery('');
      }}
    >
      <DialogTitle className="sr-only">{t('command.title')}</DialogTitle>
      <DialogDescription className="sr-only">{t('command.description')}</DialogDescription>
      <CommandInput placeholder={t('header.search')} value={query} onValueChange={setQuery} />
      <CommandList className="h-80 max-h-[min(70vh,420px)]">
        <CommandEmpty>{t('command.noResults')}</CommandEmpty>
        {query.trim() && (
          <CommandGroup heading={t('command.operations')}>
            {matches.map((operation) => (
              <CommandItem
                key={operation.id}
                value={`operation ${operation.symbol} ${operation.type} ${operation.date} ${operation.notes}`}
                onSelect={() =>
                  run(() => {
                    onNavigate('operations');
                    window.dispatchEvent(
                      new CustomEvent('crypto-operation-search', { detail: query }),
                    );
                  })
                }
              >
                {operation.type === 'BUY' ? <ArrowDownLeft /> : <ArrowRight />}
                <span className="flex-1 truncate">
                  {operation.symbol} ·{' '}
                  {operation.type === 'BUY' ? t('dashboard.buy') : t('dashboard.sell')}
                </span>
                <span className="text-xs text-muted-foreground">
                  {new Date(`${operation.date}T12:00:00`).toLocaleDateString()}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        <CommandGroup heading={t('command.pages')}>
          {pages.map(({ key, label, icon: Icon }) => (
            <CommandItem
              key={key}
              value={`${label} ${key}`}
              onSelect={() => run(() => onNavigate(key))}
            >
              <Icon />
              {label}
            </CommandItem>
          ))}
        </CommandGroup>
        {!query.trim() && (
          <>
            <CommandSeparator />
            <CommandGroup heading={t('command.theme')}>
              <CommandItem value="theme light" onSelect={() => run(() => onThemeChange('light'))}>
                <Sun />
                {t('settings.themeLight')}
              </CommandItem>
              <CommandItem value="theme dark" onSelect={() => run(() => onThemeChange('dark'))}>
                <Moon />
                {t('settings.themeDark')}
              </CommandItem>
              <CommandItem value="theme system" onSelect={() => run(() => onThemeChange('system'))}>
                <Monitor />
                {t('settings.themeSystem')}
              </CommandItem>
            </CommandGroup>
          </>
        )}
        {query.trim() && matches.length === 0 && (
          <p className="px-4 pb-3 text-xs text-muted-foreground">{t('command.noOperations')}</p>
        )}
      </CommandList>
    </CommandDialog>
  );
}
