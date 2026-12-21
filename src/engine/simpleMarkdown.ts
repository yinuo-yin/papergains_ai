/**
 * A tiny, safe subset of Markdown for buddy answers: paragraphs, "- " / "1. " lists, "#" headings,
 * **bold** and *italic*. It returns plain data, never HTML, so nothing in an answer can become markup.
 */
export type Span = { text: string; bold?: boolean; italic?: boolean };
export type Block =
  | { kind: 'p'; spans: Span[] }
  | { kind: 'h'; spans: Span[] }
  | { kind: 'ul' | 'ol'; items: Span[][] };

export function parseInline(line: string): Span[] {
  const spans: Span[] = [];
  const re = /\*\*(.+?)\*\*|\*(\S(?:.*?\S)?)\*/g;
  let last = 0;
  for (let m = re.exec(line); m; m = re.exec(line)) {
    if (m.index > last) spans.push({ text: line.slice(last, m.index) });
    spans.push(m[1] !== undefined ? { text: m[1], bold: true } : { text: m[2], italic: true });
    last = re.lastIndex;
  }
  if (last < line.length) spans.push({ text: line.slice(last) });
  return spans;
}

export function parseMarkdown(text: string): Block[] {
  const blocks: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ kind: 'p', spans: parseInline(para.join(' ')) });
    para = [];
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const bullet = /^[-*•]\s+(.*)$/.exec(line);
    const numbered = /^\d+[.)]\s+(.*)$/.exec(line);
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    if (!line) { flush(); continue; }
    if (bullet || numbered) {
      flush();
      const kind = bullet ? 'ul' : 'ol';
      const item = parseInline((bullet ?? numbered)![1]);
      const prev = blocks[blocks.length - 1];
      if (prev && prev.kind === kind) prev.items.push(item);
      else blocks.push({ kind, items: [item] });
      continue;
    }
    if (heading) { flush(); blocks.push({ kind: 'h', spans: parseInline(heading[1]) }); continue; }
    para.push(line);
  }
  flush();
  return blocks;
}
