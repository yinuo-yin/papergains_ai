// What /api/ideas accepts, which names it offers the model, and what it lets back out.
import { FUND_SECTOR, IDEA_LIST, SECTORS, type Listed } from './_ideaList.js';
import type { Metrics } from './_metrics.js';
import { scoreSector, type Scorecard } from './_score.js';

export const MAX_CANDIDATES = 20;
export const MAX_IDEAS = 5;
export const MAX_HOLDINGS = 300;
export const MAX_PROFILE = 8000;
const MAX_TEXT = 600;

/** Ends long text at its last full sentence (or word) within MAX_TEXT, so a card never stops mid-word. */
export function clip(text: string): string {
  const t = text.trim();
  if (t.length <= MAX_TEXT) return t;
  const cut = t.slice(0, MAX_TEXT);
  const end = Math.max(...['. ', '! ', '? ', '。', '！', '？'].map(m => cut.lastIndexOf(m)));
  if (end > MAX_TEXT / 3) return cut.slice(0, end + 1).trim();
  const space = cut.lastIndexOf(' ');
  return `${(space > MAX_TEXT / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}
const PER_THIN_SECTOR = 4;
const THIN_SECTORS = 4;
/** Only two are scored, to stay within Finnhub's limit. */
const SCORED_THIN_SECTORS = 2;
const TOP_IN_SECTOR = 8;
const BEST_FIT_FUNDS = 3;
/** The words for the four steps, as the model sees them. */
const STEP_WORDS = ['weak', 'fair', 'good', 'strong'];

export interface IdeaRequest {
  cashPct: number;
  /** 'best', 'funds' or a sector name. */
  sector: string;
  sectors: { sector: string; pct: number }[];
  holdings: { ticker: string; pct: number }[];
  profile?: string;
}

export type Candidate = Listed & { scorecard?: Scorecard };

export interface Idea extends Candidate {
  kind: 'company' | 'fund';
  why: string;
  risk: string;
  /** What could go wrong, from the second call. Shown in place of `risk`. */
  concern?: string;
  /** The same text in Simplified Chinese, shown when the app is in Chinese. Missing in sets saved before v5.1.0. */
  zh?: { why: string; risk: string; concern?: string };
}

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

const take = (name: string, count: number, held: Set<string>, day: number) =>
  rotate(IDEA_LIST.filter(c => c.sector === name && !held.has(c.ticker)), day * count).slice(0, count);

function thinnestSectors(sectors: IdeaRequest['sectors'], day: number, count: number): string[] {
  const weight = (name: string) => sectors.find(s => s.sector === name)?.pct ?? 0;
  return rotate(SECTORS, day).sort((a, b) => weight(a) - weight(b)).slice(0, count);
}

/** At most MAX_CANDIDATES names not already held, without figures. `day` moves the starting point so ideas vary. */
export function pickCandidates({ sector, sectors, holdings }: IdeaRequest, day: number): Listed[] {
  const held = heldSet(holdings.map(h => h.ticker));
  if (sector === 'funds') return take(FUND_SECTOR, MAX_CANDIDATES, held, day);
  if (sector !== 'best') return take(sector, MAX_CANDIDATES, held, day);
  return [
    ...thinnestSectors(sectors, day, THIN_SECTORS).flatMap(name => take(name, PER_THIN_SECTOR, held, day)),
    ...take(FUND_SECTOR, BEST_FIT_FUNDS, held, day),
  ];
}

const scoredSectors = ({ sector, sectors }: IdeaRequest, day: number) =>
  sector === 'funds' ? [] : sector === 'best' ? thinnestSectors(sectors, day, SCORED_THIN_SECTORS) : [sector];

/** The companies whose figures are needed: every peer in the scored sectors, held or not. */
export function peerTickers(request: IdeaRequest, day: number): string[] {
  const names = scoredSectors(request, day);
  return IDEA_LIST.filter(c => names.includes(c.sector)).map(c => c.ticker);
}

/** The best scored names not held. With no sector scored, the same candidates as without figures. */
export function shortlist(request: IdeaRequest, day: number, metrics: Map<string, Metrics>): Candidate[] {
  const held = heldSet(request.holdings.map(h => h.ticker));
  const best = request.sector === 'best';
  const count = best ? PER_THIN_SECTOR : TOP_IN_SECTOR;
  const sectors = scoredSectors(request, day).map(name => {
    const peers = IDEA_LIST.filter(c => c.sector === name);
    const cards = scoreSector(name, new Map(peers.flatMap(c => (metrics.has(c.ticker) ? [[c.ticker, metrics.get(c.ticker)!]] : []))));
    const top: Candidate[] = rotate(peers, day)
      .flatMap(c => (cards.has(c.ticker) && !held.has(c.ticker) ? [{ ...c, scorecard: cards.get(c.ticker)! }] : []))
      .sort((a, b) => b.scorecard.score - a.scorecard.score)
      .slice(0, count);
    // Too short a list can leave no ideas, so unscored names make it up.
    const listed = new Set([...held, ...top.map(c => c.ticker)]);
    const fill = top.length ? Math.max(0, PER_THIN_SECTOR - top.length) : count;
    return { name, top, rest: take(name, count, listed, day).slice(0, fill) };
  });
  if (sectors.every(s => s.top.length === 0)) return pickCandidates(request, day);
  return [
    ...sectors.flatMap(s => [...s.top, ...s.rest]),
    ...(best ? take(FUND_SECTOR, BEST_FIT_FUNDS, held, day) : []),
  ];
}

/** A candidate as the model sees it: public facts only, nothing about the member. */
export function publicFacts({ ticker, name, sector, scorecard }: Candidate) {
  if (!scorecard) return { ticker, name, sector };
  const { grades, figures, loss, negativeEquity } = scorecard;
  return {
    ticker, name, sector,
    grades: Object.fromEntries(Object.entries(grades).map(([g, step]) => [g, step ? STEP_WORDS[step - 1] : 'not graded'])),
    figures,
    ...(loss && { loss }),
    ...(negativeEquity && { negativeEquity }),
  };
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
export function checkIdeas(raw: unknown, candidates: Candidate[]): Idea[] {
  const left = new Map(candidates.map(c => [c.ticker, c]));
  const ideas: Idea[] = [];
  for (const pick of Array.isArray(raw) ? raw : []) {
    const { ticker, why, risk, why_zh, risk_zh } = (pick ?? {}) as { ticker?: string; why?: unknown; risk?: unknown; why_zh?: unknown; risk_zh?: unknown };
    const listed = left.get(ticker ?? '');
    if (!listed || !usable(why) || !usable(risk) || ideas.length === MAX_IDEAS) continue;
    left.delete(listed.ticker);
    const zh = usable(why_zh) && usable(risk_zh) ? { zh: { why: clip(why_zh), risk: clip(risk_zh) } } : {};
    ideas.push({ ...listed, kind: listed.sector === FUND_SECTOR ? 'fund' : 'company', why: clip(why), risk: clip(risk), ...zh });
  }
  return ideas;
}

/** Adds the second call's text to each idea, unless it is missing or has a figure. */
export function addConcerns(ideas: Idea[], raw: unknown): Idea[] {
  const all: { ticker?: unknown; concern?: unknown; concern_zh?: unknown }[] = Array.isArray(raw) ? raw : [];
  return ideas.map(idea => {
    const { concern, concern_zh } = all.find(c => c?.ticker === idea.ticker) ?? {};
    if (!usable(concern)) return idea;
    // Both languages or neither, so the two always tell the same story.
    if (idea.zh && !usable(concern_zh)) return idea;
    return { ...idea, concern: clip(concern), ...(idea.zh && { zh: { ...idea.zh, concern: clip(concern_zh as string) } }) };
  });
}
