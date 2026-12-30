import type { Json } from './types.ts';
import type { Series } from './daydata.ts';
import { NY, addDays, isTradingDay, zoned } from './time.ts';
/** Gamma by strike. Money is in millions of dollars per 1% move; calls count positive, puts negative. s: strike, calls, puts. c: index level and net gamma there. flip: where the sign changes, nearest to the price. */
export type Profile = { s: [number, number, number][]; c: [number, number][]; flip: number | null; call: number | null; put: number | null };
export type Levels = { day: string; price: number; vol: number; p: Profile };
const r1 = (x: number): number => Math.round(x * 10) / 10, WIDE = .06, ROW = 25;
/** The same assumptions as the daily value: 1 to 90 days left, one volatility for all strikes, a 4% rate. */
export function profile(rows: Series[], day: string, price: number, vol: number): Profile | null {
  const t0 = Date.parse(day), l = rows.flatMap(x => { const d = Math.round((Date.parse(x.day) - t0) / 864e5); return d < 1 || d > 90 || !(x.call + x.put) ? [] : [{ ...x, w: vol * Math.sqrt(d / 365), m: (.04 + vol * vol / 2) * d / 365 }]; }); if (l.length < 100) return null;
  // Dollars per 1% for one contract: gamma x 100 shares x price x 1% of price.
  const one = (x: (typeof l)[number], p: number): number => { const d = (Math.log(p / x.strike) + x.m) / x.w; return Math.exp(-d * d / 2) / Math.sqrt(2 * Math.PI) * p / x.w / 1e6; }, by = new Map<number, [number, number]>();
  for (const x of l) if (Math.abs(x.strike / price - 1) <= WIDE) { const k = Math.round(x.strike / ROW) * ROW, z = by.get(k) ?? [0, 0], g = one(x, price); z[0] += x.call * g; z[1] += x.put * g; by.set(k, z); }
  const s = [...by].map(([k, [a, b]]) => [k, r1(a), r1(b)] as [number, number, number]).sort((a, b) => a[0] - b[0]), c = Array.from({ length: 49 }, (_, i) => { const p = price * (1 + (i - 24) / 24 * WIDE); return [Math.round(p), r1(l.reduce((v, x) => v + (x.call - x.put) * one(x, p), 0))] as [number, number]; });
  let flip: number | null = null; for (let i = 1; i < c.length; i++) { const [a, x] = c[i - 1]!, [b, y] = c[i]!; if (x === 0 || x > 0 === y > 0) continue; const f = Math.round(a + (b - a) * x / (x - y)); if (flip == null || Math.abs(f - price) < Math.abs(flip - price)) flip = f; }
  const top = (i: 1 | 2): number | null => s.reduce<[number, number, number] | null>((m, x) => x[i] > (m?.[i] ?? 0) ? x : m, null)?.[0] ?? null; return { s, c, flip, call: top(1), put: top(2) };
}
/** Net gamma at a level, read from the stored curve. Null outside of it. */
export function gammaAt(p: Profile, x: number): number | null { for (let i = 1; i < p.c.length; i++) { const [a, u] = p.c[i - 1]!, [b, v] = p.c[i]!; if (x >= a && x <= b) return u + (v - u) * (x - a) / (b - a || 1); } return null; }
/** NQ contracts dealers would have to trade when the index rises by some points, to stay neutral. Negative: they sell into the rise. When it falls, the same number on the other side. */
export function hedge(p: Profile, x: number, points = 10): number | null { const g = gammaAt(p, x); return g == null ? null : -g * 1e6 / (x * .01) * points / (20 * x); }
/** The last session before the day, at most six days old. */
export const levelsFor = <T extends { day: string }>(rows: T[], day: string): T | null => rows.filter(x => x.day < day && x.day >= addDays(day, -6)).sort((a, b) => a.day < b.day ? 1 : -1)[0] ?? null;

/** b: minute after midnight in New York, dollars paid for calls, for puts. k: strike, contracts in calls, in puts. */
export type OptFlow = { b: [number, number, number][]; k: [number, number, number][]; to: number };
export const symbol = (day: string, side: 'C' | 'P', strike: number): string => `QQQ${day.slice(2).replaceAll('-', '')}${side}${String(Math.round(strike * 1000)).padStart(8, '0')}`;
/** Options that end today and on the next session, one strike per dollar around the range of the day. At most 100 names fit in one request. */
export function chain(day: string, lo: number, hi: number): string[][] { let n = addDays(day, 1); while (!isTradingDay(n)) n = addDays(n, 1); const mid = Math.round((lo + hi) / 2), half = Math.min(24, Math.ceil((hi - lo) / 2 + mid * .01)), st = Array.from({ length: half * 2 + 1 }, (_, i) => mid - half + i); return [day, n].map(d => st.flatMap(k => [symbol(d, 'C', k), symbol(d, 'P', k)])); }
type Bar5 = { t: string; v: number; vw: number };
/** Adds one page of five-minute bars. Money is volume x average price x 100 shares. */
export function addBars(o: { b: Map<number, [number, number]>; k: Map<number, [number, number]>; to: number }, bars: Record<string, Bar5[]> | null | undefined, day: string): void {
  const open = zoned(day, '09:30', NY), end = zoned(day, '16:15', NY); for (const [sym, l] of Object.entries(bars ?? {})) { const m = /^QQQ\d{6}([CP])(\d{8})$/.exec(sym); if (!m) continue; const i = m[1] === 'C' ? 0 : 1, k = +m[2]! / 1000; for (const x of l) { const t = Date.parse(x.t); if (!(t >= open && t < end) || !(x.v > 0) || !(x.vw > 0)) continue; const n = 570 + Math.floor((t - open) / 3e5) * 5, a = o.b.get(n) ?? [0, 0], z = o.k.get(k) ?? [0, 0]; a[i] += x.v * x.vw * 100; z[i] += x.v; o.b.set(n, a); o.k.set(k, z); o.to = Math.max(o.to, t); } }
}
export const closeFlow = (o: Parameters<typeof addBars>[0]): OptFlow => ({ b: [...o.b].sort((a, b) => a[0] - b[0]).map(([n, [c, p]]) => [n, Math.round(c), Math.round(p)]), k: [...o.k].sort((a, b) => b[1][0] + b[1][1] - a[1][0] - a[1][1]).slice(0, 12).map(([k, v]) => [k, ...v]), to: o.to });

/** One look at the book: time, bids and asks as price and size, best first. */
export type Snap = [number, [number, number][], [number, number][]];
/** Moments to look at: from five minutes before the entry to two after the exit, at least ten seconds apart. */
export function moments(entry: number, exit: number, most = 90): number[] { const a = entry - 3e5, z = Math.min(exit + 12e4, a + 36e5), st = Math.max(1e4, Math.ceil((z - a) / most / 1000) * 1000); return Array.from({ length: Math.floor((z - a) / st) + 1 }, (_, i) => a + i * st).slice(0, most); }
/** The last book before the entry: size that waited within ten prices on each side. */
export function bookAt(l: Snap[], ts: number): { bid: number; ask: number; share: number } | null { const s = l.filter(x => x[0] <= ts).at(-1); if (!s || ts - s[0] > 12e4) return null; const sum = (x: [number, number][]): number => x.reduce((a, b) => a + b[1], 0), bid = sum(s[1]), ask = sum(s[2]); return bid + ask ? { bid, ask, share: bid / (bid + ask) } : null; }
export const parse = <T,>(x: Json[]): (Omit<Json, 'data'> & { p: T })[] => x.map(({ data, ...r }) => ({ ...r, p: JSON.parse(data as string) as T }));
