import type { Json, Trade } from '../core/types.ts';
import { MIN } from '../core/time.ts';
import { display } from '../core/importers.ts';
import { cells, parseFlow, type Cell, type Method } from '../core/flow.ts';
import { batch, call, q, uid } from './db.ts';
import { get, set } from './store.ts';
import { addContract, loadBars, massive, readGrid, resolveContract } from './journal.ts';
export type Cover = { from_ts: number; to_ts: number; method: Method; source: string; prints: number };
export const flowCover = (c: string, from: number, to: number): Promise<Cover[]> => q<Cover>('SELECT * FROM flow_coverage WHERE contract_id=?1 AND to_ts>?2 AND from_ts<?3 ORDER BY updated_at DESC', [c, from, to]);
export const flowCells = (c: string, from: number, to: number): Promise<Cell[]> => q<Cell>('SELECT ts,price,bid,ask FROM flow WHERE contract_id=?1 AND ts>=?2 AND ts<?3 ORDER BY ts,price', [c, from, to]);
/** Replaces the covered minutes, so loading the same hour twice never doubles the volume. */
export async function storeFlow(contract: string, inst: string, c: Cell[], method: Method, source: string, prints: number, span?: [number, number]): Promise<void> {
  if (!c.length) return; const a = span?.[0] ?? c.reduce((m, x) => Math.min(m, x.ts), Infinity), z = span?.[1] ?? c.reduce((m, x) => Math.max(m, x.ts), 0) + MIN, mins = [...new Set(c.map(x => x.ts))], st = [addContract(contract, inst), span ? { sql: 'DELETE FROM flow WHERE contract_id=?1 AND ts>=?2 AND ts<?3', params: [contract, a, z] } : { sql: 'DELETE FROM flow WHERE contract_id=?1 AND ts IN (SELECT value FROM json_each(?2))', params: [contract, JSON.stringify(mins)] }];
  for (let i = 0; i < c.length; i += 20000) st.push({ sql: "INSERT INTO flow SELECT ?1,json_extract(value,'$[0]'),json_extract(value,'$[1]'),json_extract(value,'$[2]'),json_extract(value,'$[3]') FROM json_each(?2) WHERE 1 ON CONFLICT(contract_id,ts,price) DO UPDATE SET bid=excluded.bid,ask=excluded.ask", params: [contract, JSON.stringify(c.slice(i, i + 20000).map(x => [x.ts, x.price, x.bid, x.ask]))] });
  st.push({ sql: 'DELETE FROM flow_coverage WHERE contract_id=?1 AND from_ts>=?2 AND to_ts<=?3', params: [contract, a, z] }, { sql: 'INSERT INTO flow_coverage VALUES(?1,?2,?3,?4,?5,?6,?7,?8)', params: [uid(), contract, a, z, method, source, prints, Date.now()] }); await batch(st); set(s => ({ dataRev: s.dataRev + 1 }));
}
export async function importFlow(name: string, bytes: Uint8Array<ArrayBuffer>, contract: string, tz: string): Promise<{ n: number; method: Method; errors: number }> { const { grid } = await readGrid(name, bytes), p = parseFlow(grid, tz); if (!p.cells.length) throw Error('No usable rows were found in this file'); const r = resolveContract(contract, p.cells[0]!.ts); if (!r || (r.inst.asset_class === 'future' && r.id === r.inst.id)) throw Error('Enter the exact contract, for example NQH7'); await storeFlow(r.id, r.inst.id, p.cells, p.method, name, p.prints.length || p.cells.length); return { n: p.prints.length || p.cells.length, method: p.method, errors: p.errors }; }
/** Executed trades around one entry from Massive. Runs only on request, sends the contract and the time span, nothing about the trade itself. */
export async function fetchFlow(t: Trade, before = 20, after = 10, on: (n: number) => void = () => 0): Promise<number> {
  if (!get().s.network) throw Error('Market data requests are off. Turn them on in Data Center.'); if (!await call('secret_exists', { name: 'massive' })) throw Error('Save your Massive key in Data Center first.');
  const a = Math.floor(t.entry_ts / MIN) * MIN - before * MIN, z = Math.min(Date.now(), Math.ceil((t.exit_ts ?? t.entry_ts) / MIN) * MIN + after * MIN), bars = await loadBars(t.contract_id, a, z), tk = display(t.contract_id), into = new Map<string, Cell>(), st = { last: NaN, dir: 0 }; let path = `/futures/v1/trades/${tk}?timestamp.gte=${a}000000&timestamp.lt=${z}000000&limit=50000&sort=timestamp.asc`, n = 0, k = 1;
  for (let i = 0; path && i < 40; i++) { let r: Json; try { r = await massive(path); } catch (e) { if (/40[13]/.test(String(e))) throw Error('Your Massive plan does not include futures trades. Their documentation lists them from the Futures Developer plan. MOG never upgrades anything, you can import a file instead.'); throw e; }
    const l = (r.results ?? []) as Json[]; if (l.some(x => x.ticker && x.ticker !== tk)) throw Error('Massive returned a different contract'); if (!i && l.length && bars.length) { const ref = bars[0]!.c, q0 = l[0]!.price / ref; if (Math.abs(q0 / t.pv - 1) < .05 && t.pv !== 1) k = t.pv; else if (Math.abs(q0 - 1) > .05) throw Error('The prices do not match your candles, so nothing was stored'); }
    cells(l.map(x => ({ ts: Math.floor(x.timestamp / 1e6), p: Math.round(x.price / k * 1e4) / 1e4, q: +x.size })), into, st); n += l.length; on(n); path = r.next_url ? r.next_url.replace(/^https?:\/\/[^/]+/, '').replace(/([?&])apiKey=[^&]*/i, '$1') : ''; }
  if (path) throw Error('There are too many trades in this span'); if (!n) throw Error('Massive has no trades for this time'); await storeFlow(t.contract_id, t.instrument_id, [...into.values()], 'tick', 'Massive', n, [a, z]); return n;
}
