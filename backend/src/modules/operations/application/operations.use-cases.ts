import type { HistoricalMarketDataProvider } from '../../prices/application/ports/historical-market-data.provider';
import type { OperationsRepository } from './ports/operations.repository';
import { OperationsError } from './operations.error';

export type OperationsActor = { id: string; isAdmin: boolean };

export class OperationsUseCases {
  constructor(
    private readonly repository: OperationsRepository,
    private readonly historicalQuotes: HistoricalMarketDataProvider,
  ) {}

  list(actor: OperationsActor) {
    return this.repository.findOperations(actor.id, actor.isAdmin);
  }

  listTypes(actor: OperationsActor) {
    return this.repository.findTypes(actor.id, actor.isAdmin);
  }

  async getAssetPreferences(actor: OperationsActor) {
    const preferences = await this.repository.findPreferences(actor.id);
    return {
      settings: Object.fromEntries(preferences.map(({ symbol, decimals }) => [symbol, decimals])),
    };
  }

  async saveAssetPreferences(actor: OperationsActor, input: Record<string, unknown>) {
    const settings = { ...input };
    if (!Object.prototype.hasOwnProperty.call(settings, '*')) settings['*'] = 0;
    const entries = Object.entries(settings);
    if (
      entries.length > 500 ||
      entries.some(
        ([symbol, decimals]) =>
          (symbol !== '*' && !/^[A-Z0-9]{2,12}$/.test(symbol)) ||
          typeof decimals !== 'number' ||
          !Number.isInteger(decimals) ||
          decimals < 0 ||
          decimals > 10,
      )
    ) {
      throw new OperationsError('ASSET_PRECISION_INVALID', 400);
    }
    const saved = await this.repository.replacePreferences(
      actor.id,
      entries as Array<[string, number]>,
    );
    return {
      settings: Object.fromEntries(saved.map(({ symbol, decimals }) => [symbol, decimals])),
    };
  }

  async createType(
    actor: OperationsActor,
    input: { name: string; effect: 'BUY' | 'SELL'; color?: string | null },
  ) {
    const name = input.name?.trim();
    if (!name || name.length > 80) throw new OperationsError('OPERATION_TYPE_INVALID', 400);
    return this.repository.saveType({
      ownerId: actor.id,
      name,
      effect: input.effect,
      color: input.color ?? null,
      isDefault: false,
    });
  }

  async updateType(
    actor: OperationsActor,
    code: string,
    input: { name: string; effect: 'BUY' | 'SELL'; color?: string | null },
  ) {
    const type = await this.repository.findType(code);
    if (!type || (type.ownerId !== actor.id && !actor.isAdmin))
      throw new OperationsError('OPERATION_TYPE_NOT_FOUND', 404);
    const name = input.name?.trim();
    if (!name || name.length > 80) throw new OperationsError('OPERATION_TYPE_INVALID', 400);
    type.name = name;
    type.effect = input.effect;
    type.color = input.color ?? null;
    return this.repository.saveType(type);
  }

  async create(
    actor: OperationsActor,
    input: {
      type: string;
      symbol: string;
      date: string;
      quantity: string;
      manualPrice?: boolean;
      unitPriceEur?: string;
      feeEur?: string;
      notes?: string;
    },
  ) {
    const symbol = input.symbol.trim().toUpperCase();
    const type = await this.repository.findType(input.type);
    const decimals = await this.repository.allowedDecimals(actor.id, symbol);
    const fee = input.feeEur ?? '0';
    if (
      !type ||
      (type.ownerId !== actor.id && !actor.isAdmin) ||
      !this.validSymbol(symbol) ||
      !this.validDate(input.date) ||
      !this.validQuantity(input.quantity, decimals) ||
      !this.validFee(fee) ||
      (input.notes !== undefined && input.notes.length > 2000)
    ) {
      throw new OperationsError('OPERATION_INPUT_INVALID', 400);
    }
    let price: number;
    let quotedAt: Date | null;
    let quoteSource: string;
    if (input.manualPrice) {
      price = Number(input.unitPriceEur);
      quotedAt = null;
      quoteSource = 'manual';
    } else {
      let quote: Awaited<ReturnType<HistoricalMarketDataProvider['getEurQuoteAt']>>;
      try {
        quote = await this.historicalQuotes.getEurQuoteAt(symbol, input.date);
      } catch {
        throw new OperationsError('OPERATION_QUOTE_UNAVAILABLE', 503);
      }
      price = Number(quote.price.toFixed(12));
      quotedAt = new Date(quote.quotedAt);
      quoteSource = quote.source;
    }
    if (!this.validUnitPrice(price))
      throw new OperationsError('OPERATION_QUOTE_PRECISION_UNSUPPORTED', 503);
    return this.repository.saveOperation({
      type: type.code,
      ownerId: actor.id,
      symbol,
      date: input.date,
      quantity: input.quantity,
      unitPriceEur: String(price),
      priceQuotedAt: quotedAt,
      priceQuoteSource: quoteSource,
      feeEur: String(Number(fee)),
      notes: input.notes ?? '',
    });
  }

