import type { PortfolioSnapshot, UserProfile, WatchItem, HoldingBucket, TickerEarnings } from '../types';
import {
  daysBetween, formatHour, formatEps, formatRevenue, formatPct,
  beatRecord, averageSurprise, analystTotal, consensusScore, consensusLabel,
} from './earnings';
import { getLanguage } from '../i18n';
import { answerIn } from '../../api/_language';

export const RULES = `You are my portfolio sparring partner. Rules:
1. Never invent numbers. Take my portfolio's numbers only from the snapshot, and market numbers only from the snapshot or from the look_up tool if you have it. You may use general knowledge about companies, but say it is general knowledge and may be dated.
2. Be pragmatic, direct, and concise — with rationale. Steady-leaning.
3. When asked what to do, give a clear lean (hold, trim, add, or wait) with the reasons and the main risk. I make the final call; this is not financial advice.`;

export function formatProfile(profile: UserProfile, accounts: string[]): string {
  const lines: string[] = [];

  if (profile.global) {
    const g = profile.global;
    lines.push('Global (cross-account):');
    if (g.goal)  lines.push(`  Goal & horizon: ${g.goal}`);
    if (g.style) lines.push(`  Style & risk: ${g.style}`);
    if (g.rules) lines.push(`  Rules & limits: ${g.rules}`);
    if (g.other) lines.push(`  Other: ${g.other}`);
  }

  for (const acct of accounts) {
    const a = profile.accounts[acct];
    if (!a || (!a.goal && !a.rules && !a.other)) continue;
    lines.push(`\n${acct}:`);
    if (a.goal)  lines.push(`  Goal & horizon: ${a.goal}`);
    if (a.rules) lines.push(`  Rules & limits: ${a.rules}`);
    if (a.other) lines.push(`  Other: ${a.other}`);
  }

  return lines.join('\n');
}

/**
 * Assembles the 4-part prompt: Rules → Snapshot → Profile → Question.
 * Pure function — no side effects. Shared by clipboard delivery and
 * any future built-in chat upgrade.
 */
export function buildPrompt(
  snapshot: PortfolioSnapshot,
  profile: UserProfile,
  question: string,
  accounts: string[],
  dryPowder: Record<string, number> | null = null,
  watchItems: WatchItem[] = [],
  buckets: Record<string, HoldingBucket> = {},
  earnings: Record<string, TickerEarnings> = {},
): string {
  const snapshotObj = {
    asOf:            snapshot.asOf,
    totalValue:      snapshot.totalValue,
    dayPnL:          snapshot.dayPnL,
    investedCost:    snapshot.investedCost,
    investedPnL:     snapshot.investedPnL,
    investedPnLPct:  snapshot.investedPnLPct,
    investedWithoutCost: snapshot.investedWithoutCost,
    positions: snapshot.positions.map(p => ({
      ticker:       p.ticker,
      assetType:    p.assetType,
      marketValue:  p.marketValue,
      weightPct:    p.weightPct,
      totalGainLoss:p.totalGainLoss,
      gainLossPct:  p.gainLossPct,
      dayGainLoss:  p.dayGainLoss,
    })),
    sectorWeights:      snapshot.sectorWeights,
    concentrationFlags: snapshot.concentrationFlags,
    accounts:           snapshot.accounts,
  };

  const profileText = formatProfile(profile, accounts);
  const hasProfile = profileText.trim().length > 0;

  const parts = [
    `--- RULES ---\n${RULES}`,
    `--- PORTFOLIO SNAPSHOT (as of ${snapshot.asOf}, all numbers pre-computed) ---\n${JSON.stringify(snapshotObj, null, 2)}`,
    dryPowder !== null && Object.keys(dryPowder).length > 0
      ? `--- AVAILABLE CAPITAL (dry powder — NOT included in the snapshot above) ---\nCash I'm willing to deploy per account:\n${
          Object.entries(dryPowder)
            .map(([acct, amt]) => `  ${acct}: $${amt.toLocaleString('en-US', { maximumFractionDigits: 0 })}`)
            .join('\n')
        }\nFactor these into any "what should I add?" suggestions.`
      : null,
    hasProfile ? `--- MY INVESTMENT PROFILE ---\n${profileText}` : null,
    buildWatchlistSection(snapshot, watchItems, buckets),
    buildEarningsSection(snapshot, earnings),
    `--- MY QUESTION ---\n${question}`,
    answerIn(getLanguage()),
  ].filter(Boolean);

  return parts.join('\n\n');
}

