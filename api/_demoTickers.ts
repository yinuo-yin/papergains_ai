/** Demo tickers that signed-out visitors may fetch. Copy of DEMO_TICKERS in src/data/seed.ts (a test keeps them equal), so api/ never imports from src/. */
export const DEMO_TICKERS: ReadonlySet<string> = new Set(['AAPL', 'BND', 'JPM', 'KO', 'SPAXX', 'VOO', 'VTI', 'VXUS']);
