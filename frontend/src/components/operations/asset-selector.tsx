import { useMemo, useState } from 'react';
import { Check, ChevronDown, Coins, Search } from 'lucide-react';
import { Button } from '../ui/button';
import { useI18n } from '../../i18n/context';

export type CryptoAssetOption = { symbol: string; name: string; imageUrl: string | null };

export function AssetSelector({
  value,
  coins,
  personalSymbols,
  onChange,
  disabled = false,
}: {
  value: string;
  coins: CryptoAssetOption[];
  personalSymbols: string[];
  onChange: (symbol: string) => void;
  disabled?: boolean;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const normalized = search.trim().toLowerCase();
  const symbols = useMemo(() => new Map(coins.map((coin) => [coin.symbol, coin])), [coins]);
  const results = useMemo(() => {
    if (normalized) {
      return coins
        .filter((coin) => `${coin.name} ${coin.symbol}`.toLowerCase().includes(normalized))
        .slice(0, 80);
    }
    const pinned = personalSymbols.map(
      (symbol) => symbols.get(symbol) ?? { symbol, name: symbol, imageUrl: null },
    );
    const popular = ['BTC', 'ETH', 'DOGE', 'SOL', 'ADA', 'XRP', 'USDT', 'USDC']
      .map((symbol) => symbols.get(symbol))
      .filter((coin): coin is CryptoAssetOption => !!coin);
    const unique = new Map([...pinned, ...popular].map((coin) => [coin.symbol, coin]));
    return [...unique.values()];
  }, [coins, normalized, personalSymbols, symbols]);
  const current = symbols.get(value);
  const customSymbol = search.trim().toUpperCase();
  const customMatches = /^[A-Z0-9]{2,12}$/.test(customSymbol) && !symbols.has(customSymbol);

  function choose(symbol: string) {
    onChange(symbol);
    setOpen(false);
    setSearch('');
  }

  return (
    <div className="relative">
      <Button
        type="button"
        variant="outline"
        role="combobox"
        aria-expanded={open}
        disabled={disabled}
        className="w-full justify-between font-normal"
        onClick={() => {
          setOpen((state) => !state);
          setSearch('');
        }}
      >
        <span className="flex min-w-0 items-center gap-2">
          {current?.imageUrl ? (
            <img
              src={current.imageUrl}
              alt=""
              className="size-5 rounded-full object-contain"
              loading="lazy"
            />
          ) : (
            <span className="grid size-5 place-items-center rounded-full bg-muted">
              <Coins className="size-3.5 text-muted-foreground" />
            </span>
          )}
          <span className="truncate">
            {current ? `${current.name} (${current.symbol})` : value || t('operation.selectAsset')}
          </span>
        </span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
      </Button>
      {open && (
        <div
          role="listbox"
          aria-label={t('operation.selectAsset')}
          className="absolute left-0 top-full z-50 mt-2 w-full min-w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-md"
        >
          <div className="flex items-center gap-2 border-b px-3">
            <Search className="size-4 shrink-0 text-muted-foreground" />
            <input
              autoFocus
              className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              aria-label={t('operation.searchAssets')}
              placeholder={t('operation.searchAssets')}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
          <div className="max-h-64 overflow-y-auto p-1">
            {results.map((coin) => (
              <button
                key={coin.symbol}
                type="button"
                role="option"
                aria-selected={value === coin.symbol}
                className="flex w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-2 text-left text-sm hover:bg-accent focus:bg-accent focus:outline-none"
                onClick={() => choose(coin.symbol)}
              >
                {coin.imageUrl ? (
                  <img
                    src={coin.imageUrl}
                    alt=""
                    className="size-5 rounded-full object-contain"
                    loading="lazy"
                  />
                ) : (
                  <span className="grid size-5 place-items-center rounded-full bg-muted">
                    <Coins className="size-3.5 text-muted-foreground" />
                  </span>
                )}
                <span className="min-w-0 flex-1 truncate">{coin.name}</span>
                <span className="font-mono text-xs text-muted-foreground">{coin.symbol}</span>
                {value === coin.symbol && <Check className="size-4 text-primary" />}
              </button>
            ))}
            {customMatches && (
              <button
                type="button"
                role="option"
                className="flex w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-2 text-left text-sm font-medium text-primary hover:bg-accent"
                onClick={() => choose(customSymbol)}
              >
                <span className="grid size-5 place-items-center rounded-full bg-muted">
                  <Coins className="size-3.5" />
                </span>
                {t('operation.useCustomAsset', { symbol: customSymbol })}
              </button>
            )}
            {!results.length && !customMatches && (
              <p className="px-3 py-6 text-center text-sm text-muted-foreground">
                {t('operation.noAssetsFound')}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
