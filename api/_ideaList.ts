// The only names ideas can come from: large companies and broad funds. Review now and then for renames and delistings.
// Sector names match the health check (src/engine/health.ts); a test keeps them equal.

export const FUND_SECTOR = 'Funds (not broken down)';

export interface Listed { ticker: string; name: string; sector: string }

const COMPANIES: Record<string, string> = {
  'Technology': 'AAPL:Apple|MSFT:Microsoft|NVDA:NVIDIA|AVGO:Broadcom|ORCL:Oracle|CRM:Salesforce|ADBE:Adobe|AMD:Advanced Micro Devices|CSCO:Cisco|ACN:Accenture|IBM:IBM|INTU:Intuit|TXN:Texas Instruments|QCOM:Qualcomm|AMAT:Applied Materials|NOW:ServiceNow|MU:Micron|ADI:Analog Devices|LRCX:Lam Research|KLAC:KLA|PANW:Palo Alto Networks|TSM:Taiwan Semiconductor|ASML:ASML',
  'Communication': 'GOOGL:Alphabet|META:Meta Platforms|NFLX:Netflix|DIS:Walt Disney|TMUS:T-Mobile US|VZ:Verizon|T:AT&T|CMCSA:Comcast|CHTR:Charter Communications|EA:Electronic Arts|TTWO:Take-Two Interactive|OMC:Omnicom|SPOT:Spotify',
  'Consumer': 'AMZN:Amazon|TSLA:Tesla|HD:Home Depot|MCD:McDonald’s|LOW:Lowe’s|NKE:Nike|SBUX:Starbucks|BKNG:Booking Holdings|TJX:TJX|WMT:Walmart|COST:Costco|PG:Procter & Gamble|KO:Coca-Cola|PEP:PepsiCo|PM:Philip Morris International|MO:Altria|MDLZ:Mondelez|CL:Colgate-Palmolive|TGT:Target|CMG:Chipotle|MAR:Marriott|GM:General Motors',
  'Healthcare': 'LLY:Eli Lilly|UNH:UnitedHealth|JNJ:Johnson & Johnson|ABBV:AbbVie|MRK:Merck|PFE:Pfizer|TMO:Thermo Fisher|ABT:Abbott|DHR:Danaher|AMGN:Amgen|ISRG:Intuitive Surgical|BMY:Bristol Myers Squibb|GILD:Gilead|MDT:Medtronic|SYK:Stryker|VRTX:Vertex Pharmaceuticals|CVS:CVS Health|CI:Cigna|ELV:Elevance Health|BSX:Boston Scientific|REGN:Regeneron|ZTS:Zoetis',
  'Financials': 'BRK.B:Berkshire Hathaway|JPM:JPMorgan Chase|V:Visa|MA:Mastercard|BAC:Bank of America|WFC:Wells Fargo|GS:Goldman Sachs|MS:Morgan Stanley|AXP:American Express|SPGI:S&P Global|BLK:BlackRock|C:Citigroup|SCHW:Charles Schwab|CB:Chubb|PGR:Progressive|MMC:Marsh McLennan|PNC:PNC Financial|USB:U.S. Bancorp|ICE:Intercontinental Exchange|CME:CME Group',
  'Industrials': 'CAT:Caterpillar|GE:GE Aerospace|RTX:RTX|HON:Honeywell|UNP:Union Pacific|UPS:United Parcel Service|BA:Boeing|LMT:Lockheed Martin|DE:Deere|ADP:Automatic Data Processing|MMM:3M|ETN:Eaton|WM:Waste Management|FDX:FedEx|GD:General Dynamics|NOC:Northrop Grumman|ITW:Illinois Tool Works|EMR:Emerson|CSX:CSX|DAL:Delta Air Lines',
  'Energy / Materials': 'XOM:Exxon Mobil|CVX:Chevron|COP:ConocoPhillips|SLB:SLB|EOG:EOG Resources|PSX:Phillips 66|MPC:Marathon Petroleum|WMB:Williams|KMI:Kinder Morgan|LIN:Linde|APD:Air Products|SHW:Sherwin-Williams|FCX:Freeport-McMoRan|NEM:Newmont|ECL:Ecolab|NUE:Nucor',
  'Utilities': 'NEE:NextEra Energy|SO:Southern Company|DUK:Duke Energy|CEG:Constellation Energy|AEP:American Electric Power|SRE:Sempra|D:Dominion Energy|EXC:Exelon|XEL:Xcel Energy|ED:Consolidated Edison|PEG:Public Service Enterprise|WEC:WEC Energy|AWK:American Water Works',
  'Real Estate': 'PLD:Prologis|AMT:American Tower|EQIX:Equinix|WELL:Welltower|SPG:Simon Property Group|PSA:Public Storage|O:Realty Income|DLR:Digital Realty|CCI:Crown Castle|VICI:VICI Properties|AVB:AvalonBay|EQR:Equity Residential|CBRE:CBRE',
};

const FUNDS = 'VTI:Vanguard Total Stock Market ETF|VOO:Vanguard S&P 500 ETF|VT:Vanguard Total World Stock ETF|VXUS:Vanguard Total International Stock ETF|VEA:Vanguard FTSE Developed Markets ETF|VWO:Vanguard FTSE Emerging Markets ETF|SCHD:Schwab US Dividend Equity ETF|RSP:Invesco S&P 500 Equal Weight ETF|IWM:iShares Russell 2000 ETF|BND:Vanguard Total Bond Market ETF';

const listed = (entries: string, sector: string): Listed[] =>
  entries.split('|').map(e => { const [ticker, name] = e.split(':'); return { ticker, name, sector }; });

export const SECTORS = Object.keys(COMPANIES);
export const IDEA_LIST: Listed[] = [...Object.entries(COMPANIES).flatMap(([sector, e]) => listed(e, sector)), ...listed(FUNDS, FUND_SECTOR)];
