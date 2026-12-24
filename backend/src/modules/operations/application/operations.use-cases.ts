import type { HistoricalMarketDataProvider } from '../../prices/application/ports/historical-market-data.provider';
import type { AssistantOperationRecord, OperationsRepository } from './ports/operations.repository';
import { OperationsError } from './operations.error';
import { parsePurchasesCsv, type ParsedPurchaseCsvRow } from './purchases-csv';

export type OperationsActor = { id: string; isAdmin: boolean };

const normalizeDecimal = (value: string) => {
  const [integer, fraction = ''] = value.split('.');
  const normalizedInteger = integer.replace(/^0+(?=\d)/, '');
  const normalizedFraction = fraction.replace(/0+$/, '');
  return normalizedFraction ? `${normalizedInteger}.${normalizedFraction}` : normalizedInteger;
};

export class OperationsUseCases {
  constructor(
    private readonly repository: OperationsRepository,
    private readonly historicalQuotes: HistoricalMarketDataProvider,
  ) {}

  list(actor: OperationsActor) {
    return this.repository.findOperations(actor.id, actor.isAdmin);
  }

  async listRecentForAssistant(
    actor: OperationsActor,
    input: { symbol?: string; limit: number },
  ): Promise<AssistantOperationRecord[]> {
    if (actor.isAdmin) return [];
    return this.repository.findRecentOperationsForAssistant(
      actor.id,
      input.symbol?.toUpperCase(),
      input.limit,
    );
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
    return this.repository.saveOperation(
      {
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
      },
      { actorUserId: actor.id, action: 'operation.created' },
    );
  }

  async previewPurchaseImport(actor: OperationsActor, csv: string) {
    const parsed = parsePurchasesCsv(csv);
    if (parsed.errors.length) {
      return {
        errors: parsed.errors,
        rows: [],
        validCount: 0,
        invalidCount: 0,
        duplicateCount: 0,
      };
    }

    const [existing, types] = await Promise.all([
      this.repository.findOperations(actor.id, false),
      this.repository.findTypes(actor.id, false),
    ]);
    const symbols = [...new Set(parsed.rows.map((row) => row.symbol))];
    const decimalsBySymbol = new Map(
      await Promise.all(
        symbols.map(
          async (symbol) =>
            [symbol, await this.repository.allowedDecimals(actor.id, symbol)] as const,
        ),
      ),
    );
    const buyTypeCodes = new Set(
      types.filter((type) => type.effect === 'BUY').map((type) => type.code),
    );
    const buyType = types.find(
      (type) => type.effect === 'BUY' && type.isDefault && type.ownerId === actor.id,
    );
    const seen = new Set(
      existing
        .filter((operation) => buyTypeCodes.has(operation.type))
        .map((operation) => this.purchaseSignature(operation)),
    );
    const rows = parsed.rows.map((row) => {
      const rowErrors = this.validatePurchaseCsvRow(row, decimalsBySymbol.get(row.symbol) ?? 0);
      const signature = this.purchaseSignature(row);
      const duplicate = rowErrors.length === 0 && seen.has(signature);
      if (rowErrors.length === 0) seen.add(signature);
      return { ...row, errors: rowErrors, duplicate };
    });
    const missingBuyType = rows.length > 0 && !buyType;
    return {
      errors: missingBuyType ? ['CSV_BUY_TYPE_UNAVAILABLE'] : [],
      rows,
      validCount: rows.filter((row) => row.errors.length === 0 && !row.duplicate).length,
      invalidCount: rows.filter((row) => row.errors.length > 0).length,
      duplicateCount: rows.filter((row) => row.duplicate).length,
    };
  }

  async importPurchaseCsv(actor: OperationsActor, csv: string, includePotentialDuplicates = false) {
    const preview = await this.previewPurchaseImport(actor, csv);
    if (preview.errors.length || preview.invalidCount > 0)
      throw new OperationsError('OPERATION_IMPORT_INVALID', 400);

    const types = await this.repository.findTypes(actor.id, false);
    const buyType = types.find(
      (type) => type.effect === 'BUY' && type.isDefault && type.ownerId === actor.id,
    );
    if (!buyType) throw new OperationsError('OPERATION_IMPORT_TYPE_UNAVAILABLE', 400);

    const importableRows = preview.rows.filter(
      (row) => includePotentialDuplicates || !row.duplicate,
    );
    const saved = await this.repository.saveOperations(
      importableRows.map((row) => ({
        type: buyType.code,
        ownerId: actor.id,
        symbol: row.symbol,
        date: row.date,
        quantity: row.quantity,
        unitPriceEur: row.unitPriceEur,
        priceQuotedAt: null,
        priceQuoteSource: 'manual',
        feeEur: row.feeEur,
        notes: row.notes,
      })),
      { actorUserId: actor.id, action: 'operation.imported' },
    );
    return {
      importedCount: saved.length,
      skippedDuplicates: includePotentialDuplicates ? 0 : preview.duplicateCount,
    };
  }

  async update(
    actor: OperationsActor,
    id: string,
    input: {
      type?: string;
      date?: string;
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
    const date = input.date ?? operation.date;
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
      !this.validDate(date) ||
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
    return this.repository.saveOperation(
      {
        ...operation,
        ...(input.manualPrice
          ? {
              unitPriceEur: String(Number(input.unitPriceEur)),
              priceQuotedAt: null,
              priceQuoteSource: 'manual',
            }
          : {}),
        type: type.code,
        date,
        quantity,
        feeEur: fee,
        notes,
        symbol: operation.symbol.toUpperCase(),
      },
      { actorUserId: actor.id, action: 'operation.updated' },
    );
  }

  async delete(actor: OperationsActor, id: string) {
    const operation = await this.repository.findOperation(id);
    if (!operation || (operation.ownerId !== actor.id && !actor.isAdmin))
      throw new OperationsError('OPERATION_NOT_FOUND', 404);
    return { deleted: await this.repository.deleteOperation(id, actor.id) };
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

  private validatePurchaseCsvRow(row: ParsedPurchaseCsvRow, decimals: number) {
    const errors: string[] = [];
    if (!this.validDate(row.date)) errors.push('DATE_INVALID');
    if (!this.validSymbol(row.symbol)) errors.push('SYMBOL_INVALID');
    if (!/^\d+(?:\.\d+)?$/.test(row.quantity)) errors.push('QUANTITY_INVALID');
    else if (!this.validQuantity(row.quantity, decimals)) errors.push('QUANTITY_INVALID');
    if (!/^\d+(?:\.\d{1,12})?$/.test(row.unitPriceEur)) errors.push('PRICE_INVALID');
    else if (!this.validUnitPrice(Number(row.unitPriceEur))) errors.push('PRICE_INVALID');
    if (!/^\d+(?:\.\d{1,6})?$/.test(row.feeEur) || !this.validFee(row.feeEur))
      errors.push('FEE_INVALID');
    if (row.notes.length > 2000) errors.push('NOTES_TOO_LONG');
    return errors;
  }

  private purchaseSignature(row: {
    symbol: string;
    date: string;
    quantity: string;
    unitPriceEur: string;
    feeEur: string;
  }) {
    return [
      row.symbol.toUpperCase(),
      row.date,
      normalizeDecimal(row.quantity),
      normalizeDecimal(row.unitPriceEur),
      normalizeDecimal(row.feeEur),
    ].join(':');
  }
}
