import { describe, expect, it } from 'vitest';
import type { Trade } from '../src/core/types.ts';
import { regime } from '../src/core/regime.ts';
import { checkTrade, missing, monthCheck, twins } from '../src/core/integrity.ts';
import { netPts } from '../src/core/exits.ts';
import { atEntry, cells, estimate, join, marks, parseFlow } from '../src/core/flow.ts';
import { edgeReport, groups, recovery, streaks, trial, valueOf } from '../src/core/edge.ts';
import { buildFields } from '../src/core/fields.ts';
import { addDays, MIN, isTradingDay } from '../src/core/time.ts';
import { INS, PV, at, ex, mk, trade } from './h.ts';
import { core } from '../src/core/trades.ts';
const D = '2027-03-02', o = at(D, '09:30');
describe('market regime', () => {
  it('names a straight move, a tight zigzag and a stretched entry', () => {
    const up = mk(o, 60, i => 100 + i), chop = mk(o, 60, i => 100 + (i % 2) * 2); expect(regime(up, 159)!.er).toBeCloseTo(1); expect(regime(chop, 101)!.regime).toBe('Choppy');
    const slow = mk(o, 60, i => 100 + i * .3 , 2); expect(regime(slow, slow.at(-1)!.c)!.regime).toBe('Trending'); expect(regime(slow, slow.at(-1)!.c + 40)!.regime).toBe('Overextended'); });
  it('needs enough candles', () => expect(regime(mk(o, 10, i => i + 1), 5)).toBeNull());
});
describe('data integrity', () => {
  it('knows the active quarterly contract', () => { expect(monthCheck('MNQH27', 'MNQ', '2027-02-10')!.ok).toBe(true); expect(monthCheck('MNQZ26', 'MNQ', '2027-02-10')).toMatchObject({ ok: false, expired: true }); expect(monthCheck('MNQM27', 'MNQ', '2027-01-10')!.ok).toBe(false); expect(monthCheck('MNQZ26', 'MNQ', '2026-12-14')!.ok).toBe(true); expect(monthCheck('MNQH27', 'MNQ', '2026-12-14')!.ok).toBe(true); });
  const mkT = (price: number): { t: Trade; parts: any[] } => { const parts = [ex(1, 1, price, o + 40 * MIN + 5000, { commission_u: 5e5 }), ex(-1, 1, price, o + 45 * MIN + 5000, { commission_u: 5e5 })].map(e => ({ exec: e, qty_u: 1e6 })), t = { ...trade(D, '10:10', 0), ...core(parts, PV.NQ), source: 'csv' } as Trade; return { t, parts }; }, bars = mk(o, 120, () => 100);
  it('accepts a matching trade and finds fills outside the candle', () => { const a = mkT(100), inst = INS.get('NQ')!; expect(checkTrade({ ...a, bars, inst, twins: new Set() })).toEqual([]); const b = mkT(140); expect(checkTrade({ ...b, bars, inst, twins: new Set() }).map(x => [x.kind, x.level])).toContainEqual(['fills', 'error']); });
  it('finds missing candles and missing costs', () => { const a = mkT(100), inst = INS.get('NQ')!; expect(missing(bars.filter((_, i) => i < 20 || i > 30), a.t).n).toBe(11); expect(checkTrade({ ...a, bars: [], inst, twins: new Set() })[0]).toMatchObject({ kind: 'candles', level: 'error' }); const free = a.parts.map(p => ({ ...p, exec: { ...p.exec, commission_u: 0 } })), t = { ...a.t, ...core(free, PV.NQ) }; expect(checkTrade({ t, parts: free, bars, inst, twins: new Set() })[0]!.fix).toBe('costs'); });
  it('sees the same fill from two sources', () => { const a = ex(1, 1, 100, 5, { source: 'csv', import_id: 'a' }), b = ex(1, 1, 100, 5, { source: 'api', import_id: 'b' }), c = ex(1, 1, 100, 5, { source: 'csv', import_id: 'a' }); expect(twins([a, b]).size).toBe(2); expect(twins([a, c]).size).toBe(0); });
});
it('takes costs and slippage from market exits only', () => { expect(netPts({ pts: 60, ts: 0, why: '', mkt: 0 }, .25, .7)).toBeCloseTo(59.3); expect(netPts({ pts: -20, ts: 0, why: '', mkt: 1 }, .25, .7)).toBeCloseTo(-20.95); expect(netPts({ pts: 20, ts: 0, why: '', mkt: .5 }, .25, .7)).toBeCloseTo(19.175); });
describe('order flow', () => {
  it('uses the side, then the quote, then the tick rule', () => { const c = [...cells([{ ts: 0, p: 10, q: 5, side: 1 }, { ts: 1, p: 10, q: 3, bid: 10, ask: 11 }, { ts: 2, p: 11, q: 2 }, { ts: 3, p: 11, q: 2 }]).values()]; expect(c.find(x => x.price === 10)).toMatchObject({ ask: 5, bid: 3 }); expect(c.find(x => x.price === 11)).toMatchObject({ ask: 4, bid: 0 }); });
  it('finds absorption and ignores what had not closed at the entry', () => { const b = mk(o, 12, () => 100).map((x, i) => i === 10 ? { ...x, o: 99, c: 101, l: 98, h: 101 } : x), f = join(b, b.flatMap((x, i) => [{ ts: x.t, price: 100, ask: 50, bid: i === 10 ? 400 : i % 2 ? 60 : 40 }])); expect(marks(f).find(m => m.kind === 'absorption')).toMatchObject({ i: 10, dir: 1 }); expect(atEntry(f, b[10]!.t + 30000, 1)!.support).toEqual([]); expect(atEntry(f, b[11]!.t, 1)!.support.some(m => m.kind === 'absorption')).toBe(true); });
  it('marks estimates and refuses unclear files', () => { expect(estimate(mk(o, 3, i => i))[0]!.est).toBe(true); expect(() => parseFlow([['foo', 'bar'], ['1', '2']], 'UTC')).toThrow(); expect(parseFlow([['Time', 'Price', 'Size', 'Side'], ['1772000000', '10', '1', 'A'], ['1772000001', '11', '1', 'B']], 'UTC').method).toBe('tick'); expect(parseFlow([['Time', 'Price', 'Size', 'Side'], ['1772000000', '10', '4', 'Sell'], ['1772000001', '11', '1', 'Buy']], 'UTC')).toMatchObject({ method: 'side', errors: 0 }); });
});
describe('edge report', () => {
  const F = new Map(buildFields({ labels: new Map(), accounts: new Map(), strategies: new Map([['a', 'Flag'], ['b', 'Fade']]), be_u: 0, custom: [] } as any).map(f => [f.id, f])), day = (n: number): string => { let d = '2027-01-04'; for (let i = 0; i < n; i++) do d = addDays(d, 1); while (!isTradingDay(d)); return d; };
  const many = (n: number, f: (i: number) => [string, number]): Trade[] => Array.from({ length: n }, (_, i) => { const [s, r] = f(i); return { ...trade(day(i % 60), '10:00', r * 100), id: 'x' + i, strategy_id: s, risk_u: 100e6, r, emo_before: [], ctx: {} } as Trade; });
  it('calls a large clear difference supported and a small sample too early', () => { const big = many(120, i => i % 2 ? ['a', i % 6 === 1 ? -1 : 1.6] : ['b', i % 6 === 0 ? 1 : -1]), g = groups(big, F, valueOf(big, 20)); expect(g.find(x => x.label === 'Flag')!.level).toBe('solid'); const few = many(12, i => i % 2 ? ['a', 1] : ['b', -1]); expect(groups(few, F, valueOf(few, 20)).find(x => x.label === 'Flag')!.level).toBe('early'); });
  it('does not call noise supported', () => { let s = 7; const r = (): number => (s = s * 16807 % 2147483647) / 2147483647, n = many(200, () => [r() < .5 ? 'a' : 'b', r() < .4 ? 1.5 : -1]); expect(groups(n, F, valueOf(n, 20)).filter(x => x.level === 'solid')).toEqual([]); });
  it('always gives three conclusions with sample sizes and puts broken rules first', () => { const ts = many(20, i => i % 2 ? ['a', 1] : ['b', -1]), rep = edgeReport(ts, '2027-01-25', F, 20, [{ name: 'Two trades a day', ids: ['x0', 'x2', 'x4'], days: 3 }], { days: 1, of: 4 })!; expect(rep.keep.title).toBe('Flag'); expect(rep.stop.title).toContain('Two trades a day'); expect(rep.stop.n).toBe(3); expect(rep.test.n).toBeGreaterThan(0); });
  it('counts only trades after the start of a test', () => { const ts = many(20, () => ['a', 1]), last = Math.max(...ts.map(t => t.entry_ts)); expect(trial({ id: '', title: '', f: 'strategy', key: 'Flag', start: last, day: '', target: 20, base: 1, baseN: 20 }, ts, F, 20).n).toBe(0); });
  it('measures against the usual stop when no risk was recorded', () => { const t = { ...trade(D, '10:00', 1), avg_entry_u: 100e6, avg_exit_u: 160e6, r: null } as Trade; expect(valueOf([t], 20).f(t)).toBe(3); });
});
describe('records', () => {
  it('finds the longest disciplined streak', () => { const d = [100, 100, 50, 100, null, 100, 100].map((score, i) => ({ day: 'd' + i, trades: [], score })); expect(streaks(d)).toEqual({ best: { n: 3, from: 'd3', to: 'd6' }, now: 3 }); });
  it('counts only drawdowns that were earned back', () => { const l = [2, -1, -1, 3, -2].map((r, i) => ({ ...trade(addDays('2027-03-01', i), '10:00', r), r })); expect(recovery(l, t => t.r)!.depth).toBe(2); });
});
