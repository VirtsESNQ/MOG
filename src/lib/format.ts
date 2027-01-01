import { get } from './store.ts';
import { stamp, hhmm } from '../core/time.ts';
const nf = (d: number): Intl.NumberFormat => new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }), N0 = nf(0), N1 = nf(1), N2 = nf(2);
export const NA = '—';
export const num = (x: number | null | undefined, d = 2): string => x == null || !Number.isFinite(x) ? NA : (x < 0 ? '−' : '') + (d === 0 ? N0 : d === 1 ? N1 : d === 2 ? N2 : nf(d)).format(Math.abs(x));
/** While visiting a friend who shows results only in R, every amount on the walls is in R. */
export const asR = { on: false };
export const usd = (x: number | null | undefined, o: { sign?: boolean; d?: number } = {}): string => x == null || !Number.isFinite(x) ? NA : asR.on ? rr(x) : get().s.hideMoney ? '•••' : (x < 0 ? '−' : o.sign && x > 0 ? '+' : '') + '$' + num(Math.abs(x), o.d ?? (Math.abs(x) >= 10000 ? 0 : 2));
export const pl = (x: number | null | undefined, d?: number): string => usd(x, { sign: true, d });
export const rr = (x: number | null | undefined, d = 2): string => x == null || !Number.isFinite(x) ? NA : (x > 0 ? '+' : '') + num(x, d) + 'R';
export const pct = (x: number | null | undefined, d = 1): string => x == null ? NA : num(x * 100, d) + '%';
export const tone = (x: number | null | undefined): string => x == null || x === 0 ? '' : x > 0 ? 'pos' : 'neg';
export const dur = (s: number | null | undefined): string => s == null ? NA : s < 60 ? `${Math.round(s)}s` : s < 3600 ? `${Math.floor(s / 60)}m ${Math.round(s % 60)}s` : s < 86400 ? `${Math.floor(s / 3600)}h ${Math.round((s % 3600) / 60)}m` : `${(s / 86400).toFixed(1)}d`;
export const dt = (t: number | null | undefined): string => t == null ? NA : stamp(t, get().s.tz);
export const tm = (t: number, sec = true): string => hhmm(t, get().s.tz, sec);
export const day = (d: string, long = false): string => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: long ? 'long' : 'short', ...(long ? { year: 'numeric' } : {}) });
export const size = (b: number): string => b < 1e3 ? `${b} B` : b < 1e6 ? `${(b / 1e3).toFixed(0)} KB` : b < 1e9 ? `${(b / 1e6).toFixed(1)} MB` : `${(b / 1e9).toFixed(2)} GB`;
export const plural = (n: number, w: string): string => `${N0.format(n)} ${w}${n === 1 ? '' : 's'}`;
