import type { Bar } from './types.ts';
import { lower } from './bars.ts';
import { MIN, NY, rthClose, tradingDate, zoned } from './time.ts';
import { atr, ema } from './indicators.ts';
export type Excursion = { mae: number; mfe: number; maeMax: number; mfeMax: number; maeTs: number; mfeTs: number; exact: boolean };
/** Excursions in points. The edge candles also contain prices from outside the holding period, so they only widen the upper bound. */
export function excursion(b: Bar[], dir: 1 | -1, entry: number, inTs: number, outTs: number, fills: { p: number; ts: number }[]): Excursion | null {
  const i = lower(b, inTs - MIN + 1), j = lower(b, outTs + 1); if (j <= i || b[i]!.t > inTs) return null; if (j - i < (Math.floor(outTs / MIN) - Math.floor(inTs / MIN) + 1) * .9) return null;
  const r: Excursion = { mae: 0, mfe: 0, maeMax: 0, mfeMax: 0, maeTs: inTs, mfeTs: inTs, exact: true };
  const see = (x: number, t: number, sure: boolean): void => { const g = (x - entry) * dir; if (sure) { if (g > r.mfe) { r.mfe = g; r.mfeTs = t; } if (-g > r.mae) { r.mae = -g; r.maeTs = t; } } r.mfeMax = Math.max(r.mfeMax, g); r.maeMax = Math.max(r.maeMax, -g); };
  for (const f of fills) see(f.p, f.ts, true);
  for (let k = i; k < j; k++) { const x = b[k]!, inner = x.t >= inTs && x.t + MIN <= outTs; see(x.h, x.t, inner); see(x.l, x.t, inner); }
  r.exact = r.mae === r.maeMax && r.mfe === r.mfeMax; return r;
}
export const postExit = (b: Bar[], dir: number, exit: number, ts: number): Record<number, number | null> => Object.fromEntries([1, 3, 5, 10, 15, 30, 60].map(m => { const t = Math.floor(ts / MIN) * MIN + m * MIN, k = lower(b, t); return [m, b[k]?.t === t ? (b[k]!.c - exit) * dir : null]; }));
export type Rule = { kind: 'fixed' | 'be' | 'partial' | 'trail' | 'ema' | 'atr' | 'time' | 'close'; target?: number | null; at?: number; dist?: number; len?: number; mult?: number; minutes?: number };
export type SimIn = { bars: Bar[]; dir: 1 | -1; entry: number; ts: number; stop: number; rule: Rule };
/** mkt is the share of the position that left at market. Targets are resting limit orders and do not slip. */
export type Hyp = { pts: number; ts: number; why: string; mkt: number };
/** Points left after costs: slippage on every market exit and the round-turn commission, both in points. */
export const netPts = (h: Hyp, slip: number, cost: number): number => h.pts - slip * h.mkt - cost;
function walk(s: SimIn, cons: boolean, ind: (number | null)[] | null): Hyp | null {
  const { bars: b, dir, entry, rule: u } = s, R = s.stop, end = zoned(tradingDate(s.ts), rthClose(tradingDate(s.ts)), NY), stopAt = (d: number): number => entry - dir * d;
  let st = stopAt(R), best = entry, open = 1, banked = 0; const tgt = u.target ? entry + dir * u.target * R : null, i0 = lower(b, s.ts - MIN + 1); if (!b[i0] || b[i0]!.t > s.ts || s.ts >= end) return null;
  for (let i = i0; i < b.length; i++) {
    const x = b[i]!; if (x.t >= end) return { pts: banked + open * (b[i - 1]!.c - entry) * dir, ts: b[i - 1]!.t + MIN, why: 'session close', mkt: open };
    if (i > i0 && x.t - b[i - 1]!.t > 5 * MIN) return null;
    const first = i === i0, adv = dir === 1 ? x.l : x.h, fav = dir === 1 ? x.h : x.l, sHit = (st - adv) * dir >= 0, tHit = tgt != null && (fav - tgt) * dir >= 0, gapFill = !first && (st - x.o) * dir > 0 ? x.o : st;
    // Entry candle: pessimistically every adverse touch counts and no favourable one does. Optimistically the reverse.
    const S = sHit && (!first || cons), T = tHit && (!first || !cons), pLv = u.kind === 'partial' ? entry + dir * u.at! * R : null, P = pLv != null && open === 1 && (fav - pLv) * dir >= 0 && (!first || !cons);
    if (S && (cons || !T)) { if (P && !cons) { banked += .5 * u.at! * R; open = .5; } return { pts: banked + open * (gapFill - entry) * dir, ts: x.t, why: 'stop', mkt: open }; }
    if (P) { banked += .5 * u.at! * R; open = .5; }
    if (T) return { pts: banked + open * u.target! * R, ts: x.t, why: 'target', mkt: 0 };
    if (first && cons) continue;
    if ((fav - best) * dir > 0) best = fav;
    const mv = (n: number): void => { if ((n - st) * dir > 0) st = n; };
    if (u.kind === 'be' && (best - entry) * dir >= u.at! * R) mv(entry); if (u.kind === 'trail') mv(best - dir * u.dist!); if (u.kind === 'atr' && ind?.[i] != null) mv(best - dir * u.mult! * ind[i]!);
    if (u.kind === 'ema' && !first && ind?.[i] != null && (x.c - ind[i]!) * dir < 0) return { pts: banked + open * (x.c - entry) * dir, ts: x.t + MIN, why: `EMA ${u.len} close`, mkt: open };
    if (u.kind === 'time' && x.t + MIN >= s.ts + u.minutes! * MIN) return { pts: banked + open * (x.c - entry) * dir, ts: x.t + MIN, why: 'time', mkt: open };
  }
  const z = b.at(-1)!; return z.t + MIN >= end ? { pts: banked + open * (z.c - entry) * dir, ts: z.t + MIN, why: 'session close', mkt: open } : null;
}
/** Conservative and optimistic paths. When they disagree the minute data cannot settle the order of events. */
export function simulate(s: SimIn): { cons: Hyp; opt: Hyp; ambiguous: boolean } | null { const c = s.rule.kind === 'ema' ? ema(s.bars.map(x => x.c), s.rule.len!) : s.rule.kind === 'atr' ? atr(s.bars, 14) : null, a = walk(s, true, c), o = walk(s, false, c); return a && o ? { cons: a.pts <= o.pts ? a : o, opt: a.pts <= o.pts ? o : a, ambiguous: Math.abs(a.pts - o.pts) > 1e-9 } : null; }
export const RULES: [string, Rule][] = [...[.5, 1, 1.5, 2, 2.5, 3, 4, 5].map(t => [`Fixed ${t}R target`, { kind: 'fixed', target: t }] as [string, Rule]), ['Breakeven after 1R, 3R target', { kind: 'be', at: 1, target: 3 }], ['Breakeven after 2R, 3R target', { kind: 'be', at: 2, target: 3 }], ['Half off at 1R, 3R target', { kind: 'partial', at: 1, target: 3 }], ['Half off at 2R, 4R target', { kind: 'partial', at: 2, target: 4 }], ['Trailing stop, 20 points', { kind: 'trail', dist: 20 }], ['EMA 9 close exit', { kind: 'ema', len: 9 }], ['EMA 21 close exit', { kind: 'ema', len: 21 }], ['ATR trail, 2×', { kind: 'atr', mult: 2 }], ['Time exit, 15 minutes', { kind: 'time', minutes: 15 }], ['Session close', { kind: 'close' }]];
