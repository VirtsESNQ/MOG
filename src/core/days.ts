import type { Trade } from './types.ts';
import { byExit } from './metrics.ts';
import { fromU } from './money.ts';
import { isoWeek } from './time.ts';
import { within, type Span } from './plain.ts';
/** One solid candle on Home: it opens where the one before closed, so the row is the running result. Amounts in dollars. */
export type Bar = { key: string; unit: 'day' | 'week' | 'month'; ids: string[]; open: number; close: number; hi: number; lo: number; on: boolean };
/** The latest trading days up to `day`, at most `most`. The whole of a longer period is shown in weeks, then in months. `on` marks the ones that belong to the period. */
export function bars(ts: Trade[], span: Span, day: string, most = 22): Bar[] {
  const l = byExit(ts.filter(t => t.trading_date <= day)), group = (f: (d: string) => string): Map<string, Trade[]> => { const m = new Map<string, Trade[]>(); for (const t of l) { const k = f(t.trading_date); (m.get(k) ?? m.set(k, []).get(k)!).push(t); } return new Map([...m].sort((a, b) => a[0].localeCompare(b[0]))); };
  let unit: Bar['unit'] = 'day', m = group(d => d); if (span === 'all' && m.size > most) { unit = 'week'; m = group(isoWeek); if (m.size > most) { unit = 'month'; m = group(d => d.slice(0, 7)); } }
  const mine = new Set(within(l, span, day).map(t => t.id)), n = span === 'month' ? Math.max(most, [...m.values()].filter(x => mine.has(x[0]!.id)).length) : most; let at = 0;
  return [...m].slice(-n).map(([key, x]) => { const open = at; let hi = at, lo = at; for (const t of x) { at += t.net_u; hi = Math.max(hi, at); lo = Math.min(lo, at); } return { key, unit, ids: x.map(t => t.id), open: fromU(open), close: fromU(at), hi: fromU(hi), lo: fromU(lo), on: x.some(t => mine.has(t.id)) }; });
}
