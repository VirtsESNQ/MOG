import type { Bar } from '../core/types.ts';
import { FREE, cnbcSymbol, pause, readCnbc, readYahoo, twin, yahooSymbol } from '../core/feeds.ts';
import { DAY, MIN, NY, addDays, dayOf, tradingDate, zoned } from '../core/time.ts';
import { call, q } from './db.ts';
import { storeBars } from './journal.ts';
import { get } from './store.ts';
/** Yahoo runs about ten minutes behind the market. */
export const LAG = 11 * MIN; const REACH = 6;
const seen = new Map<string, { at: number; tries: number }>(); let busy = false;
const ask = async (source: string, symbol: string, from: string, to: string): Promise<string> => { const r = await call('fresh_bars', { source, symbol, from, to }); if (r.status !== 200) throw Error(`${source} answered with status ${r.status}`); return r.body; };
const compact = (d: string): string => d.replaceAll('-', '');
/** Candles for the trades of the last days, without a key and without waiting for the evening: first Yahoo, then CNBC. Massive replaces them once the day is complete.
 *  Sent are the contract and the days, nothing about the trades. Returns the number of days that were filled. */
export async function freshBars(force = false): Promise<number> {
  if (busy || !get().s.network) return 0; busy = true; let filled = 0;
  try {
    const now = Date.now(), first = addDays(dayOf(now, NY), -REACH), days = new Map<string, { c: string; inst: string; d: string; need: number; extra?: boolean }>();
    for (const t of get().trades) { if (t.trading_date < first || get().instruments.get(t.instrument_id)?.asset_class !== 'future') continue; const k = `${t.contract_id}|${t.trading_date}`, need = Math.floor((t.exit_ts ?? t.entry_ts) / MIN) * MIN, x = days.get(k); if (x) x.need = Math.max(x.need, need); else days.set(k, { c: t.contract_id, inst: t.instrument_id, d: t.trading_date, need }); }
    /* The mini for every micro and the other way round, after the traded contracts. */
    for (const x of [...days.values()]) { const o = twin(x.c, x.inst), k = o && `${o.c}|${x.d}`; if (o && k && !days.has(k) && get().instruments.has(o.inst)) days.set(k, { ...o, d: x.d, need: x.need, extra: true }); }
    for (const [k, x] of days) {
      const cov = new Map((await q('SELECT day,source,status FROM market_data_coverage WHERE contract_id=?1 AND day>=?2 AND day<=?3', [x.c, addDays(x.d, -REACH), x.d])).map(r => [r.day as string, r])), own = cov.get(x.d), done = (d: string): boolean => { const r = cov.get(d); return r?.status === 'complete' && (d !== x.d || !FREE.has(r.source)); }; if (done(x.d)) continue;
      const a = zoned(addDays(x.d, -1), '18:00', NY), end = Math.min(zoned(x.d, '17:00', NY), now - LAG); if (x.need > now - LAG) continue; /* not published yet */
      const [m] = await q('SELECT max(ts) t FROM candles WHERE contract_id=?1 AND ts>=?2 AND ts<?3', [x.c, a, a + DAY]), gap = (m?.t ?? 0) < x.need, old = end - (m?.t ?? 0) > 30 * MIN || own?.source === 'CNBC'; if (!gap && !old) continue;
      const s = seen.get(k) ?? { at: 0, tries: 0 }; if (!force && now - s.at < pause(gap, s.tries) * MIN) continue; seen.set(k, { at: now, tries: s.tries + 1 });
      const keep = (rows: Bar[]): Bar[] => { const ok = new Map<string, boolean>(); return rows.filter(b => { const d = tradingDate(b.t); let v = ok.get(d); if (v === undefined) ok.set(d, v = d <= x.d && !done(d)); return v; }); }, has = (rows: Bar[]): boolean => rows.some(b => b.t >= x.need && tradingDate(b.t) === x.d);
      let rows: Bar[] = [], src = 0; const y = yahooSymbol(x.c, x.inst, get().instruments.get(x.inst)?.exchange ?? '');
      if (y) try { rows = keep(readYahoo(await ask('yahoo', y, String(zoned(addDays(x.d, -Math.min(5, get().s.preDays) - 1), '18:00', NY) / 1000), String(Math.floor(Math.min(now, a + DAY) / 1000))), y)); } catch { rows = []; /* the next source answers */ }
      if (gap && !has(rows)) { const c = cnbcSymbol(x.c, x.inst); if (c) try { const r = readCnbc(await ask('cnbc', c.symbol, `${compact(addDays(x.d, -1))}180000`, `${compact(x.d)}170000`), c.big).filter(b => tradingDate(b.t) === x.d && !done(x.d)); if (has(r)) { rows = r; src = -1; } } catch { /* tried again later, and Massive still follows */ } }
      if (!rows.length) continue; await storeBars(x.c, x.inst, rows, src); if (has(rows)) { if (!x.extra) filled++; seen.set(k, { at: now, tries: 0 }); }
    }
  } finally { busy = false; } return filled;
}
