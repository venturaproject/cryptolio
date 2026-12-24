import type { ReactNode } from 'react';

function renderInline(text: string): ReactNode[] {
  const pattern = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*]+\*)/g;
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let index = 0;

  for (const match of text.matchAll(pattern)) {
    const token = match[0];
    const start = match.index ?? 0;
    if (start > cursor) nodes.push(text.slice(cursor, start));

    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(<strong key={`inline-${index++}`}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('__') && token.endsWith('__')) {
      nodes.push(<strong key={`inline-${index++}`}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code key={`inline-${index++}`} className="rounded bg-muted px-1 py-0.5 text-[0.9em]">
          {token.slice(1, -1)}
        </code>,
      );
    } else {
      nodes.push(<em key={`inline-${index++}`}>{token.slice(1, -1)}</em>);
    }

    cursor = start + token.length;
  }

  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

function cells(line: string) {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

function isTableSeparator(line: string) {
  const parts = cells(line);
  return parts.length > 0 && parts.every((part) => /^:?-{3,}:?$/.test(part));
}

export function AssistantMessageText({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let cursor = 0;
  let blockIndex = 0;

  while (cursor < lines.length) {
    const line = lines[cursor]?.trim() ?? '';
    if (!line) {
      cursor += 1;
      continue;
    }

    if (line.startsWith('|') && cursor + 1 < lines.length && isTableSeparator(lines[cursor + 1])) {
      const headers = cells(line);
      cursor += 2;
      const rows: string[][] = [];
      while (cursor < lines.length && lines[cursor]?.trim().startsWith('|')) {
        rows.push(cells(lines[cursor] ?? ''));
        cursor += 1;
      }
      blocks.push(
        <div key={`block-${blockIndex++}`} className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b bg-muted/50">
                {headers.map((header) => (
                  <th
                    key={`header-${header}`}
                    className="whitespace-nowrap px-2 py-2 font-semibold"
                  >
                    {renderInline(header)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={`row-${JSON.stringify(row)}`} className="border-b last:border-0">
                  {headers.map((header, cellIndex) => (
                    <td key={`cell-${header}`} className="whitespace-nowrap px-2 py-2">
                      {renderInline(row[cellIndex] ?? '')}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    const heading = line.match(/^(#{1,3})\s+(.+)$/) ?? line.match(/^\*\*(.+)\*\*$/);
    if (heading) {
      blocks.push(
        <h3 key={`block-${blockIndex++}`} className="font-semibold">
          {renderInline(heading[heading.length - 1] ?? '')}
        </h3>,
      );
      cursor += 1;
      continue;
    }

    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (cursor < lines.length && /^\s*[-*]\s+/.test(lines[cursor] ?? '')) {
        items.push((lines[cursor] ?? '').replace(/^\s*[-*]\s+/, ''));
        cursor += 1;
      }
      blocks.push(
        <ul key={`block-${blockIndex++}`} className="list-disc space-y-1 pl-5">
          {items.map((item) => (
            <li key={`item-${item}`}>{renderInline(item)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (cursor < lines.length && /^\s*\d+[.)]\s+/.test(lines[cursor] ?? '')) {
        items.push((lines[cursor] ?? '').replace(/^\s*\d+[.)]\s+/, ''));
        cursor += 1;
      }
      blocks.push(
        <ol key={`block-${blockIndex++}`} className="list-decimal space-y-1 pl-5">
          {items.map((item) => (
            <li key={`item-${item}`}>{renderInline(item)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    const paragraph: string[] = [line];
    cursor += 1;
    while (
      cursor < lines.length &&
      lines[cursor]?.trim() &&
      !lines[cursor]?.trim().startsWith('|') &&
      !/^(#{1,3})\s+/.test(lines[cursor]?.trim() ?? '') &&
      !/^\s*[-*]\s+/.test(lines[cursor] ?? '') &&
      !/^\s*\d+[.)]\s+/.test(lines[cursor] ?? '')
    ) {
      paragraph.push(lines[cursor]?.trim() ?? '');
      cursor += 1;
    }
    blocks.push(
      <p key={`block-${blockIndex++}`} className="leading-relaxed">
        {renderInline(paragraph.join(' '))}
      </p>,
    );
  }

  return <div className="space-y-3">{blocks}</div>;
}
