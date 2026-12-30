import type { Bar } from './types.ts';
import { DAY, MIN, NY, isTradingDay, local, minuteOf, offset, rthClose, toMin, tradingDate } from './time.ts';
export const lower = (b: Bar[], t: number): number => { let a = 0, z = b.length; while (a < z) { const m = (a + z) >> 1; if (b[m]!.t < t) a = m + 1; else z = m; } return a; };
/** Bucket start for a timeframe in minutes. Hours and above align to the 18:00 New York session open. */
export function bucket(t: number, tf: number): number {
  if (tf < 60) return t - (t % (tf * MIN));
  const o = offset(t, NY), s = t + o + 6 * 3_600_000, d = Math.floor(s / DAY); 
  if (tf >= 43200) { const x = new Date(d * DAY); return Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), 1) - 6 * 3_600_000 - o; }
  if (tf >= 10080) return (d - ((new Date(d * DAY).getUTCDay() + 6) % 7)) * DAY - 6 * 3_600_000 - o;
  return d * DAY + Math.floor((s - d * DAY) / (tf * MIN)) * tf * MIN - 6 * 3_600_000 - o;
}
export function aggregate(b: Bar[], tf: number): Bar[] { if (tf <= 1) return b; const out: Bar[] = []; let k = NaN, c!: Bar; for (const x of b) { const q = bucket(x.t, tf); if (q !== k) { k = q; out.push(c = { ...x, t: q }); } else { if (x.h > c.h) c.h = x.h; if (x.l < c.l) c.l = x.l; c.c = x.c; c.v += x.v; } } return out; }
export const isRth = (t: number): boolean => { const m = minuteOf(t); return m >= 570 && m < toMin(rthClose(new Date(local(t, NY)).toISOString().slice(0, 10))); };
export type Issue = { t: number; kind: string };
export function clean(rows: Bar[]): { bars: Bar[]; issues: Issue[]; duplicates: number } {
  const m = new Map<number, Bar>(), issues: Issue[] = []; let duplicates = 0;
  for (const r of [...rows].sort((a, b) => a.t - b.t)) {
    if (![r.t, r.o, r.h, r.l, r.c].every(Number.isFinite) || r.o <= 0) { issues.push({ t: r.t, kind: 'invalid values' }); continue; }
    if (r.h < Math.max(r.o, r.c, r.l) || r.l > Math.min(r.o, r.c)) { issues.push({ t: r.t, kind: 'high and low do not contain open and close' }); continue; }
    const t = r.t - (((r.t % MIN) + MIN) % MIN), p = m.get(t);
    if (!p) m.set(t, { ...r, t }); else if (r.t % MIN === 0 && p.o === r.o && p.h === r.h && p.l === r.l && p.c === r.c) duplicates++; else { p.h = Math.max(p.h, r.h); p.l = Math.min(p.l, r.l); p.c = r.c; p.v += r.v; }
  }
  return { bars: [...m.values()], issues, duplicates };
}
/** Missing minutes inside the regular session. Quiet overnight minutes without trades are normal, so they are not counted. */
export function gaps(b: Bar[]): { from: number; to: number; missing: number }[] { const out = []; for (let i = 1; i < b.length; i++) { const a = b[i - 1]!, c = b[i]!, n = (c.t - a.t) / MIN - 1; if (n >= 1 && isRth(a.t) && isRth(c.t) && tradingDate(a.t) === tradingDate(c.t)) out.push({ from: a.t + MIN, to: c.t, missing: n }); } return out; }
export function rthCoverage(b: Bar[], day: string): number { if (!isTradingDay(day)) return 1; const exp = toMin(rthClose(day)) - 570; return b.filter(x => tradingDate(x.t) === day && isRth(x.t)).length / exp; }
