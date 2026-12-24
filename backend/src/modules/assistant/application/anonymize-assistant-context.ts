const COMMON_NON_ASSET_TOKENS = new Set([
  'AI',
  'API',
  'UTC',
  'EUR',
  'USD',
  'GBP',
  'JSON',
  'PDF',
  'MCP',
  'LLM',
  'OK',
  'ID',
  'EMAIL',
  'URL',
  'WALLET',
  'PHONE',
]);

const COMMON_ASSET_TICKERS = new Set([
  'BTC',
  'ETH',
  'SOL',
  'ADA',
  'XRP',
  'DOGE',
  'LTC',
  'BNB',
  'USDT',
  'USDC',
  'LINK',
  'DOT',
  'AVAX',
  'XMR',
  'BCH',
  'TRX',
  'TON',
  'SHIB',
  'DAI',
  'PEPE',
  'UNI',
  'ATOM',
  'AAVE',
  'ARB',
  'OP',
  'FIL',
  'ICP',
  'ETC',
  'ALGO',
  'MKR',
  'CRV',
  'INJ',
  'APT',
  'JUP',
  'SUI',
  'NEAR',
  'WIF',
  'RENDER',
  'FET',
  'TAO',
  'KAS',
  'SEI',
  'WLD',
]);

const TOKEN_PATTERN = /\b[A-Za-z][A-Za-z0-9]{1,11}\b/g;
const ALIAS_PATTERN = /\bASSET\d{2,4}\b/gi;

function redactPersonalData(text: string): string {
  const redacted = text
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[EMAIL]')
    .replace(/\b(?:https?:\/\/|www\.)[^\s<>()]+/gi, '[URL]')
    .replace(/\b0x[a-f0-9]{40}\b/gi, '[WALLET]')
    .replace(/\b(?:bc1|[13])[a-z0-9]{25,62}\b/gi, '[WALLET]')
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '[ID]');
  return redacted.replace(/(?<!\w)(?:\+?\d[\d().\s-]{7,}\d)(?!\w)/g, (phone) => {
    const digits = phone.replace(/\D/g, '').length;
    const hasPhoneFormatting = /[+\s()-]/.test(phone);
    if (/\d[.,]\d{2,}$/.test(phone)) return phone;
    return digits >= 9 && (hasPhoneFormatting || digits >= 11) ? '[PHONE]' : phone;
  });
}

export class AssistantPrivacyContext {
  private readonly symbolToAlias = new Map<string, string>();
  private readonly aliasToSymbol = new Map<string, string>();

  constructor(turns: Array<{ content: string }>) {
    for (const turn of turns) {
      const scrubbed = redactPersonalData(turn.content);
      for (const match of scrubbed.matchAll(TOKEN_PATTERN)) {
        const token = match[0];
        const symbol = token.toUpperCase();
        if (
          COMMON_NON_ASSET_TOKENS.has(symbol) ||
          (!COMMON_ASSET_TICKERS.has(symbol) && !/[0-9]/.test(symbol))
        ) {
          continue;
        }
        this.aliasFor(symbol);
      }
    }
  }

  aliasFor(symbol: string): string {
    const normalized = symbol.trim().toUpperCase();
    const existing = this.symbolToAlias.get(normalized);
    if (existing) return existing;

    const alias = `ASSET${String(this.symbolToAlias.size + 1).padStart(2, '0')}`;
    this.symbolToAlias.set(normalized, alias);
    this.aliasToSymbol.set(alias, normalized);
    return alias;
  }

  resolveSymbol(symbol: string): string {
    const normalized = symbol.trim().toUpperCase();
    return this.aliasToSymbol.get(normalized) ?? normalized;
  }

  anonymizeText(text: string): string {
    return redactPersonalData(text).replace(TOKEN_PATTERN, (token) => {
      const alias = this.symbolToAlias.get(token.toUpperCase());
      return alias ?? token;
    });
  }

  restoreAnswer(text: string): string {
    const restored = text.replace(
      ALIAS_PATTERN,
      (alias) => this.aliasToSymbol.get(alias.toUpperCase()) ?? alias,
    );
    return redactPersonalData(restored);
  }

  roundTimestamp(value: string | Date | null): string | null {
    if (value === null) return null;
    const timestamp = new Date(value).getTime();
    if (!Number.isFinite(timestamp)) return null;
    const hour = 60 * 60 * 1000;
    return new Date(Math.floor(timestamp / hour) * hour).toISOString();
  }
}
