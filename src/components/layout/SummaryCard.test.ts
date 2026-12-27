import { describe, it, expect, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SummaryCard } from './SummaryCard';
import { buildSnapshot } from '../../engine/calc';

// The real Section reads the saved layout, which needs a browser.
vi.mock('../ui/Section', () => ({ Section: ({ children }: { children: ReactNode }) => children }));

describe('SummaryCard sectors', () => {
  it("groups like the health check: one Funds slice and Unknown, not the built-in list's own names", () => {
    const snapshot = buildSnapshot(['VOO', 'QQQ', 'MSFT', 'ZZZZ'].map(ticker => (
      { id: ticker, ticker, account: 'A', shares: 1, lastPrice: 25, assetType: 'stock' as const }
    )), {});
    const html = renderToStaticMarkup(createElement(SummaryCard, { snapshot, selectedAccount: 'all', finnhubKey: null, hasMarketData: false }));
    expect(html).toContain('Funds (not broken down) <span style="color:var(--text-dim)">50.0%');
    expect(html).toContain('Technology <span');
    expect(html).toContain('Unknown <span');
    expect(html).not.toContain('Broad Market ETF');
  });
});
