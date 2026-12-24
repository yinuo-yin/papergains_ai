// What /api/ideas accepts, which names it offers the model, and what it lets back out.
import { FUND_SECTOR, IDEA_LIST, SECTORS, type Listed } from './_ideaList.js';

export const MAX_CANDIDATES = 20;
export const MAX_IDEAS = 5;
export const MAX_HOLDINGS = 300;
export const MAX_PROFILE = 8000;
const MAX_TEXT = 300;
const PER_THIN_SECTOR = 4;
const THIN_SECTORS = 4;
const BEST_FIT_FUNDS = 3;

export interface IdeaRequest {
  cashPct: number;
  /** 'best', 'funds' or a sector name. */
  sector: string;
  sectors: { sector: string; pct: number }[];
  holdings: { ticker: string; pct: number }[];
  profile?: string;
}

export interface Idea extends Listed { kind: 'company' | 'fund'; why: string; risk: string }

const WEIGHTED = new Set([...SECTORS, FUND_SECTOR, 'Unknown', 'Cash']);
const TICKER = /^[A-Z0-9][A-Z0-9.-]{0,11}$/;
const isPct = (v: unknown) => typeof v === 'number' && v >= 0 && v <= 100;

/** Rebuilds the request field by field, so nothing beyond these can reach the model. */
export function parseIdeaRequest(body: unknown): IdeaRequest | 'bad-request' | 'too-long' {
  const { cashPct, sector, sectors, holdings, profile } = (body ?? {}) as Partial<IdeaRequest>;
  if (!isPct(cashPct) || typeof sector !== 'string' || !['best', 'funds', ...SECTORS].includes(sector)) return 'bad-request';
  if (!Array.isArray(sectors) || !sectors.every(s => WEIGHTED.has(s?.sector) && isPct(s.pct))) return 'bad-request';
  if (!Array.isArray(holdings) || !holdings.every(h => typeof h?.ticker === 'string' && TICKER.test(h.ticker) && isPct(h.pct))) return 'bad-request';
  if (profile !== undefined && typeof profile !== 'string') return 'bad-request';
  if (holdings.length > MAX_HOLDINGS || sectors.length > WEIGHTED.size || (profile?.length ?? 0) > MAX_PROFILE) return 'too-long';
  return {
    cashPct: cashPct!,
    sector,
    sectors: sectors.map(s => ({ sector: s.sector, pct: s.pct })),
    holdings: holdings.map(h => ({ ticker: h.ticker, pct: h.pct })),
    ...(profile && { profile }),
  };
}

/** Share classes of one company: holding one counts as holding the other. */
const TWINS = [['GOOG', 'GOOGL'], ['BRK.A', 'BRK.B', 'BRKA', 'BRKB'], ['FOX', 'FOXA'], ['NWS', 'NWSA']];

function heldSet(tickers: string[]): Set<string> {
  const held = new Set(tickers.map(t => t.replace('-', '.')));
  for (const twins of TWINS) if (twins.some(t => held.has(t))) twins.forEach(t => held.add(t));
  return held;
}

const rotate = <T>(list: T[], by: number): T[] => list.map((_, i) => list[(i + by) % list.length]);

/** At most MAX_CANDIDATES names not already held. `day` moves the starting point so ideas vary. */
export function pickCandidates({ sector, sectors, holdings }: IdeaRequest, day: number): Listed[] {
  const held = heldSet(holdings.map(h => h.ticker));
  const take = (name: string, count: number) =>
    rotate(IDEA_LIST.filter(c => c.sector === name && !held.has(c.ticker)), day * count).slice(0, count);
  if (sector === 'funds') return take(FUND_SECTOR, MAX_CANDIDATES);
  if (sector !== 'best') return take(sector, MAX_CANDIDATES);
  const weight = (name: string) => sectors.find(s => s.sector === name)?.pct ?? 0;
  const thinnest = rotate(SECTORS, day).sort((a, b) => weight(a) - weight(b)).slice(0, THIN_SECTORS);
  return [...thinnest.flatMap(name => take(name, PER_THIN_SECTOR)), ...take(FUND_SECTOR, BEST_FIT_FUNDS)];
}

/** Names with digits in them; they are not figures. */
const NUMBERED_NAMES = /\b(?:S&P (?:[456]00|100)|Russell [123]000|Nasdaq[- ]100|FTSE 100|Phillips 66|Microsoft 365|3M|[345]G|401\(k\))(?!\w|[.,]\d)/g;

const NUMBERED_NAMES_ZH = /(?:标普|纳斯达克|纳指|罗素) ?(?:[456]00|100|[123]000)(?![\d]|[.,]\d)/g;

// Figures written out in Chinese, such as 三成 or 千亿美元. "一成不变" and "两成为" are not figures.
const FIGURES_ZH = /百分之|[百千万]亿|[一二两三四五六七八九十百千万亿几数] ?美元|[二两三四五六七八九]成(?![为长立果熟本员功就])/;

/** The model may not state money, percentages or other figures: it cannot know current ones. */
const usable = (text: unknown): text is string =>
  typeof text === 'string' && text.trim() !== ''
  && !/[$€£¥%\d]|\bpercent/i.test(text.normalize('NFKC').replace(NUMBERED_NAMES, '').replace(NUMBERED_NAMES_ZH, ''))
  && !FIGURES_ZH.test(text);

/** Drops unlisted or repeated tickers and any idea with a figure in its text. */
export function checkIdeas(raw: unknown, candidates: Listed[]): Idea[] {
  const left = new Map(candidates.map(c => [c.ticker, c]));
  const ideas: Idea[] = [];
  for (const pick of Array.isArray(raw) ? raw : []) {
    const { ticker, why, risk } = (pick ?? {}) as { ticker?: string; why?: unknown; risk?: unknown };
    const listed = left.get(ticker ?? '');
    if (!listed || !usable(why) || !usable(risk) || ideas.length === MAX_IDEAS) continue;
    left.delete(listed.ticker);
    ideas.push({ ...listed, kind: listed.sector === FUND_SECTOR ? 'fund' : 'company', why: why.slice(0, MAX_TEXT), risk: risk.slice(0, MAX_TEXT) });
  }
  return ideas;
}
