import { parseMarkdown, type Span } from '../../engine/simpleMarkdown';

const spans = (s: Span[]) => s.map((x, i) =>
  x.bold ? <strong key={i}>{x.text}</strong> : x.italic ? <em key={i}>{x.text}</em> : <span key={i}>{x.text}</span>);

/** Renders a buddy answer's simple Markdown as React elements; text is never parsed as HTML. */
export function BuddyAnswer({ text }: { text: string }) {
  return (
    <>
      {parseMarkdown(text).map((b, i) => {
        const gap = { margin: i ? '8px 0 0' : 0 };
        if (b.kind === 'p') return <p key={i} style={gap}>{spans(b.spans)}</p>;
        if (b.kind === 'h') return <p key={i} style={{ ...gap, fontWeight: 600 }}>{spans(b.spans)}</p>;
        const List = b.kind;
        return <List key={i} style={{ ...gap, paddingLeft: '1.3em' }}>{b.items.map((it, j) => <li key={j}>{spans(it)}</li>)}</List>;
      })}
    </>
  );
}
