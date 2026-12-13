import type { Language } from '../i18n/translations';

export type ExportableOperation = {
  type: string;
  typeName?: string;
  symbol: string;
  date: string;
  quantity: string;
  unitPriceEur: string;
  feeEur: string;
  notes: string;
};

function escapeHtml(value: string) {
  return value.replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character]!,
  );
}

export function downloadOperationsExcel(
  operations: ExportableOperation[],
  language: Language,
  labels: {
    asset: string;
    type: string;
    date: string;
    quantity: string;
    unitPrice: string;
    fee: string;
    total: string;
    notes: string;
    buy: string;
    sell: string;
  },
  multiplier = 1,
) {
  const headers = [
    labels.asset,
    labels.type,
    labels.date,
    labels.quantity,
    labels.unitPrice,
    labels.fee,
    labels.total,
    labels.notes,
  ];
  const rows = operations.map((operation) => [
    operation.symbol,
    operation.typeName ?? (operation.type === 'BUY' ? labels.buy : labels.sell),
    operation.date,
    String(Number(operation.quantity)),
    String(Number(operation.unitPriceEur) * multiplier),
    String(Number(operation.feeEur) * multiplier),
    (
      (Number(operation.quantity) * Number(operation.unitPriceEur) + Number(operation.feeEur)) *
      multiplier
    ).toFixed(2),
    operation.notes,
  ]);
  const table = [headers, ...rows]
    .map((row, index) => {
      const tag = index === 0 ? 'th' : 'td';
      return `<tr>${row.map((cell) => `<${tag}>${escapeHtml(String(cell ?? ''))}</${tag}>`).join('')}</tr>`;
    })
    .join('');
  const html = `<html><head><meta charset="utf-8"></head><body><table>${table}</table></body></html>`;
  const blob = new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = language === 'es' ? 'cryptolio-operaciones.xls' : 'cryptolio-transactions.xls';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
