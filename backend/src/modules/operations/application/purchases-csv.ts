export type ParsedPurchaseCsvRow = {
  line: number;
  date: string;
  symbol: string;
  quantity: string;
  unitPriceEur: string;
  feeEur: string;
  notes: string;
};

export type PurchaseCsvParseResult = {
  rows: ParsedPurchaseCsvRow[];
  errors: string[];
};

const REQUIRED_HEADERS = ['date', 'symbol', 'quantity', 'unitpriceeur'] as const;
const OPTIONAL_HEADERS = ['feeeur', 'notes'] as const;
const MAX_ROWS = 500;
const MAX_BYTES = 150_000;

function firstRecordDelimiter(csv: string) {
  let commas = 0;
  let semicolons = 0;
  let quoted = false;
  for (let index = 0; index < csv.length; index += 1) {
    const character = csv[index];
    if (character === '"') {
      if (quoted && csv[index + 1] === '"') index += 1;
      else quoted = !quoted;
    } else if (!quoted && (character === '\n' || character === '\r')) {
      break;
    } else if (!quoted && character === ',') commas += 1;
    else if (!quoted && character === ';') semicolons += 1;
  }
  return semicolons > commas ? ';' : ',';
}

function readRecords(csv: string, delimiter: string) {
  const records: Array<{ line: number; fields: string[] }> = [];
  let fields: string[] = [];
  let field = '';
  let quoted = false;
  let line = 1;
  let recordLine = 1;

  for (let index = 0; index < csv.length; index += 1) {
    const character = csv[index];
    if (quoted) {
      if (character === '"' && csv[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (character === '"') {
        quoted = false;
      } else {
        field += character;
        if (character === '\n') line += 1;
      }
      continue;
    }

    if (character === '"' && field.length === 0) {
      quoted = true;
    } else if (character === delimiter) {
      fields.push(field);
      field = '';
    } else if (character === '\n' || character === '\r') {
      if (character === '\r' && csv[index + 1] === '\n') index += 1;
      fields.push(field);
      if (fields.some((value) => value.trim() !== '')) records.push({ line: recordLine, fields });
      fields = [];
      field = '';
      line += 1;
      recordLine = line;
    } else {
      field += character;
    }
  }

  if (quoted) return { records, error: 'CSV_QUOTES_UNCLOSED' };
  fields.push(field);
  if (fields.some((value) => value.trim() !== '')) records.push({ line: recordLine, fields });
  return { records, error: null };
}

function decimal(value: string, delimiter: string) {
  const trimmed = value.trim();
  return delimiter === ';' ? trimmed.replace(',', '.') : trimmed;
}

export function parsePurchasesCsv(input: string): PurchaseCsvParseResult {
  const csv = input.replace(/^\uFEFF/, '');
  if (!csv.trim()) return { rows: [], errors: ['CSV_EMPTY'] };
  if (new TextEncoder().encode(csv).byteLength > MAX_BYTES)
    return { rows: [], errors: ['CSV_TOO_LARGE'] };

  const delimiter = firstRecordDelimiter(csv);
  const { records, error } = readRecords(csv, delimiter);
  if (error) return { rows: [], errors: [error] };
  if (records.length < 2) return { rows: [], errors: ['CSV_NO_DATA_ROWS'] };

  const headers = records[0].fields.map((header) => header.trim().toLowerCase());
  const duplicateHeaders = headers.filter((header, index) => headers.indexOf(header) !== index);
  if (duplicateHeaders.length) return { rows: [], errors: ['CSV_DUPLICATE_HEADERS'] };
  if (REQUIRED_HEADERS.some((header) => !headers.includes(header)))
    return { rows: [], errors: ['CSV_REQUIRED_HEADERS_MISSING'] };
  if (
    headers.some(
      (header) =>
        !REQUIRED_HEADERS.includes(header as never) && !OPTIONAL_HEADERS.includes(header as never),
    )
  )
    return { rows: [], errors: ['CSV_UNKNOWN_HEADER'] };
  if (records.length - 1 > MAX_ROWS) return { rows: [], errors: ['CSV_TOO_MANY_ROWS'] };

  const rows: ParsedPurchaseCsvRow[] = [];
  const errors: string[] = [];
  const indexes = Object.fromEntries(headers.map((header, index) => [header, index]));

  for (const record of records.slice(1)) {
    if (record.fields.length !== headers.length) {
      errors.push(`CSV_COLUMN_COUNT_MISMATCH:${record.line}`);
      continue;
    }
    const value = (header: string) => record.fields[indexes[header]]?.trim() ?? '';
    const quantity = decimal(value('quantity'), delimiter);
    const unitPriceEur = decimal(value('unitpriceeur'), delimiter);
    const fee = decimal(value('feeeur') || '0', delimiter);
    rows.push({
      line: record.line,
      date: value('date'),
      symbol: value('symbol').toUpperCase(),
      quantity,
      unitPriceEur,
      feeEur: fee,
      notes: value('notes'),
    });
  }

  return { rows, errors };
}
