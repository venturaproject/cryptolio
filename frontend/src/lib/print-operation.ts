export type PrintableOperation = {
  id: string;
  type: string;
  typeName: string;
  typeColor?: string | null;
  symbol: string;
  assetName: string;
  assetLogo?: string | null;
  date: string;
  quantity: string;
  unitPrice: string;
  fee: string;
  total: string;
  notes: string;
  priceQuotedAt: string;
  priceQuoteSource: string;
  currentQuote: string;
  priceChange: string;
};

export type PrintableOperationLabels = {
  language: 'es' | 'en';
  documentTitle: string;
  eyebrow: string;
  details: string;
  operationId: string;
  asset: string;
  type: string;
  date: string;
  quantity: string;
  unitPrice: string;
  fee: string;
  total: string;
  notes: string;
  quoteDate: string;
  quoteSource: string;
  currentQuote: string;
  priceChange: string;
  noNotes: string;
  footer: string;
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

export function printOperation(operation: PrintableOperation, labels: PrintableOperationLabels) {
  const popup = window.open('', '_blank', 'width=900,height=720');
  if (!popup) return false;
  popup.opener = null;
  const safeLogoUrl = (() => {
    if (!operation.assetLogo) return '';
    try {
      const url = new URL(operation.assetLogo);
      return url.protocol === 'https:' ? url.toString() : '';
    } catch {
      return '';
    }
  })();
  const badgeColor =
    operation.typeColor && /^#[\da-f]{6}$/i.test(operation.typeColor)
      ? operation.typeColor
      : '#71717a';

  const field = (label: string, value: string, prominent = false) => `
    <div class="field${prominent ? ' field-prominent' : ''}">
      <dt>${escapeHtml(label)}</dt>
      <dd>${escapeHtml(value || '—')}</dd>
    </div>`;
  const html = `<!doctype html>
    <html lang="${labels.language}">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <title>${escapeHtml(labels.documentTitle)} · ${escapeHtml(operation.symbol)}</title>
        <style>
          :root { color-scheme: light; font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #09090b; background: #fff; }
          * { box-sizing: border-box; }
          body { margin: 0; padding: 48px; }
          .sheet { width: min(100%, 760px); margin: 0 auto; }
          .topline { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; padding-bottom: 28px; border-bottom: 1px solid #e4e4e7; }
          .brand { margin: 0 0 8px; color: #71717a; font-size: 11px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
          h1 { margin: 0; font-size: 28px; line-height: 1.15; letter-spacing: -.04em; }
          .asset-chip { display: inline-flex; flex: 0 0 auto; align-items: center; gap: 9px; border: 1px solid #e4e4e7; border-radius: 999px; padding: 6px 12px 6px 6px; color: #18181b; background: #fafafa; }
          .asset-logo { width: 30px; height: 30px; border-radius: 999px; object-fit: contain; background: #fff; }
          .asset-fallback { display: inline-flex; width: 30px; height: 30px; align-items: center; justify-content: center; border-radius: 999px; background: #e4e4e7; font-size: 12px; font-weight: 700; }
          .asset-copy { display: grid; gap: 1px; }
          .asset-symbol { font-size: 13px; font-weight: 700; }
          .asset-name { max-width: 180px; overflow: hidden; color: #71717a; font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
          .type-badge { display: inline-flex; align-items: center; border: 1px solid color-mix(in srgb, var(--badge-color), transparent 55%); border-radius: 999px; padding: 4px 9px; color: var(--badge-color); background: color-mix(in srgb, var(--badge-color), transparent 90%); font-size: 11px; font-weight: 650; }
          .section { margin-top: 30px; }
          h2 { margin: 0 0 14px; font-size: 14px; font-weight: 600; }
          dl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 14px; margin: 0; }
          .field { min-width: 0; padding: 14px 0; border-bottom: 1px solid #f0f0f1; }
          dt { margin-bottom: 5px; color: #71717a; font-size: 11px; font-weight: 500; }
          dd { margin: 0; overflow-wrap: anywhere; font-size: 13px; font-weight: 500; }
          .field-prominent dd { font-size: 20px; font-weight: 650; letter-spacing: -.03em; }
          .notes { min-height: 66px; padding: 14px; border: 1px solid #e4e4e7; border-radius: 8px; color: #3f3f46; font-size: 13px; line-height: 1.6; white-space: pre-wrap; }
          footer { margin-top: 36px; padding-top: 14px; border-top: 1px solid #e4e4e7; color: #71717a; font-size: 10px; }
          @media (max-width: 600px) { body { padding: 24px; } dl { grid-template-columns: 1fr; } }
          @media print { @page { size: A4; margin: 18mm; } body { padding: 0; } .sheet { width: 100%; } }
        </style>
      </head>
      <body>
        <main class="sheet">
          <header class="topline">
            <div><p class="brand">${escapeHtml(labels.eyebrow)}</p><h1>${escapeHtml(labels.documentTitle)}</h1></div>
            <div class="asset-chip">
              ${
                safeLogoUrl
                  ? `<img class="asset-logo" src="${escapeHtml(safeLogoUrl)}" alt="">`
                  : `<span class="asset-fallback">${escapeHtml(operation.symbol.slice(0, 1))}</span>`
              }
              <span class="asset-copy"><span class="asset-symbol">${escapeHtml(operation.symbol)}</span><span class="asset-name">${escapeHtml(operation.assetName)}</span></span>
            </div>
          </header>
          <section class="section"><h2>${escapeHtml(labels.details)}</h2>
            <dl>
              ${field(labels.asset, `${operation.assetName} (${operation.symbol})`)}
              <div class="field"><dt>${escapeHtml(labels.type)}</dt><dd><span class="type-badge" style="--badge-color:${badgeColor}">${escapeHtml(operation.typeName)}</span></dd></div>
              ${field(labels.date, operation.date)}
              ${field(labels.operationId, operation.id)}
              ${field(labels.quantity, operation.quantity)}
              ${field(labels.unitPrice, operation.unitPrice)}
              ${field(labels.fee, operation.fee)}
              ${field(labels.total, operation.total, true)}
              ${field(labels.currentQuote, operation.currentQuote)}
              ${field(labels.priceChange, operation.priceChange)}
              ${field(labels.quoteDate, operation.priceQuotedAt)}
              ${field(labels.quoteSource, operation.priceQuoteSource)}
            </dl>
          </section>
          <section class="section"><h2>${escapeHtml(labels.notes)}</h2><div class="notes">${escapeHtml(operation.notes || labels.noNotes)}</div></section>
          <footer>${escapeHtml(labels.footer)}</footer>
        </main>
      </body>
    </html>`;

  popup.addEventListener(
    'load',
    async () => {
      await Promise.all(
        [...popup.document.images].map((image) =>
          image.decode().catch(() => {
            image.remove();
          }),
        ),
      );
      popup.focus();
      popup.print();
    },
    { once: true },
  );
  popup.document.open();
  popup.document.write(html);
  popup.document.close();
  return true;
}
