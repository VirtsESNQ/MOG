/** What every chart needs, whichever way it is drawn. */
import type { ReactNode } from 'react';
import type { Trade } from '../core/types.ts';
import { mean, perf, sum } from '../core/metrics.ts';
import { U } from '../core/money.ts';
import { num, pct, pl, rr } from '../lib/format.ts';
export type Unit = '$' | 'R';
export const val = (t: Trade, u: Unit): number | null => u === '$' ? t.net_u / U : t.r;
export const None = ({ children = 'Nothing to show for this selection.' }: { children?: ReactNode }) => <div className="h-full min-h-24 grid place-items-center text-mute text-center px-4">{children}</div>;
/** Long series keep first, last, lowest and highest of every stretch, so the shape and all extremes stay exact. */
export function pick(v: number[], max = 1600): number[] { if (v.length <= max) return v.map((_, i) => i); const n = Math.floor(max / 2), w = v.length / n, o = [0]; for (let b = 0; b < n; b++) { const a = Math.floor(b * w), z = Math.min(v.length, Math.floor((b + 1) * w)); let lo = a, hi = a; for (let i = a; i < z; i++) { if (v[i]! < v[lo]!) lo = i; if (v[i]! > v[hi]!) hi = i; } for (const i of lo < hi ? [lo, hi] : [hi, lo]) if (i > o.at(-1)!) o.push(i); } if (o.at(-1) !== v.length - 1) o.push(v.length - 1); return o; }
/** Even ranges over all but the most extreme values. */
export const binsOf = (ts: Trade[], get: (t: Trade) => number | null, bins = 20): { a: number; b: number; l: Trade[] }[] => { const v = ts.map(t => [get(t), t] as const).filter(x => x[0] != null) as [number, Trade][]; if (!v.length) return []; const s = v.map(x => x[0]).sort((a, c) => a - c), lo = s[Math.floor(s.length * .005)]!, hi = s[Math.ceil(s.length * .995) - 1]!, raw = (hi - lo) / bins || 1, p = 10 ** Math.floor(Math.log10(raw)), w = [1, 2, 2.5, 5, 10].map(x => x * p).find(x => x >= raw) ?? raw, a = Math.floor(lo / w) * w, n = Math.max(1, Math.ceil((hi - a) / w + 1e-9)), o = Array.from({ length: n }, (_, i) => ({ a: a + i * w, b: a + (i + 1) * w, l: [] as Trade[] })); for (const [x, t] of v) o[Math.max(0, Math.min(n - 1, Math.floor((x - a) / w)))]!.l.push(t); return o; };
export const METRICS: [string, string, (l: Trade[], be: number) => number | null, (x: number | null) => string][] = [['net', 'Net P&L', l => sum(l.map(t => t.net_u)) / U, x => pl(x)], ['exp', 'Average P&L', l => mean(l.map(t => t.net_u / U)), x => pl(x)], ['avgR', 'Average R', l => mean(l.flatMap(t => t.r == null ? [] : [t.r])), x => rr(x)], ['totalR', 'Total R', l => l.some(t => t.r != null) ? sum(l.map(t => t.r ?? 0)) : null, x => rr(x)], ['win', 'Win rate', (l, be) => perf(l, { be_u: be }).winRate, x => pct(x)], ['pf', 'Profit factor', l => perf(l).profitFactor, x => num(x)], ['n', 'Trades', l => l.length, x => num(x, 0)]];
