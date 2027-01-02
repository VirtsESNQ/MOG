import type { Bar, Trade } from '../core/types.ts';
import type { FieldDef } from '../core/fields.ts';
import { groupBy } from '../core/fields.ts';
import { valueOf, type Broken, type Val } from '../core/edge.ts';
import { byExit, mean, sum } from '../core/metrics.ts';
import { fromU } from '../core/money.ts';
import { addDays, hhmm, isoWeek, MIN, NY } from '../core/time.ts';
import type { DayCheck } from '../lib/discipline.ts';
/** What one day, week, month, quarter, year or the whole journal was about. Everything the Wrapped page, the film and the picture show comes from here. */
export type Kind = 'day' | 'week' | 'month' | 'quarter' | 'year' | 'all';
/** The period in one word, for headings. */
export const KIND: Record<Kind, string> = { day: 'Day', week: 'Week', month: 'Month', quarter: 'Quarter', year: 'Year', all: 'All time' };
export const keyOfDay = (d: string, k: Kind): string => k === 'day' ? d : k === 'week' ? isoWeek(d) : k === 'month' ? d.slice(0, 7) : k === 'quarter' ? `${d.slice(0, 4)}-Q${Math.ceil(+d.slice(5, 7) / 3)}` : k === 'year' ? d.slice(0, 4) : 'all';
export const kindOf = (id: string): Kind => id === 'all' ? 'all' : id.length === 4 ? 'year' : id.includes('Q') ? 'quarter' : id.length === 7 ? 'month' : 'day';
const utc = (d: string, o: Intl.DateTimeFormatOptions): string => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' }).replace('Sept ', 'Sep ').replace(/Sept$/, 'Sep');
export const names = (key: string, k: Kind): { big: string; sub: string; long: string } => k === 'day' ? { big: utc(key, { day: 'numeric', month: 'short' }), sub: utc(key, { weekday: 'long' }), long: utc(key, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) }
  : k === 'week' ? { big: `${utc(key, { day: 'numeric', month: 'short' })} – ${utc(addDays(key, 4), { day: 'numeric', month: 'short' })}`, sub: 'The week', long: `Week of ${utc(key, { day: 'numeric', month: 'long', year: 'numeric' })}` } : k === 'quarter' ? { big: key.slice(5), sub: key.slice(0, 4), long: `${key.slice(5)} ${key.slice(0, 4)}` } : k === 'year' ? { big: key, sub: 'The year', long: `Year ${key}` } : k === 'all' ? { big: 'All time', sub: 'Every trade', long: 'All time' } : { big: utc(key + '-01', { month: 'long' }), sub: key.slice(0, 4), long: utc(key + '-01', { month: 'long', year: 'numeric' }) };
