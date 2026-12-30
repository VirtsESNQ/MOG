import { describe, expect, it } from 'vitest';
import { aggregate, clean, gaps, rthCoverage } from '../src/core/bars.ts';
import { MIN, NY, holiday, offset, prevTradingDay, rthClose, tradingDate, zoned, hhmm } from '../src/core/time.ts';
import * as L from '../src/core/levels.ts';
import { DEFS, atr, ema, run, rsi, smma } from '../src/core/indicators.ts';
import { context, known } from '../src/core/context.ts';
import { excursion, simulate } from '../src/core/exits.ts';
import { at, mk } from './h.ts';
const D = '2026-03-10', wave = (i: number) => 20000 + 40 * Math.sin(i / 37) + 15 * Math.sin(i / 5);
const week = ['2026-03-05', '2026-03-06', '2026-03-09', '2026-03-10'].flatMap((d, k) => mk(zoned(new Date(Date.parse(d) - 864e5).toISOString().slice(0, 10), '18:00', NY), 23 * 60, i => wave(i + k * 900)));
describe('sessions', () => {
  it('finds the overnight range and excludes 09:30', () => { const b = [...mk(at('2026-03-09', '18:00'), 930, () => 100), { t: at(D, '09:30'), o: 500, h: 900, l: 1, c: 500, v: 1 }]; b[100]!.h = 150; b[200]!.l = 50; const o = L.overnight(b, D)!; expect([o.h, o.l, o.n]).toEqual([150, 50, 930]); });
  it('starts Monday overnight on Sunday and uses Friday as the previous day', () => { expect(prevTradingDay('2026-03-09')).toBe('2026-03-06'); expect(L.previous(week, '2026-03-09')!.day).toBe('2026-03-06'); expect(tradingDate(at('2026-03-08', '18:30'))).toBe('2026-03-09'); });
  it('skips holidays and knows early closes', () => { expect(prevTradingDay('2026-11-27')).toBe('2026-11-25'); expect(rthClose('2026-11-27')).toBe('13:00'); expect(holiday('2026-04-03')).toBe('Good Friday'); });
  it('returns nothing rather than an older session when the previous day is missing', () => { expect(L.previous(week.filter(b => tradingDate(b.t) !== '2026-03-09'), D)).toBeNull(); });
  it('uses exactly five candles for the opening range', () => { const b = mk(at(D, '09:29'), 10, i => 100 + i, 0), o = L.openingRange(b, D)!; expect(o.n).toBe(5); expect([o.l, o.h]).toEqual([101, 106]); expect(o.complete).toBe(true); });
  it('develops the opening range without the future', () => { const b = mk(at(D, '09:30'), 10, i => 100 + i, 0), o = L.openingRange(b.slice(0, 2), D)!; expect(o.h).toBe(102); expect(o.complete).toBe(false); });
  it('handles the weeks when New York and Berlin are five hours apart', () => { expect(offset(at('2026-03-10', '12:00'), 'Europe/Berlin') - offset(at('2026-03-10', '12:00'), NY)).toBe(5 * 36e5); expect(hhmm(at('2026-03-10', '09:30'), 'Europe/Berlin')).toBe('14:30'); expect(hhmm(at('2026-04-10', '09:30'), 'Europe/Berlin')).toBe('15:30'); expect(at('2026-03-09', '09:30') - at('2026-03-06', '09:30')).toBe(71 * 36e5); });
});
describe('indicators', () => {
  const v = Array.from({ length: 700 }, (_, i) => wave(i));
  it('matches EMA 9 and 21 written out from the definition', () => { for (const n of [9, 21]) { let e = v.slice(0, n).reduce((a, b) => a + b) / n; const r = ema(v, n); expect(r[n - 2]).toBeNull(); expect(r[n - 1]).toBeCloseTo(e, 9); for (let i = n; i < v.length; i++) { e = v[i]! * (2 / (n + 1)) + e * (1 - 2 / (n + 1)); } expect(r.at(-1)).toBeCloseTo(e, 8); } });
  it('matches SMMA 200 and differs from SMA', () => { let e = v.slice(0, 200).reduce((a, b) => a + b) / 200; for (let i = 200; i < v.length; i++) e = (e * 199 + v[i]!) / 200; const r = smma(v, 200); expect(r[198]).toBeNull(); expect(r.at(-1)).toBeCloseTo(e, 8); expect(Math.abs(r.at(-1)! - v.slice(-200).reduce((a, b) => a + b) / 200)).toBeGreaterThan(.01); });
  it('matches Wilder RSI reference values', () => { const c = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.10, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28, 46.00]; const r = rsi(c, 14); expect(r[13]).toBeNull(); expect(r[14]).toBeCloseTo(70.46, 1); expect(r[15]).toBeCloseTo(66.25, 1); });
  it('matches pivot formulas', () => { const p = L.pivots(100, 110, 90, 105); const P = 305 / 3; expect(p.P).toBeCloseTo(P); expect(p.R1).toBeCloseTo(2 * P - 90); expect(p.S1).toBeCloseTo(2 * P - 110); expect(p.R2).toBeCloseTo(P + 20); expect(p.S2).toBeCloseTo(P - 20); expect(p.R3).toBeCloseTo(2 * P + 110 - 180); expect(p.S3).toBeCloseTo(2 * P - 220 + 90); expect(L.pivots(100, 110, 90, 105, 'camarilla').R3).toBeCloseTo(110.5); expect(L.pivots(100, 110, 90, 105, 'demark').P).toBeCloseTo(103.75); });
  it('reports insufficient warm-up', () => { const b = week.slice(0, 120); expect(run({ uid: '1', id: 'smma', p: {} }, b, b, 1).warn).toMatch(/200/); });
  it('never uses later candles, for every indicator', () => { const cut = 3000, a = week.slice(0, cut); for (const d of DEFS.filter(d => d.cat !== 'Price levels' && d.id !== 'avwap')) { const x = run({ uid: '', id: d.id, p: {} }, week, week, 1).plots!, y = run({ uid: '', id: d.id, p: {} }, a, a, 1).plots!; y.forEach((p, i) => { const q = x[i]!.v[cut - 1]; if (p.v[cut - 1] == null) expect(q).toBeNull(); else expect(q).toBeCloseTo(p.v[cut - 1]!, 8); }); } });
  it('shows a higher-timeframe value only after that candle closed', () => { const o = run({ uid: '', id: 'ema', p: { length: 3, calcTf: 5 } }, week, week, 1).plots![0]!.v, h = aggregate(week, 5), e = ema(h.map(x => x.c), 3), k = 400, i = week.findIndex(b => b.t === h[k]!.t); expect(o[i + 3]).toBeCloseTo(e[k - 1]!, 9); expect(o[i + 4]).toBeCloseTo(e[k]!, 9); });
  it('ATR of constant ranges is that range', () => { expect(atr(mk(0, 50, () => 100, 2), 14).at(-1)).toBeCloseTo(4); });
});
describe('bars', () => {
  it('aggregates five minutes', () => { const b = mk(at(D, '09:30'), 10, i => 100 + i), h = aggregate(b, 5); expect(h).toHaveLength(2); expect(h[0]).toEqual({ t: at(D, '09:30'), o: 100, h: 106, l: 99, c: 105, v: b.slice(0, 5).reduce((s, x) => s + x.v, 0) }); });
  it('aligns four-hour and daily candles to 18:00 New York', () => { expect(hhmm(aggregate(week, 240)[0]!.t, NY)).toBe('18:00'); expect(aggregate(week, 1440)).toHaveLength(4); });
  it('finds missing minutes and duplicates', () => { const b = mk(at(D, '09:30'), 20, () => 100), c = clean([...b, b[3]!, { ...b[4]!, h: 1 }]); expect(c.duplicates).toBe(1); expect(c.issues).toHaveLength(1); expect(gaps(b.filter((_, i) => i !== 7 && i !== 8))).toEqual([{ from: b[7]!.t, to: b[9]!.t, missing: 2 }]); expect(rthCoverage(b, D)).toBeCloseTo(20 / 390); });
});
describe('no look-ahead', () => {
  it('uses candles through 09:36 for a 09:37:24 entry', () => { const k = known(week, at(D, '09:37:24')); expect(hhmm(k.at(-1)!.t, NY)).toBe('09:36'); });
  it('context is identical whatever happens later', () => { const ts = at(D, '09:37:24'), a = context(week, ts, 20010, 1, .25), z = context(week.map(b => b.t >= at(D, '09:37') ? { ...b, h: 99999, l: 1, c: 5 } : b), ts, 20010, 1, .25); expect(a.quality).not.toBe('missing'); expect(z.data).toEqual(a.data); expect(a.asOf).toBe(at(D, '09:37')); });
  it('context distances use the entry price', () => { const ts = at(D, '09:37:24'), a = context(week, ts, 20010, 1, .25); expect(a.data.d_onh).toBeCloseTo(20010 - L.overnight(week, D)!.h); });
  it('a replay slice builds a partial five-minute candle', () => { const s = week.slice(0, week.findIndex(b => b.t === at(D, '09:37'))), h = aggregate(s, 5).at(-1)!, two = s.slice(-2); expect(h.t).toBe(at(D, '09:35')); expect(h.h).toBe(Math.max(...two.map(b => b.h))); expect(h.c).toBe(two[1]!.c); });
});
describe('excursions and exits', () => {
  const s = at(D, '10:00'), b = [[100, 105, 95, 100], [100, 110, 98, 108], [108, 131, 79, 120], [120, 121, 119, 120]].map(([o, h, l, c], i) => ({ t: s + i * MIN, o: o!, h: h!, l: l!, c: c!, v: 1 }));
  it('treats the edge candles as bounds', () => { const e = excursion(b, 1, 100, s + 30000, s + 2 * MIN + 30000, [{ p: 100, ts: s + 30000 }, { p: 118, ts: s + 2 * MIN + 30000 }])!; expect([e.mfe, e.mae]).toEqual([18, 2]); expect([e.mfeMax, e.maeMax]).toEqual([31, 21]); expect(e.exact).toBe(false); });
  it('flags a candle that touches stop and target', () => { const r = simulate({ bars: b, dir: 1, entry: 100, ts: s, stop: 20, rule: { kind: 'fixed', target: 1.5 } })!; expect(r.ambiguous).toBe(true); expect([r.cons.pts, r.opt.pts]).toEqual([-20, 30]); });
  it('returns nothing without data to the end', () => { expect(simulate({ bars: b.slice(0, 2), dir: 1, entry: 100, ts: s, stop: 50, rule: { kind: 'fixed', target: 5 } })).toBeNull(); });
  it('exits at the session close', () => { const x = mk(s, 360, () => 100, 1); expect(simulate({ bars: x, dir: 1, entry: 100, ts: s, stop: 50, rule: { kind: 'close' } })).toMatchObject({ ambiguous: false, cons: { pts: 0, why: 'session close' } }); });
});
