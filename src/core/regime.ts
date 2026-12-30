import type { Bar } from './types.ts';
import { atr, ema } from './indicators.ts';
export const REGIMES = ['Trending', 'Ranging', 'Choppy', 'Overextended'] as const;
export type Regime = (typeof REGIMES)[number];
/** Fixed limits. They were set on market candles alone, never on trade results, so they cannot flatter a setup. */
export const RG = { n: 20, trend: .32, stretch: 2.5, flips: 6 };
export const REGIME_INFO: Record<Regime, string> = {
  Trending: 'Price travelled mostly one way: at least 32% of all movement in the last 20 minutes was net progress.', Ranging: 'Little net progress, but orderly swings that hold for several candles.',
  Choppy: 'Little net progress and price crossed the 9 EMA six times or more in 20 minutes.', Overextended: 'The entry was 2.5 or more ATR away from the 21 EMA. Late to the move, whichever way it goes next.' };
export type RegimeRead = { regime: Regime; er: number; flips: number; stretch: number };
/** Market state from the last 20 closed one-minute candles before the entry. Nothing after the entry is used. */
export function regime(b: Bar[], price: number, A = atr(b, 14).at(-1) ?? null, E9 = ema(b.map(x => x.c), 9), e21 = ema(b.map(x => x.c), 21).at(-1) ?? null): RegimeRead | null {
  if (b.length <= RG.n || !A || e21 == null) return null; const w = b.slice(-RG.n - 1), k = b.length - w.length; let path = 0, flips = 0, side = 0;
  w.forEach((x, i) => { if (i) path += Math.abs(x.c - w[i - 1]!.c); const e = E9[k + i]; if (e == null) return; const s = Math.sign(x.c - e); if (s && side && s !== side) flips++; if (s) side = s; });
  const er = path ? Math.abs(w.at(-1)!.c - w[0]!.c) / path : 0, stretch = (price - e21) / A;
  return { er, flips, stretch, regime: Math.abs(stretch) >= RG.stretch ? 'Overextended' : er >= RG.trend ? 'Trending' : flips >= RG.flips ? 'Choppy' : 'Ranging' };
}
/** Shape check for a flag at the 9 EMA: a push in the trade direction, then a shallow pullback to the 9 EMA while 9 stays beyond 21. */
export function flag9(b: Bar[], price: number, dir: 1 | -1, A = atr(b, 14).at(-1) ?? null, e9 = ema(b.map(x => x.c), 9).at(-1) ?? null, e21 = ema(b.map(x => x.c), 21).at(-1) ?? null): boolean | null {
  if (b.length < 30 || !A || e9 == null || e21 == null) return null; if ((e9 - e21) * dir <= 0) return false; const w = b.slice(-20), far = (x: Bar): number => dir === 1 ? x.h : -x.l, near = (x: Bar): number => dir === 1 ? x.l : -x.h;
  let hi = 0; w.forEach((x, i) => { if (far(x) >= far(w[hi]!)) hi = i; }); const top = far(w[hi]!), base = Math.min(...w.slice(0, hi + 1).map(near)), push = top - base, back = top - Math.min(...w.slice(hi).map(near)), age = w.length - 1 - hi;
  return push >= 4 * A && age >= 1 && age <= 12 && back >= .15 * push && back <= .65 * push && Math.abs(price - e9) <= A;
}
