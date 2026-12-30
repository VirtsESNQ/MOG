import type { Bar, Json } from './types.ts';
import { aggregate, isRth, lower } from './bars.ts';
import { MIN, NY, tradingDate, zoned } from './time.ts';
import * as L from './levels.ts';
import { atr, ema, smma, vwap, type N } from './indicators.ts';
import { RG, flag9, regime } from './regime.ts';
export const CTX_VERSION = 2;
export const CTX_SETTINGS = { ema: [9, 21], smma: 200, atr: 14, or: 5, pivots: 'traditional, prior RTH, last traded close', slope: 5, round: 100, regime: RG };
const last = (v: N): number | null => v.at(-1) ?? null;
/** Only candles that had fully closed at the entry instant. A 09:37:24 entry therefore sees candles through 09:36. */
export const known = (b: Bar[], ts: number): Bar[] => b.slice(0, lower(b, ts - MIN + 1));
export function context(all: Bar[], ts: number, price: number, dir: 1 | -1, tick: number): { data: Json; missing: string[]; quality: string; asOf: number | null } {
  const b = known(all, ts), miss: string[] = [], day = tradingDate(ts), d: Json = {}; if (b.length < 15 || ts - b.at(-1)!.t > 10 * MIN) return { data: {}, missing: ['No candles stored up to the entry time'], quality: 'missing', asOf: null };
  const c = b.map(x => x.c), a = last(atr(b, 14)), E9 = ema(c, 9), E21 = ema(c, 21), S = smma(c, 200), e9 = last(E9), e21 = last(E21), s2 = last(S);
  if (s2 == null) miss.push('SMMA 200 needs 200 candles'); else if (b.length < 600) miss.push('SMMA 200 has limited warm-up');
  const dist = (k: string, lv: number | null | undefined): void => { if (lv == null) { d[k] = null; return; } const x = price - lv; d[k] = x; d[k + '_ticks'] = Math.round(x / tick); d[k + '_pct'] = 100 * x / lv; d[k + '_atr'] = a ? x / a : null; };
  dist('d_ema9', e9); dist('d_ema21', e21); dist('d_smma200', s2);
  const slope = (v: N): number | null => { const x = v.at(-1), y = v.at(-6); return x == null || y == null ? null : (x - y) / 5; };
  d.sl_ema9 = slope(E9); d.sl_ema21 = slope(E21); d.sl_smma200 = slope(S);
  d.gap_9_21 = e9 != null && e21 != null ? e9 - e21 : null; d.gap_21_200 = e21 != null && s2 != null ? e21 - s2 : null;
  d.ma_align = e9 == null || e21 == null || s2 == null ? null : e9 > e21 && e21 > s2 ? 'Bullish' : e9 < e21 && e21 < s2 ? 'Bearish' : 'Mixed';
  d.above_ema9 = e9 == null ? null : price > e9; d.above_ema21 = e21 == null ? null : price > e21; d.above_smma200 = s2 == null ? null : price > s2;
  d.smma_with = s2 == null || d.sl_smma200 == null ? null : Math.sign(d.sl_smma200) === dir;
  let cross: number | null = null; for (let i = b.length - 1; i > Math.max(1, b.length - 120); i--) if (E9[i] != null && E21[i - 1] != null && Math.sign(E9[i]! - E21[i]!) !== Math.sign(E9[i - 1]! - E21[i - 1]!)) { cross = b.length - 1 - i; break; } d.bars_since_cross = cross;
  const on = L.overnight(b, day), pd = L.previous(b, day), or = L.openingRange(b, day, 5), se = L.rth(b, day), full = L.eth(b, day), open = zoned(day, '09:30', NY);
  if (!on) miss.push('Overnight session not stored'); if (!pd) miss.push('Previous regular session not stored');
  dist('d_onh', on?.h); dist('d_onl', on?.l); dist('d_pdh', pd?.h); dist('d_pdl', pd?.l); dist('d_orh', or?.complete ? or.h : null); dist('d_orl', or?.complete ? or.l : null); dist('d_sh', (se ?? full)?.h); dist('d_sl', (se ?? full)?.l);
  const vw = last(vwap(b.filter(x => tradingDate(x.t) === day), () => 1).v); dist('d_vwap', vw); dist('d_round', Math.round(price / 100) * 100);
  if (pd) { const v = Object.entries(L.pivots(pd.o, pd.h, pd.l, pd.c)).filter(([k]) => k === 'P' || +k[1]! <= 3), n = v.reduce((x, y) => Math.abs(y[1] - price) < Math.abs(x[1] - price) ? y : x); d.near_pivot = n[0]; dist('d_pivot', n[1]); } else dist('d_pivot', null);
  d.or_size = or?.complete ? or.h - or.l : null; d.on_range = on ? on.h - on.l : null; d.pd_range = pd ? pd.h - pd.l : null; d.sess_range = (se ?? full) ? (se ?? full)!.h - (se ?? full)!.l : null;
  d.min_open = (ts - open) / MIN; d.min_onh = on ? (ts - on.ht) / MIN : null; d.min_onl = on ? (ts - on.lt) / MIN : null;
  d.gap = se && pd ? se.o - pd.c : null; d.open_loc = se && pd ? se.o > pd.h ? 'Above prior range' : se.o < pd.l ? 'Below prior range' : 'Inside prior range' : null;
  d.sess_dir = se ? c.at(-1)! > se.o ? 'Up' : c.at(-1)! < se.o ? 'Down' : 'Flat' : null;
  const l = b.at(-1)!, n10 = b.slice(-10), n20 = b.slice(-21, -1), rt = c.slice(-21).map((x, i, z) => i ? Math.log(x / z[i - 1]!) : 0).slice(1), av = n20.reduce((x, y) => x + y.v, 0) / (n20.length || 1), ar = n20.reduce((x, y) => x + y.h - y.l, 0) / (n20.length || 1);
  d.atr = a; d.rvol = av ? l.v / av : null; d.candle_range = l.h - l.l; d.candle_body = Math.abs(l.c - l.o); d.candle_wick = l.h - l.l - d.candle_body; d.momentum10 = l.c - n10[0]!.o; d.volatility = Math.sqrt(rt.reduce((x, y) => x + y * y, 0) / rt.length) * 100; d.expansion = ar ? (l.h - l.l) / ar : null;
  let up = 0, dn = 0; for (let i = b.length - 1; i >= 0 && b[i]!.c > b[i]!.o; i--) up++; for (let i = b.length - 1; i >= 0 && b[i]!.c < b[i]!.o; i--) dn++; d.bull_run = up; d.bear_run = dn;
  const post = b.slice(lower(b, open)), brk = (lv: number | undefined, hi: boolean): boolean | null => lv == null ? null : post.some(x => hi ? x.h > lv : x.l < lv), swp = (lv: number | undefined, hi: boolean): boolean | null => lv == null ? null : post.some(x => hi ? x.h > lv : x.l < lv) && (hi ? c.at(-1)! < lv : c.at(-1)! > lv);
  d.onh_broken = brk(on?.h, true); d.onl_broken = brk(on?.l, false); d.pdh_broken = brk(pd?.h, true); d.pdl_broken = brk(pd?.l, false); d.onh_sweep = swp(on?.h, true); d.onl_sweep = swp(on?.l, false);
  if (or?.complete) { const p = b.slice(lower(b, or.to)), i = p.findIndex(x => x.c > or.h || x.c < or.l), bu = i >= 0 && p[i]!.c > or.h; d.or_break = i < 0 ? 'None' : bu ? 'Up' : 'Down'; d.or_retest = i >= 0 && p.slice(i + 1).some(x => bu ? x.l <= or.h : x.h >= or.l); d.or_side = price > or.h ? 'Above' : price < or.l ? 'Below' : 'Inside'; } else { d.or_break = d.or_retest = d.or_side = null; }
  // Structure from the last completed 5-minute candles, two blocks of three.
  const f = aggregate(b, 5).filter(x => x.t + 5 * MIN <= ts), q = f.slice(-3), p = f.slice(-6, -3), H = (z: Bar[]): number => Math.max(...z.map(x => x.h)), W = (z: Bar[]): number => Math.min(...z.map(x => x.l));
  if (p.length === 3) { const hh = H(q) > H(p), hl = W(q) > W(p); d.higher_high = hh; d.higher_low = hl; d.structure5 = hh && hl ? 'Up' : !hh && !hl ? 'Down' : 'Range'; d.htf_aligned = d.structure5 === 'Range' ? null : (d.structure5 === 'Up') === (dir === 1); }
  const g = regime(b, price, a, E9, e21); d.regime = g?.regime ?? null; d.efficiency = g?.er ?? null; d.ema_flips = g?.flips ?? null; d.stretch = g ? g.stretch * dir : null; d.flag9 = flag9(b, price, dir, a, e9, e21);
  d.in_rth = isRth(ts); return { data: d, missing: miss, quality: miss.length ? 'partial' : 'complete', asOf: b.at(-1)!.t + MIN };
}