/** ISO week number of a Monday. */
export const weekNo = (mon: string): number => { const t = addDays(mon, 3), y = t.slice(0, 4); return 1 + Math.round((Date.parse(t) - Date.parse(isoWeek(`${y}-01-04`)) - 3 * 864e5) / 6048e5); };
export type Recap = { kind: Kind; key: string; v: Val; ts: Trade[]; days: { day: string; r: number; net: number; n: number; score: number | null; broken: string[] }[]; r: number; net: number; pts: number; win: number | null; wins: number; score: number | null; clean: number; best: Trade | null; worst: Trade | null; setup: string | null; leak: { name: string; ts: Trade[]; r: number } | null; miss: string | null; lesson: string | null; felt: string[]; moods: Record<string, Mood[]>; place: Record<string, string>; lots: number };
/** A feeling and the moment of the trade it belongs to. */
export type Mood = { n: string; at: 0 | 1 | 2 };
export const WHEN = ['Before entry', 'In the trade', 'After exit'] as const;
/** The most contracts that were open at once. */
export const lotsOf = (t: Trade): number => t.max_qty_u / 1e6;
export const contracts = (n: number): string => `${n.toLocaleString('en-US')} contract${n === 1 ? '' : 's'}`;
/** Where a feeling came up: the moment, and the trade or the number of trades. */
export function placeOf(ts: Trade[], moods: Record<string, Mood[]>, n: string): string { const on = ts.filter(t => moods[t.id]?.some(m => m.n === n)), at = [0, 1, 2].filter(k => on.some(t => moods[t.id]!.some(m => m.n === n && m.at === k))), s = at.length === 1 ? WHEN[at[0]!]! : at.length === 3 ? 'Before, during and after' : at.map((k, i) => i ? ['before', 'during', 'after'][k] : ['Before', 'During', 'After'][k]).join(' and '); return on.length > 1 ? `${s}, ${on.length} trades` : on.length && ts.length > 1 ? `${s}, ${new Set(ts.map(t => t.trading_date)).size > 1 ? utc(on[0]!.trading_date, { day: 'numeric', month: 'short' }) : hhmm(on[0]!.entry_ts, NY)}` : s; }
/** The steps a period is shown in: days up to a month, months up to a year, and years once there is more than one. */
export const stepsOf = (x: Pick<Recap, 'kind' | 'days'>): { key: string; kind: Kind; name: string; r: number; net: number; n: number }[] => { const years = new Set(x.days.map(d => d.day.slice(0, 4))).size, k: Kind = x.kind === 'quarter' || x.kind === 'year' ? 'month' : x.kind === 'all' ? years > 1 ? 'year' : 'month' : 'day', m = new Map<string, { r: number; net: number; n: number }>(); for (const d of x.days) { const q = keyOfDay(d.day, k), o = m.get(q) ?? { r: 0, net: 0, n: 0 }; o.r += d.r; o.net += d.net; o.n += d.n; m.set(q, o); } return [...m].map(([key, o]) => ({ key, kind: k, name: k === 'day' ? String(+key.slice(8)) : k === 'month' ? names(key, k).big.slice(0, 3) : key, ...o })); };
export function recapOf(all: Trade[], days: DayCheck[], broken: Broken[], F: Map<string, FieldDef>, labels: Map<string, string>, sl: number, kind: Kind, key: string): Recap {
  const v = valueOf(all, sl), ts = byExit(all).filter(t => keyOfDay(t.trading_date, kind) === key), ids = new Set(ts.map(t => t.id)), val = (t: Trade): number => v.f(t) ?? 0, by = [...ts].sort((a, b) => a.net_u - b.net_u), ds = days.filter(d => keyOfDay(d.day, kind) === key).map(d => ({ day: d.day, r: sum(d.trades.map(val)), net: fromU(sum(d.trades.map(t => t.net_u))), n: d.trades.length, score: d.score, broken: d.checks.filter(c => c.pass === false).map(c => c.rule.name) }));
  const wins = ts.filter(t => t.net_u > 0).length, leak = broken.map(b => { const l = ts.filter(t => b.ids.includes(t.id) && ids.has(t.id)); return { name: b.name, ts: l, r: sum(l.map(val)) }; }).filter(x => x.ts.length && x.r < 0).sort((a, b) => a.r - b.r)[0] ?? null, count = new Map<string, number>(); for (const n of ds.flatMap(d => d.broken)) count.set(n, (count.get(n) ?? 0) + 1);
  const emo = new Map<string, number>(), moods: Record<string, Mood[]> = {}; for (const t of ts) { const l = [t.emo_before, t.emo_during, t.emo_after].flatMap((a, at) => a.map(e => ({ n: labels.get(e) ?? e, at: at as Mood['at'] }))); if (l.length) moods[t.id] = l; for (const { n } of l) emo.set(n, (emo.get(n) ?? 0) + 1); } const felt = [...emo].sort((a, b) => b[1] - a[1]).map(x => x[0]);
  const setup = F.has('strategy') ? groupBy(ts, F.get('strategy')!).filter(([k]) => k && k !== 'No' && k !== 'No strategy' && k !== '—').map(([k, l]) => [k, sum(l.map(val))] as const).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null : null;
  return { kind, key, v, ts, days: ds, r: sum(ts.map(val)), net: fromU(sum(ts.map(t => t.net_u))), pts: sum(ts.map(t => t.avg_exit_u == null ? 0 : fromU(t.avg_exit_u - t.avg_entry_u) * t.direction)), win: ts.length ? wins / ts.length : null, wins, score: mean(ds.flatMap(d => d.score ?? [])), clean: ds.filter(d => d.score === 100).length, best: by.at(-1) ?? null, worst: by[0] ?? null, setup, leak, miss: [...count].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null, lesson: [...ts].reverse().find(t => t.lessons?.trim())?.lessons?.trim().split('\n')[0] ?? null, felt, moods, place: Object.fromEntries(felt.map(n => [n, placeOf(ts, moods, n)])), lots: sum(ts.map(lotsOf)) };
}
/** The trades that get their own scene: all of a small day, otherwise the ones that moved the result most, in the order they happened. */
export const starring = (x: Recap): Trade[] => { const n = x.kind === 'day' ? 4 : 3; return x.ts.length <= n ? x.ts : [...x.ts].sort((a, b) => Math.abs(b.net_u) - Math.abs(a.net_u)).slice(0, n).sort((a, b) => a.entry_ts - b.entry_ts); };
export type Run = { t: Trade; name: string; val: number; entry: number; exit: number; sl: number | null; tp: number | null; own: boolean; in: number; out: number; step: number; knots: { t: number; p: number }[]; bars: Bar[]; first: number; lo: number; hi: number; real: boolean };
/** One candle per minute for a normal trade, wider ones when it ran for hours. */
export const stepOf = (t: Trade): number => ([1, 2, 5, 15, 30, 60].find(s => ((t.exit_ts ?? t.entry_ts) - t.entry_ts) / MIN / s <= 34) ?? 240) * MIN;
/** Turns the stored one-minute candles into a path the film can run along. Inside a minute only open, high, low and close are known, so the order between them is estimated. Entry and exit are pinned to their real time and price. */
export function runOf(t: Trade, raw: Bar[], val: number, slPts: number, tpPts: number): Run {
  const entry = fromU(t.avg_entry_u), exit = fromU(t.avg_exit_u ?? t.avg_entry_u), d = t.direction, a = t.entry_ts, b = Math.max(t.exit_ts ?? a, a + 1000), step = stepOf(t), start = Math.floor(a / step) * step - 26 * step, src = raw.filter(x => x.t >= start && x.t <= b && x.h > 0), real = src.some(x => x.t <= a) && src.length > 3;
  let knots: { t: number; p: number }[] = [];
  if (real) for (const x of src) { const up = x.c >= x.o, k = [x.o, up ? x.l : x.h, up ? x.h : x.l, x.c]; k.forEach((p, i) => knots.push({ t: x.t + [0, .28, .7, .999][i]! * MIN, p })); }
  else { const n = 40; for (let i = 0; i <= n; i++) { const u = i / n; knots.push({ t: a - 20 * step + u * 20 * step, p: entry }); } }
  knots = knots.filter(k => k.t < a || (k.t > a && k.t < b)); knots.push({ t: a, p: entry }, { t: b, p: exit }); knots.sort((x, y) => x.t - y.t);
  const bars: Bar[] = []; for (const x of src) { const k = Math.floor(x.t / step) * step, l = bars.at(-1); if (l?.t === k) { l.h = Math.max(l.h, x.h); l.l = Math.min(l.l, x.l); l.c = x.c; l.v += x.v; } else bars.push({ ...x, t: k }); }
  const sl = t.stop_u != null ? fromU(t.stop_u) : slPts > 0 ? entry - d * slPts : null, tp = t.target_u != null ? fromU(t.target_u) : tpPts > 0 ? entry + d * tpPts : null, ps = knots.map(k => k.p);
  return { t, name: `${t.instrument_id} ${d === 1 ? 'long' : 'short'}`, val, entry, exit, sl, tp, own: t.stop_u != null, in: a, out: b, step, knots, bars, first: bars[0]?.t ?? a - 20 * step, lo: Math.min(...ps), hi: Math.max(...ps), real };
}
export const priceAt = (r: Run, ts: number): number => { const k = r.knots; let lo = 0, hi = k.length - 1; if (ts <= k[0]!.t) return k[0]!.p; if (ts >= k[hi]!.t) return k[hi]!.p; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (k[m]!.t <= ts) lo = m; else hi = m; } const a = k[lo]!, b = k[hi]!; return a.p + (b.p - a.p) * (ts - a.t) / Math.max(1, b.t - a.t); };
/** The candles as they stood at one moment. Finished ones are the stored ones, the last one is still being drawn. */
export function candlesAt(r: Run, ts: number): Bar[] {
  const o: Bar[] = [], cur = Math.floor(ts / r.step) * r.step; for (const b of r.bars) if (b.t < cur) o.push(b);
  const src = r.bars.find(b => b.t === cur); if (src) { let h = src.o, l = src.o; for (const k of r.knots) if (k.t >= cur && k.t <= ts) { h = Math.max(h, k.p); l = Math.min(l, k.p); } const c = priceAt(r, ts); o.push({ t: cur, o: src.o, h: Math.max(h, c), l: Math.min(l, c), c, v: src.v }); } return o;
}

/** Whether the trade really ended at its stop or target. Half a point of rounding is allowed, slipping past the level counts. */
export const hitOf = (r: Run): 'tp' | 'sl' | null => { const d = r.t.direction; return r.tp != null && (r.exit - r.tp) * d >= -.5 ? 'tp' : r.sl != null && (r.exit - r.sl) * d <= .5 ? 'sl' : null; };
