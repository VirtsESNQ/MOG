import type { Json, Trade } from '../core/types.ts';
import { create } from 'zustand';
import { DAY, MIN, NY, addDays, dayOf, hhmm, isTradingDay, zoned } from '../core/time.ts';
import { display } from '../core/importers.ts';
import { addBars, chain, closeFlow, levelsFor, moments, parse, type Levels, type OptFlow, type Snap } from '../core/options.ts';
import { batch, call, q } from './db.ts';
import { get, onPhone, set, setSetting } from './store.ts';
import { storeFlow } from './flow.ts';
/** Collects traded QQQ options for every day you traded, and real CME trades and the order book around each trade. Both need a free key of the user. */
export const useCollect = create<{ options: string; orders: string; busy: string; rev: number }>(() => ({ options: '', orders: '', busy: '', rev: 0 }));
const bump = (): void => { set(s => ({ dataRev: s.dataRev + 1 })); useCollect.setState(s => ({ rev: s.rev + 1 })); }, msg = (e: unknown): string => e instanceof Error ? e.message : String(e), has = (name: string): Promise<boolean> => call<boolean>('secret_exists', { name }).catch(() => false);
export const isNq = (t: { instrument_id: string }): boolean => /^M?NQ$/.test(t.instrument_id);
const alpaca = async (a: { what: 'options' | 'stock'; symbols: string; from: string; to: string; page?: string }): Promise<Json> => { const r = await call<{ status: number; body: string }>('alpaca', { page: null, ...a }); if (r.status === 401) throw Error('Alpaca does not accept the key. Save it again'); if (r.status === 403) throw Error('Alpaca refuses option data for this account'); if (r.status === 429) throw Error('Alpaca is limiting requests. MOG tries again later'); if (r.status !== 200) throw Error(`Alpaca answered with ${r.status || 'an error'}`); return JSON.parse(r.body) as Json; };
const iso = (t: number): string => new Date(t).toISOString().slice(0, 19) + 'Z';
async function optionsDay(day: string, now: number): Promise<boolean> {
  const from = iso(zoned(day, '09:30', NY)), end = Math.min(zoned(day, '16:15', NY), now - 16 * MIN), to = iso(end); if (end <= zoned(day, '09:40', NY)) return false;
  const st = ((await alpaca({ what: 'stock', symbols: '', from, to })).bars?.QQQ ?? []) as { l: number; h: number }[]; if (!st.length) return false; const o = { b: new Map<number, [number, number]>(), k: new Map<number, [number, number]>(), to: 0 };
  for (const names of chain(day, Math.min(...st.map(x => x.l)), Math.max(...st.map(x => x.h)))) { let page: string | undefined; for (let i = 0; i < 8; i++) { const r = await alpaca({ what: 'options', symbols: names.join(','), from, to, page }); addBars(o, r.bars, day); page = r.next_page_token ?? undefined; if (!page) break; } }
  if (!o.b.size) return false; await batch([{ sql: 'INSERT OR REPLACE INTO options_flow(id,symbol,day,data,source,updated_at) VALUES(?1,?2,?3,?4,?5,?6)', params: [`QQQ:${day}`, 'QQQ', day, JSON.stringify(closeFlow(o)), 'Alpaca', now] }]); return true;
}
/** Up to three days a minute, newest first. Today is refreshed, and a day without an answer tried again, every ten minutes. */
let optHold = 0;
async function options(force: boolean): Promise<void> {
  if (!force && Date.now() < optHold || !await has('alpaca')) return; const now = Date.now(), t = dayOf(now, NY), seen = { ...get().s.optFetch }, have = new Map((await q<{ day: string; updated_at: number }>("SELECT day,updated_at FROM options_flow WHERE symbol='QQQ'")).map(r => [r.day, r.updated_at])), days = new Set(get().trades.filter(x => isNq(x) && x.trading_date >= '2024-02-05').map(x => x.trading_date)); if (hhmm(now, NY) >= '09:57') days.add(t);
  const need = [...days].filter(d => isTradingDay(d) && d <= t && (have.get(d) ?? 0) < Math.min(zoned(d, '16:32', NY), now - 10 * MIN) && (force || now - (seen[d] ?? 0) > 10 * MIN)).sort((a, b) => (seen[a] ?? 0) - (seen[b] ?? 0) || (a < b ? 1 : -1)).slice(0, 3); if (!need.length) return;
  useCollect.setState({ busy: 'Loading options flow' }); let any = false; try { for (const d of need) { seen[d] = now; any = await optionsDay(d, now) || any; } useCollect.setState({ options: '' }); } catch (e) { optHold = now + (/limiting/.test(msg(e)) ? 60 : 10) * MIN; useCollect.setState({ options: msg(e) }); } finally { setSetting('optFetch', Object.fromEntries(Object.entries(seen).filter(x => now - x[1] < DAY))); if (any) bump(); }
}
const SOURCE = 'Databento', DELAY = DAY + 60 * MIN;
/** Real trades from 30 minutes before the entry to ten after the exit, then the order book. The native side asks for the price first and keeps the limit. */
export async function loadOrders(t: Trade, on: (s: string) => void = () => 0): Promise<{ usd: number; prints: number; book: number }> {
  if (!get().s.network) throw Error('Market data requests are off. Turn them on in Data Center.'); if (!t.exit_ts) throw Error('Close the trade first'); const a = Math.floor(t.entry_ts / MIN) * MIN - 30 * MIN, z = Math.min(Math.ceil(t.exit_ts / MIN) * MIN + 10 * MIN, a + 6 * 60 * MIN), sym = display(t.contract_id); let usd = 0, prints = 0, n = 0;
  const [cov] = await q("SELECT 1 x FROM flow_coverage WHERE contract_id=?1 AND method='side' AND from_ts<=?2 AND to_ts>=?3", [t.contract_id, a, z]), [bk] = await q('SELECT 1 x FROM book WHERE trade_id=?1', [t.id]);
  if (!cov) { on('Loading trades'); const r = await call<{ cells: number[][]; prints: number; usd: number }>('cme_trades', { symbol: sym, from: a, to: z }); if (!r.cells.length) throw Error('Databento has no trades for this time'); usd += r.usd; prints = r.prints; await storeFlow(t.contract_id, t.instrument_id, r.cells.map(([ts, price, bid, ask]) => ({ ts: ts!, price: price!, bid: bid!, ask: ask! })), 'side', SOURCE, r.prints, [a, z]); }
  if (!bk) { on('Loading the order book'); const r = await call<{ book: Snap[]; usd: number }>('cme_book', { symbol: sym, times: moments(t.entry_ts, t.exit_ts) }); usd += r.usd; n = r.book.length; if (n) await batch([{ sql: 'INSERT OR REPLACE INTO book(trade_id,contract_id,data,source,updated_at) VALUES(?1,?2,?3,?4,?5)', params: [t.id, t.contract_id, JSON.stringify(r.book), SOURCE, Date.now()] }]); }
  bump(); return { usd, prints, book: n };
}
/** One trade per minute, newest first, a day after it closed. A trade that failed is tried again after ten minutes, or after a day when the attempt already used credit, so repeated attempts cannot eat it up. */
async function orders(): Promise<void> {
  const s = get().s, now = Date.now(); /* The Mac collects by itself. A phone doing the same would pay twice. */ if (onPhone() || !s.dbAuto || !await has('databento')) return; const done = new Set((await q<{ id: string }>('SELECT trade_id id FROM book')).map(r => r.id)), t = get().trades.filter(x => x.exit_ts && x.exit_ts < now - DELAY && !done.has(x.id) && now - (s.dbFail[x.id] ?? 0) > 10 * MIN && /^[A-Z0-9]+[FGHJKMNQUVXZ]\d\d?$/.test(x.contract_id)).sort((a, b) => (s.dbFail[a.id] ?? 0) - (s.dbFail[b.id] ?? 0) || b.entry_ts - a.entry_ts)[0]; if (!t) return; const before = (await spent()).usd;
  useCollect.setState({ busy: 'Loading order book' }); try { await loadOrders(t); useCollect.setState({ orders: '' }); } catch (e) { const m = msg(e), all = /limit of|six months|used up|accept the key/.test(m), paid = (await spent()).usd > before, n = { ...get().s.dbFail, [t.id]: paid ? now + DAY : now }; useCollect.setState({ orders: m }); setSetting('dbFail', n); if (all) hold = now + 10 * MIN; }
}
let running = false, hold = 0; export const retryOrders = (): void => { hold = 0; setSetting('dbFail', {}); };
export async function collect(force = false): Promise<void> { if (running || !get().s.network) return; running = true; try { await options(force); if (force || Date.now() > hold) await orders(); } catch (e) { useCollect.setState({ options: msg(e) }); } finally { running = false; useCollect.setState({ busy: '' }); } }
export const levelRows = async (): Promise<Levels[]> => parse<Levels['p']>(await q('SELECT day,price,vol,data FROM options_levels ORDER BY day')) as unknown as Levels[];
/** The levels known before the open, with the distance between the future and the index at that close. basis is null without a candle of the contract. */
export async function levelsOn(contract: string, day: string): Promise<(Levels & { basis: number | null }) | null> { const rows = await q('SELECT day,price,vol,data FROM options_levels WHERE day<?1 AND day>=?2', [day, addDays(day, -6)]), l = levelsFor(rows as { day: string }[], day) as Json | null; if (!l) return null; const c = zoned(l.day, '16:00', NY), [b] = await q<{ c: number }>('SELECT c FROM candles WHERE contract_id=?1 AND ts<?2 AND ts>=?3 ORDER BY ts DESC LIMIT 1', [contract, c, c - 20 * MIN]); return { day: l.day, price: l.price, vol: l.vol, p: JSON.parse(l.data), basis: b ? b.c - l.price : null }; }
export const flowOn = async (day: string): Promise<OptFlow | null> => { const [r] = await q("SELECT data FROM options_flow WHERE id=?1", [`QQQ:${day}`]); return r ? JSON.parse(r.data) : null; };
export const bookOf = async (id: string): Promise<Snap[] | null> => { const [r] = await q('SELECT data FROM book WHERE trade_id=?1', [id]); return r ? JSON.parse(r.data) : null; };
export const spent = async (): Promise<{ usd: number; n: number }> => { const [r] = await q("SELECT coalesce(sum(usd),0) usd, (SELECT count(*) FROM book) n FROM data_spend WHERE provider='databento'"); return r as { usd: number; n: number }; };
