import type {
  OperationEmailContent,
  OperationEmailTemplate,
} from '../../application/ports/operation-email-template';
import { calculateOperationAmounts } from '../../application/operation-financials';

type Labels = {
  title: string;
  subtitle: string;
  operation: string;
  asset: string;
  type: string;
  date: string;
  quantity: string;
  unitPrice: string;
  subtotal: string;
  fee: string;
  total: string;
  notes: string;
  attachment: string;
};

const translations: Record<'es' | 'en', Labels> = {
  es: {
    title: 'Resumen de operación',
    subtitle: 'Tu actividad de cartera, organizada con Cryptolio.',
    operation: 'Operación',
    asset: 'Activo',
    type: 'Tipo',
    date: 'Fecha',
    quantity: 'Cantidad',
    unitPrice: 'Precio unitario',
    subtotal: 'Subtotal',
    fee: 'Comisión',
    total: 'Importe total',
    notes: 'Notas',
    attachment: 'Adjuntamos el comprobante PDF de esta operación.',
  },
  en: {
    title: 'Transaction summary',
    subtitle: 'Your portfolio activity, organized with Cryptolio.',
    operation: 'Transaction',
    asset: 'Asset',
    type: 'Type',
    date: 'Date',
    quantity: 'Quantity',
    unitPrice: 'Unit price',
    subtotal: 'Subtotal',
    fee: 'Fee',
    total: 'Total amount',
    notes: 'Notes',
    attachment: 'The PDF receipt for this transaction is attached.',
  },
};

const escapeHtml = (value: string) =>
  value.replace(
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

export class BrandedOperationEmailTemplate implements OperationEmailTemplate {
  async compose({
    operation,
    operationTypeName,
    effect,
    language,
    attachPdf,
  }: Parameters<OperationEmailTemplate['compose']>[0]): Promise<OperationEmailContent> {
    const labels = translations[language];
    const values = calculateOperationAmounts(operation, effect);
    const locale = language === 'es' ? 'es-ES' : 'en-US';
    const money = (value: number) =>
      new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }).format(value);
    const fields: Array<[string, string]> = [
      [labels.asset, operation.symbol],
      [labels.type, operationTypeName],
      [labels.date, operation.date],
      [
        labels.quantity,
        `${new Intl.NumberFormat(locale, { maximumFractionDigits: 10 }).format(values.quantity)} ${operation.symbol}`,
      ],
      [labels.unitPrice, money(values.unitPrice)],
      [labels.subtotal, money(values.subtotal)],
      [labels.fee, money(values.fee)],
      [labels.total, money(values.total)],
    ];
    const rows = fields
      .map(
        ([label, value]) =>
          `<tr><td style="padding:12px 0;color:#71717a;font-size:13px;border-bottom:1px solid #eee">${escapeHtml(label)}</td><td style="padding:12px 0;color:#18181b;font-size:13px;font-weight:600;text-align:right;border-bottom:1px solid #eee">${escapeHtml(value)}</td></tr>`,
      )
      .join('');
    const attachmentNotice = attachPdf
      ? `<p style="margin:22px 0 0;color:#52525b;font-size:13px">${escapeHtml(labels.attachment)}</p>`
      : '';
    const notes = operation.notes
      ? `<div style="margin-top:20px;padding:14px 16px;border:1px solid #e4e4e7;border-radius:10px"><div style="margin-bottom:6px;color:#71717a;font-size:11px;font-weight:700;text-transform:uppercase">${escapeHtml(labels.notes)}</div><div style="color:#3f3f46;font-size:13px;line-height:1.55;white-space:pre-wrap">${escapeHtml(operation.notes)}</div></div>`
      : '';
    const html = `<!doctype html><html lang="${language}"><body style="margin:0;padding:24px;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center"><table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#fff;border:1px solid #e4e4e7;border-radius:16px;overflow:hidden"><tr><td style="padding:24px 28px;background:#18181b"><table role="presentation"><tr><td style="width:38px;height:38px;border-radius:11px;background:#4f46e5;color:#fff;text-align:center;vertical-align:middle;font-size:21px;font-weight:700">C</td><td style="padding-left:12px;color:#fff;font-size:20px;font-weight:700">Cryptolio</td></tr></table></td></tr><tr><td style="padding:30px 28px 12px"><div style="color:#4f46e5;font-size:11px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase">${escapeHtml(operation.symbol)} · ${escapeHtml(operation.date)}</div><h1 style="margin:9px 0;color:#18181b;font-size:24px;line-height:1.25">${escapeHtml(labels.title)}</h1><p style="margin:0;color:#71717a;font-size:14px;line-height:1.5">${escapeHtml(labels.subtitle)}</p></td></tr><tr><td style="padding:12px 28px 28px"><div style="display:inline-block;padding:7px 11px;border-radius:999px;background:${effect === 'BUY' ? '#dcfce7' : '#fee2e2'};color:${effect === 'BUY' ? '#166534' : '#991b1b'};font-size:11px;font-weight:700">${escapeHtml(operationTypeName)}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px">${rows}</table><div style="margin-top:16px;padding:16px;border-radius:12px;background:#f5f3ff"><div style="color:#6d28d9;font-size:11px;font-weight:700;text-transform:uppercase">${escapeHtml(labels.total)}</div><div style="margin-top:5px;color:#18181b;font-size:25px;font-weight:700">${escapeHtml(money(values.total))}</div></div>${notes}${attachmentNotice}<p style="margin:24px 0 0;color:#a1a1aa;font-size:11px">${escapeHtml(labels.operation)} ID: ${escapeHtml(operation.id)}</p></td></tr></table></td></tr></table></body></html>`;
    const text = [
      labels.title,
      '',
      ...fields.map(([label, value]) => `${label}: ${value}`),
      ...(operation.notes ? ['', `${labels.notes}:`, operation.notes] : []),
      ...(attachPdf ? ['', labels.attachment] : []),
      '',
      `${labels.operation}: ${operation.id}`,
    ].join('\n');
    const result: OperationEmailContent = {
      subject: `Cryptolio · ${operationTypeName} ${operation.symbol} · ${operation.date}`,
      text,
      html,
    };
    return result;
  }
}
