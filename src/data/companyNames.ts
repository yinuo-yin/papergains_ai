// Static ticker → display name map.
// Used as a fallback when a holding has no name (e.g. manually entered).
// Covers the tickers in sectorMap plus common ETFs.
// Add entries here as needed; unknown tickers show only the ticker symbol.

export const COMPANY_NAMES: Record<string, string> = {
  // Semiconductors
  NVDA:  'NVIDIA Corp',
  AMD:   'Advanced Micro Devices',
  MU:    'Micron Technology',
  TSM:   'Taiwan Semiconductor (TSMC)',
  INTC:  'Intel Corp',
  AVGO:  'Broadcom Inc',
  QCOM:  'Qualcomm Inc',
  AMAT:  'Applied Materials',
  KLAC:  'KLA Corp',
  LRCX:  'Lam Research',
  NBIS:  'Nebius Group',
  // Mega-cap Tech / Software
  MSFT:  'Microsoft Corp',
  GOOGL: 'Alphabet Inc (Class A)',
  GOOG:  'Alphabet Inc (Class C)',
  META:  'Meta Platforms',
  AAPL:  'Apple Inc',
  AMZN:  'Amazon.com Inc',
  NFLX:  'Netflix Inc',
  CRM:   'Salesforce Inc',
  ADBE:  'Adobe Inc',
  NOW:   'ServiceNow Inc',
  SNOW:  'Snowflake Inc',
  PLTR:  'Palantir Technologies',
  ORCL:  'Oracle Corp',
  // Consumer
  TSLA:  'Tesla Inc',
  MCD:   "McDonald's Corp",
  NKE:   'Nike Inc',
  SBUX:  'Starbucks Corp',
  TTWO:  'Take-Two Interactive',
  // Healthcare
  LLY:   'Eli Lilly and Co',
  UNH:   'UnitedHealth Group',
  JNJ:   'Johnson & Johnson',
  PFE:   'Pfizer Inc',
  ABBV:  'AbbVie Inc',
  MRK:   'Merck & Co',
  // Financials / Payments
  V:     'Visa Inc',
  MA:    'Mastercard Inc',
  JPM:   'JPMorgan Chase',
  BAC:   'Bank of America',
  GS:    'Goldman Sachs',
  'BRK.B': 'Berkshire Hathaway (Class B)',
  // Industrials / Defense / Transport
  ATI:   'ATI Inc',
  GE:    'GE Aerospace',
  HON:   'Honeywell International',
  RTX:   'RTX Corp',
  LMT:   'Lockheed Martin',
  DAL:   'Delta Air Lines',
  UAL:   'United Airlines',
  // Energy / Materials
  URA:   'Global X Uranium ETF',
  XOM:   'ExxonMobil Corp',
  CVX:   'Chevron Corp',
  // Broad Market ETFs
  VOO:   'Vanguard S&P 500 ETF',
  SPY:   'SPDR S&P 500 ETF',
  VTI:   'Vanguard Total Stock Market ETF',
  IWM:   'iShares Russell 2000 ETF',
  VXF:   'Vanguard Extended Market ETF',
  // Tech ETFs
  QQQ:   'Invesco QQQ ETF',
  QQQM:  'Invesco NASDAQ-100 ETF',
  XLK:   'Technology Select Sector SPDR',
  SOXX:  'iShares Semiconductor ETF',
  SMH:   'VanEck Semiconductor ETF',
  // Dividend / Value ETFs
  SCHD:  'Schwab US Dividend Equity ETF',
  VYM:   'Vanguard High Dividend Yield ETF',
  DVY:   'iShares Select Dividend ETF',
};

export function getCompanyName(ticker: string): string | undefined {
  return COMPANY_NAMES[ticker.toUpperCase()];
}
