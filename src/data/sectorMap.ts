// Static ticker → sector map.
// Covers common holdings; unknown tickers fall back to "Other".
// Update manually as holdings change; no API needed.

export const SECTOR_MAP: Record<string, string> = {
  // Tech / Semiconductors
  NVDA:  'Tech / Semis',
  AMD:   'Tech / Semis',
  MU:    'Tech / Semis',
  TSM:   'Tech / Semis',
  INTC:  'Tech / Semis',
  AVGO:  'Tech / Semis',
  QCOM:  'Tech / Semis',
  AMAT:  'Tech / Semis',
  KLAC:  'Tech / Semis',
  LRCX:  'Tech / Semis',
  NBIS:  'Tech / Semis',
  // Software / Mega-cap Tech
  MSFT:  'Tech / Software',
  GOOGL: 'Tech / Software',
  GOOG:  'Tech / Software',
  META:  'Tech / Software',
  AAPL:  'Tech / Software',
  CRM:   'Tech / Software',
  ADBE:  'Tech / Software',
  NOW:   'Tech / Software',
  SNOW:  'Tech / Software',
  PLTR:  'Tech / Software',
  // Consumer / Retail
  AMZN:  'Consumer',
  TSLA:  'Consumer',
  MCD:   'Consumer',
  NKE:   'Consumer',
  SBUX:  'Consumer',
  TTWO:  'Consumer',
  // Healthcare
  LLY:   'Healthcare',
  UNH:   'Healthcare',
  JNJ:   'Healthcare',
  PFE:   'Healthcare',
  ABBV:  'Healthcare',
  MRK:   'Healthcare',
  // Financials / Payments
  V:     'Financials',
  MA:    'Financials',
  JPM:   'Financials',
  BAC:   'Financials',
  GS:    'Financials',
  BRK:   'Financials',
  // Industrials / Defense
  ATI:   'Industrials',
  GE:    'Industrials',
  HON:   'Industrials',
  RTX:   'Industrials',
  LMT:   'Industrials',
  // Energy / Materials
  URA:   'Energy / Materials',
  XOM:   'Energy / Materials',
  CVX:   'Energy / Materials',
  // Transport
  DAL:   'Industrials',
  UAL:   'Industrials',
  // ETFs — assigned a generic sector; look-through is Phase 2
  VOO:   'Broad Market ETF',
  VTI:   'Broad Market ETF',
  QQQM:  'Tech ETF',
  QQQ:   'Tech ETF',
  SCHD:  'Dividend ETF',
  VXF:   'Broad Market ETF',
};

export function getSector(ticker: string): string {
  return SECTOR_MAP[ticker.toUpperCase()] ?? 'Other';
}