function buildWatchlistSection(
  snapshot: PortfolioSnapshot,
  watchItems: WatchItem[],
  buckets: Record<string, HoldingBucket>,
): string | null {
  const LABELS: Record<HoldingBucket | 'add-watch', string> = {
    'add-watch': 'Watching to buy (not yet in portfolio)',
    'add':       'Want to add more',
    'dip-buy':   'Would buy on a dip',
    'hold':      'Holding steady',
    'exit-watch':'Considering selling',
  };

  const lines: string[] = [];

  if (watchItems.length > 0) {
    lines.push(`${LABELS['add-watch']}:`);
    watchItems.forEach(w => lines.push(`  ${w.ticker}`));
  }

  const holdingBuckets: HoldingBucket[] = ['add', 'dip-buy', 'hold', 'exit-watch'];
  for (const bucket of holdingBuckets) {
    const tickers = Object.entries(buckets)
      .filter(([, b]) => b === bucket)
      .map(([t]) => t);
    if (tickers.length === 0) continue;
    lines.push(`${LABELS[bucket]}:`);
    tickers.forEach(t => {
      const pos = snapshot.positions.find(p => p.ticker === t);
      const detail = pos
        ? ` (${pos.weightPct.toFixed(1)}% of portfolio${pos.totalGainLoss != null ? `, ${pos.totalGainLoss >= 0 ? '+' : ''}$${Math.round(pos.totalGainLoss).toLocaleString()} total gain/loss` : ''})`
        : '';
      lines.push(`  ${t}${detail}`);
    });
  }

  if (lines.length === 0) return null;
  return `--- DECISION BOARD ---\n${lines.join('\n')}`;
}

/**
 * Earnings & consensus for held stocks, and for `watched` ones when given. Every number is computed here, not by the LLM.
 * Days-until is measured from the snapshot date. Omitted when there is no earnings data.
 */
export function buildEarningsSection(
  snapshot: PortfolioSnapshot,
  earnings: Record<string, TickerEarnings>,
  watched: string[] = [],
): string | null {
  const held = new Set(snapshot.positions.map(p => p.ticker.toUpperCase()));
  const wanted = new Set([...held, ...watched]);
  const tickers = Object.keys(earnings).filter(t => wanted.has(t)).sort((a, b) => {
    const da = earnings[a].next?.date ?? '9999';
    const db = earnings[b].next?.date ?? '9999';
    return da.localeCompare(db) || a.localeCompare(b);
  });
  if (tickers.length === 0) return null;

  const lines: string[] = [];
  for (const t of tickers) {
    const e = earnings[t];
    const parts: string[] = [];

    if (e.next) {
      const days = daysBetween(snapshot.asOf, e.next.date);
      parts.push(`next report ${e.next.date} (${formatHour(e.next.hour)}, in ${days} days)`);
      if (e.next.epsEstimate != null || e.next.revenueEstimate != null) {
        parts.push(`consensus EPS ${formatEps(e.next.epsEstimate)}, revenue ${formatRevenue(e.next.revenueEstimate)}`);
      }
    } else {
      parts.push('next report not scheduled yet');
    }

    const rec = beatRecord(e.history);
    if (rec.total > 0) {
      const surprises = e.history.slice(-4).map(q => `Q${q.quarter} ${q.year} ${formatPct(q.surprisePct)}`).join(', ');
      parts.push(`last ${rec.total} quarters: ${rec.beats} beats, ${rec.misses} misses (EPS surprise ${surprises}; avg ${formatPct(averageSurprise(e.history))})`);
    }

    const a = e.analyst[0];
    if (a && analystTotal(a) > 0) {
      const score = consensusScore(a);
      parts.push(
        `analysts (${a.period.slice(0, 7)}): ${a.strongBuy} strong buy, ${a.buy} buy, ${a.hold} hold, ${a.sell} sell, ${a.strongSell} strong sell` +
        ` → ${consensusLabel(score)} (${score!.toFixed(2)} on 1–5 scale)`,
      );
    }

    lines.push(`${t}${held.has(t) ? '' : ' (watching)'}: ${parts.join('; ')}`);
  }

  return `--- EARNINGS & ANALYST CONSENSUS (Finnhub, pre-computed) ---\n${lines.join('\n')}`;
}
