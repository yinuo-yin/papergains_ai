import type { Holding } from '../types';

function cell(v: string | number | undefined | null): string {
  const s = v == null ? '' : String(v);
  return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
}

export function exportHoldingsToCsv(holdings: Holding[]): void {
  const header = 'Account,Ticker,Name,Shares,Avg Cost (per share),Last Price,Asset Type';
  const rows = holdings.map(h =>
    [h.account, h.ticker, h.name, h.shares, h.costBasis, h.lastPrice, h.assetType]
      .map(cell)
      .join(','),
  );

  const csv = [header, ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `papergains-${new Date().toISOString().split('T')[0]}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
