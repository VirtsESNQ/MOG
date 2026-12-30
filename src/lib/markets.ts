import { create } from 'zustand';
import type { Bar } from '../core/types.ts';
import { MARKETS, REACH, fresher, readCandles, readQuotes, type Quote, type Span } from '../core/markets.ts';
import { DAY, NY, dayOf, hhmm } from '../core/time.ts';
import { call } from './db.ts';
import { get } from './store.ts';
/** Prices for the Trading Floor. They are only asked for while someone is on the floor, and only market names and dates are sent. Nothing is stored in the journal. */
export const useMarkets = create<{ quotes: Record<string, Quote>; error: string; rev: number }>(() => ({ quotes: {}, error: '', rev: 0 }));
const bars = new Map<string, { at: number; b: Bar[] }>(), wait = new Map<string, Promise<Bar[]>>(); let line: Promise<unknown> = Promise.resolve();
const ask = async (a: { what: 'quotes' | 'bars'; symbols: string; span?: string; from?: string; to?: string }): Promise<string> => { if (!get().s.network) throw Error('Market data requests are off'); const r = await call('market_feed', { span: null, from: null, to: null, ...a }); if (r.status !== 200) throw Error(`CNBC answered with status ${r.status}`); return r.body; };
/** One request at a time, so the source is never flooded. */
const queue = <T,>(f: () => Promise<T>): Promise<T> => { const p = line.then(f); line = p.catch(() => 0); return p; };
export async function quotes(extra: string[] = []): Promise<void> {
  try { const l = [...new Set([...MARKETS.map(m => m.s), ...extra])].slice(0, 80), r = readQuotes(await queue(() => ask({ what: 'quotes', symbols: l.join(',') }))); useMarkets.setState(s => ({ quotes: { ...s.quotes, ...Object.fromEntries(r.map(q => [q.s, q])) }, error: '', rev: s.rev + 1 })); }
  catch (e: any) { useMarkets.setState({ error: String(e?.message ?? e) }); }
}
const stamp = (t: number, end = false): string => dayOf(t, NY).replaceAll('-', '') + (end ? '235900' : '000000');
/** Candles of one market. The same ones are not asked for twice within a minute. */
export function candles(s: string, span: Span, fresh = 55_000): Promise<Bar[]> {
  const k = s + span, had = bars.get(k); if (had && Date.now() - had.at < fresh) return Promise.resolve(had.b); const run = wait.get(k); if (run) return run;
  const p = queue(async () => { const now = Date.now(), b = readCandles(await ask({ what: 'bars', symbols: s, span, from: stamp(now - REACH[span] * DAY), to: stamp(now, true) })); bars.set(k, { at: Date.now(), b }); if (bars.size > 60) bars.delete(bars.keys().next().value!); return b; }).finally(() => wait.delete(k)); wait.set(k, p); return p;
}
export const kept = (s: string, span: Span): Bar[] => bars.get(s + span)?.b ?? [];
/** The freshest price there is: from the list, or from the last candle when that is newer. */
export function newest(q: Quote | undefined): Quote | undefined { let r = q; if (q) for (const [k, m] of [['5M', 5], ['1M', 1]] as const) { const x = bars.get(q.s + k); if (x) r = fresher(r, x.b, m, x.at); } return r; }
/** Always says how old a price is. */
export const ageOf = (q: Quote | undefined): string => !q ? '' : `${q.live ? 'As of' : 'About 10 min delayed, as of'} ${q.at ? `${dayOf(q.at, NY) === dayOf(Date.now(), NY) ? '' : dayOf(q.at, NY).slice(5) + ' '}${hhmm(q.at, NY)} New York` : 'the last trade'}`;
export const price = (q: Quote): string => q.last.toLocaleString('en-US', { minimumFractionDigits: q.dec, maximumFractionDigits: q.dec });
export const change = (q: Quote): string => q.pct == null ? '' : `${q.pct < 0 ? '−' : q.pct > 0 ? '+' : ''}${Math.abs(q.pct).toFixed(2)}%`;
/** On-demand index view, sharing the chart queue but not the dashboard store. */
export const indexBatch=(symbols:string[])=>queue(async()=>readQuotes(await ask({what:'quotes',symbols:symbols.join(',')})));