  async update(
    actor: OperationsActor,
    id: string,
    input: {
      type?: string;
      quantity?: string;
      manualPrice?: boolean;
      unitPriceEur?: string;
      feeEur?: string;
      notes?: string;
    },
  ) {
    const operation = await this.repository.findOperation(id);
    if (!operation || (operation.ownerId !== actor.id && !actor.isAdmin))
      throw new OperationsError('OPERATION_NOT_FOUND', 404);
    const updatedType = input.type ?? operation.type;
    const quantity = input.quantity ?? operation.quantity;
    const fee = input.feeEur ?? operation.feeEur;
    const notes = input.notes ?? operation.notes;
    const type = await this.repository.findType(updatedType);
    const decimals = await this.repository.allowedDecimals(operation.ownerId, operation.symbol);
    const typeBelongsToOwner =
      type?.ownerId === operation.ownerId ||
      (!operation.ownerId && !type?.ownerId && actor.isAdmin);
    if (
      !type ||
      !typeBelongsToOwner ||
      !this.validSymbol(operation.symbol) ||
      !this.validDate(operation.date) ||
      !this.validQuantity(quantity, decimals) ||
      !this.validFee(fee) ||
      (input.manualPrice &&
        (!input.unitPriceEur ||
          !/^\d+(?:\.\d{1,12})?$/.test(input.unitPriceEur) ||
          !this.validUnitPrice(Number(input.unitPriceEur)))) ||
      notes.length > 2000
    ) {
      throw new OperationsError('OPERATION_INPUT_INVALID', 400);
    }
    return this.repository.saveOperation({
      ...operation,
      ...(input.manualPrice
        ? {
            unitPriceEur: String(Number(input.unitPriceEur)),
            priceQuotedAt: null,
            priceQuoteSource: 'manual',
          }
        : {}),
      type: type.code,
      quantity,
      feeEur: fee,
      notes,
      symbol: operation.symbol.toUpperCase(),
    });
  }

  async delete(actor: OperationsActor, id: string) {
    const operation = await this.repository.findOperation(id);
    if (!operation || (operation.ownerId !== actor.id && !actor.isAdmin))
      throw new OperationsError('OPERATION_NOT_FOUND', 404);
    return { deleted: await this.repository.deleteOperation(id) };
  }

  private validSymbol(symbol: string) {
    return /^[A-Z0-9]{2,12}$/.test(symbol);
  }

  private validQuantity(value: string, decimals: number) {
    const match = value.match(/^\d+(?:\.(\d+))?$/);
    if (!match) return false;
    const quantity = Number(value);
    return (
      Number.isFinite(quantity) &&
      quantity > 0 &&
      quantity < 1e14 &&
      (match[1]?.length ?? 0) <= decimals
    );
  }

  private validDate(value: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const timestamp = Date.parse(`${value}T00:00:00.000Z`);
    return (
      Number.isFinite(timestamp) &&
      new Date(timestamp).toISOString().slice(0, 10) === value &&
      value <= new Date().toISOString().slice(0, 10)
    );
  }

  private validFee(value: string) {
    const fee = Number(value);
    return /^\d+(?:\.\d{1,6})?$/.test(value) && Number.isFinite(fee) && fee >= 0 && fee < 1e12;
  }

  private validUnitPrice(value: number) {
    return Number.isFinite(value) && value > 0 && value < 1e12;
  }
}
