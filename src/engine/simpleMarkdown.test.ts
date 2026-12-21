import { describe, it, expect } from 'vitest';
import { parseInline, parseMarkdown } from './simpleMarkdown';

describe('simpleMarkdown', () => {
  it('turns **bold** and *italic* into spans', () => {
    expect(parseInline('**Direct:** yes, *not advice*')).toEqual([
      { text: 'Direct:', bold: true }, { text: ' yes, ' }, { text: 'not advice', italic: true },
    ]);
  });

  it('leaves a lone * or 2 * 3 alone', () => {
    expect(parseInline('2 * 3 is 6')).toEqual([{ text: '2 * 3 is 6' }]);
  });

  it('groups numbered and bulleted lines into lists, and keeps paragraphs apart', () => {
    const blocks = parseMarkdown('Intro line\n\n1. **One:** a\n2. Two\n\n- x\n- y\n\n# Head');
    expect(blocks.map(b => b.kind)).toEqual(['p', 'ol', 'ul', 'h']);
    expect(blocks[1]).toEqual({ kind: 'ol', items: [[{ text: 'One:', bold: true }, { text: ' a' }], [{ text: 'Two' }]] });
  });

  it('keeps HTML as plain text', () => {
    expect(parseMarkdown('<img src=x onerror=alert(1)>')).toEqual([{ kind: 'p', spans: [{ text: '<img src=x onerror=alert(1)>' }] }]);
  });
});
