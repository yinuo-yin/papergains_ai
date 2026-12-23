import type { SectorWeight } from '../../types';

const CASH_COLOR = '#B4BBB7';

// Fixed color per sector, so a sector keeps its color when weights change.
// Every sector gets a clearly different hue; the legend names each slice and its %.
const SECTOR_COLORS: Record<string, string> = {
  'Technology':         '#1D6FE0', // blue
  'Communication':      '#0E9F9A', // teal
  'Utilities':          '#4E5D6C', // slate
  'Real Estate':        '#9C755F', // tan
  'Funds (not broken down)': '#7C3AED', // purple
  'Unknown':            '#6B7280', // gray
  'Tech / Software':    '#1D6FE0', // blue
  'Tech / Semis':       '#0E9F9A', // teal
  'Tech ETF':           '#1E2F6B', // navy
  'Broad Market ETF':   '#7C3AED', // purple
  'Dividend ETF':       '#B91C1C', // dark red
  'Healthcare':         '#EC4899', // pink
  'Financials':         '#1A9E3F', // green
  'Consumer':           '#F97316', // orange
  'Industrials':        '#EAB308', // yellow
  'Energy / Materials': '#8D5A2B', // brown
  'Other':              '#6B7280', // gray
};

// For sector names not in the map (e.g. added to sectorMap later)
const FALLBACK = ['#E24D8B', '#00A888', '#9C755F', '#4E5D6C'];

/** Largest sector first and cash last, each with its color. */
export function coloredSectors(weights: SectorWeight[]): (SectorWeight & { color: string })[] {
  let unknown = 0;
  return [...weights]
    .sort((a, b) => Number(a.sector === 'Cash') - Number(b.sector === 'Cash') || b.weightPct - a.weightPct)
    .map(w => ({
      ...w,
      color: w.sector === 'Cash' ? CASH_COLOR : SECTOR_COLORS[w.sector] ?? FALLBACK[unknown++ % FALLBACK.length],
    }));
}
