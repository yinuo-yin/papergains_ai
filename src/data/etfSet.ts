/** Well-known ETF tickers used to classify positions and suppress ETF concentration flags. */
export const KNOWN_ETFS = new Set([
  // US broad market
  'VOO', 'SPY', 'IVV', 'VTI', 'ITOT', 'SCHB', 'SPTM',
  // NASDAQ / growth
  'QQQ', 'QQQM', 'ONEQ', 'QQMG',
  // Dividend / value
  'SCHD', 'VYM', 'VIG', 'DVY', 'HDV', 'DGRO', 'SDY',
  // Sector ETFs
  'VGT', 'XLK', 'SOXX', 'SMH',        // tech/semis
  'XLF', 'VFH', 'KBE',                 // financials
  'XLE', 'VDE',                         // energy
  'XLV', 'VHT',                         // healthcare
  'XLY', 'VCR',                         // consumer disc.
  'XLP', 'VDC',                         // consumer staples
  'XLU', 'VPU',                         // utilities
  'XLB', 'VAW',                         // materials
  'XLI', 'VIS',                         // industrials
  'XLRE', 'VNQ',                        // real estate
  // International
  'EFA', 'VEA', 'IEFA', 'VXUS', 'VT',
  'EEM', 'VWO', 'IEMG',
  // Fixed income
  'BND', 'AGG', 'TLT', 'IEF', 'SHY', 'LQD', 'HYG', 'JNK',
  // Commodities / alternatives
  'GLD', 'IAU', 'SLV', 'GDX', 'USO',
  // Factor / smart beta
  'ARKK', 'ARKW', 'ARKQ', 'ARKG',
  'MTUM', 'VLUE', 'QUAL', 'SIZE',
  // Cap-size
  'IJH', 'IJR', 'VO', 'VB', 'VTV', 'VUG',
  // Other common ones
  'DIA', 'MDY', 'IWM', 'IWB', 'IWD', 'IWF',
  'SPLG', 'RSP', 'CSPX',
]);

export function isKnownETF(ticker: string): boolean {
  return KNOWN_ETFS.has(ticker.toUpperCase());
}
