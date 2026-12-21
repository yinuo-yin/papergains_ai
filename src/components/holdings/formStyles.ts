import type { CSSProperties } from 'react';

export const INPUT: CSSProperties = {
  background: 'var(--bg-elevated)',
  border: '1px solid var(--border)',
  borderRadius: '6px',
  padding: '8px 10px',
  fontSize: '0.85rem',
  color: 'var(--text-bright)',
  outline: 'none',
  fontFamily: 'var(--font-mono)',
  width: '100%',
  boxSizing: 'border-box',
};

export const LABEL: CSSProperties = {
  fontSize: '0.65rem',
  color: 'var(--text-dim)',
  letterSpacing: '0.07em',
  textTransform: 'uppercase',
  display: 'block',
  marginBottom: '4px',
};
