import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { buildChatRequest, buddyErrorMessage } from '../engine/buddyChat';
import { describeAccountRemoval, describeImport, describeRemoval, describeTrade } from '../engine/activity';
import { parseEpsHistory } from '../engine/earnings';
import type { Health } from '../engine/health';
import { mixLine } from '../engine/ideas';
import { parseMetrics, snapshotGroups } from '../engine/snapshot';
import { standoutPoints } from '../engine/standout';
import { earningsVerdict } from '../engine/verdict';
import { setLanguage, t } from '.';

// English wording is checked beside each engine; here the Chinese sentences, and counts of none, one and several.

const verdict = (actual: number | null, estimate: number) =>
  earningsVerdict(parseEpsHistory([{ actual, estimate, period: '2026-09-30', quarter: 3, year: 2026 }]))!;

const calm: Health = { largest: null, topFive: null, sector: null, sectorWeights: [], overlaps: [] };
const overlap = (ticker: string) => ({ ticker, accounts: ['A', 'B'], pct: 5 });
const points = (health: Partial<Health>, cash = 0) => standoutPoints({ ...calm, ...health }, {}, '2026-12-23', cash).map(p => p.text);

describe('Chinese sentences', () => {
  beforeEach(() => setLanguage('zh'));
  afterEach(() => setLanguage('en'));

  it('words each kind of earnings result', () => {
    expect(verdict(null, 1).short).toBe('暂无数据');
    expect(verdict(1, 1).detail).toBe('与预期完全一致。基本符合预期，没什么可解读的。');
    expect(verdict(1.1, 1)).toMatchObject({ short: '超预期 10%', notable: true });
    expect(verdict(1.1, 1).detail).toBe('每股收益超出预期，相差 $0.10（10%）。值得关注：相差 10% 或以上算很大。');
    expect(verdict(-1.2, -1).short).toBe('亏损比预期多 20%');
    expect(verdict(0.09, 0.05).detail).toBe('超预期 （每股 4 美分）。预期值太小，用百分比会误导人。');
  });

  it('words the company snapshot', () => {
    const figures = snapshotGroups(parseMetrics({ metric: { peTTM: 20, netProfitMarginTTM: -5, epsTTM: 1 } })).flatMap(g => g.figures);
    const by = (label: string) => figures.find(f => f.label === label)!;
    expect(by('市盈率').explain).toBe('股价是过去一年每股收益的 20.0 倍。');
    expect(by('净利率').explain).toBe('每 1 美元营收，扣除全部成本、利息和税款后亏损约 5 美分。');
    expect(by('市销率').explain).toBe('该公司未披露此数据。');
  });

  it('words what stands out, with none, one and several', () => {
    expect(points({})).toEqual([]);
    expect(points({}, 12)).toEqual(['你有 12.0% 是现金']);
    expect(points({ topFive: { pct: 80, count: 1, flagged: true } })[0]).toContain('你唯一持有的公司占 80.0%');
    expect(points({ topFive: { pct: 80, count: 5, flagged: true } })[0]).toContain('你最大的 5 家公司合计占 80.0%');
    expect(points({ sector: { largest: { name: 'Utilities', pct: 50 }, over: [{ name: 'Utilities', pct: 50 }] } })[0]).toContain('公用事业行业');
    expect(points({ overlaps: [overlap('KO')] })[0]).not.toContain('另有');
    expect(points({ overlaps: [overlap('KO'), overlap('PG')] })[0]).toContain('另有 1 个');
  });

  it('words the mix line with the sector in Chinese', () => {
    expect(mixLine({ label: 'Utilities', before: 0, after: 4 })).toBe('把所选现金投到这里，公用事业占投资组合的比例会从 0% 变为 4%。');
    expect(mixLine({ label: 'Funds', before: 10, after: 10 })).toContain('不会改变基金的占比');
    expect(mixLine({ label: 'Funds', before: 10, after: 20 }, true)).toContain('占此账户的比例');
  });

  it('writes new activity in Chinese', () => {
    expect(describeTrade('aapl', -2, 190, 'Roth')).toBe('在 Roth 卖出 2 股 AAPL，价格 $190.00');
    expect(describeRemoval('KO', null)).toBe('从全部账户中删除了 KO');
    expect(describeAccountRemoval('Roth', 0)).toBe('删除了账户 Roth（0 项持仓）');
    expect(describeImport([{ account: 'Roth', diff: { added: 0, soldOut: 0, changed: 0 } }])).toBe('导入 Roth：无变化');
    expect(describeImport([{ account: 'Roth', diff: { added: 1, soldOut: 0, changed: 3 } }])).toBe('导入 Roth：新增 1 项，变动 3 项');
  });

  it('sends the language code and words errors in Chinese', () => {
    expect(buildChatRequest('', [], 'q').language).toBe('zh');
    expect(buddyErrorMessage('rate-limited', 60)).toBe(t().buddy.resting(1));
    expect(buddyErrorMessage('rate-limited', 60)).toContain('1 分钟');
  });
});

describe('English counts', () => {
  it('handles none, one and several', () => {
    expect([0, 1, 2].map(n => describeAccountRemoval('Roth', n))).toEqual([
      'Removed account Roth (0 holdings)', 'Removed account Roth (1 holding)', 'Removed account Roth (2 holdings)',
    ]);
    expect([0, 1, 2].map(n => t().recent.entries(n))).toEqual(['0 entries', '1 entry', '2 entries']);
  });
});
