import { create } from 'zustand';
import { CHAIN, FEED, GAMMA, OFFICIAL, gammaFor, kin, netGamma, official, readFeed, readGamma, readIndex, readSeries, readVol, type Ev, type Gamma } from '../core/daydata.ts';
import { profile } from '../core/options.ts';
import { headline } from '../film/news.ts';
import { DAY, NY, addDays, dayOf, hhmm, isTradingDay, zoned } from '../core/time.ts';
import { batch, call, q, type Stmt } from './db.ts';
import { get, refresh, set, setSetting } from './store.ts';
export const useDayData = create<{ busy: boolean; error: string }>(() => ({ busy: false, error: '' }));
const PLAN = 1, put = (e: Ev): Stmt => ({ sql: 'INSERT INTO economic_events(id,ts,name,importance,currency,forecast,previous,actual,source) VALUES(?1,?2,?3,?4,?5,?6,?7,?8,?9) ON CONFLICT(id) DO UPDATE SET ts=excluded.ts,name=excluded.name,importance=excluded.importance,forecast=excluded.forecast,previous=excluded.previous,actual=excluded.actual', params: [e.id, e.ts, e.name, e.importance, e.currency, e.forecast, e.previous, e.actual, e.source] });
/** Official entries step back as soon as the same release is known from another source on that day. swap replaces what an earlier download stored for that span. */
async function store(add: Ev[], swap?: [number, number]): Promise<void> {
  const hid = new Set(get().s.evHidden), old = await q<Ev>('SELECT * FROM economic_events'), key = (e: Ev): string => `${dayOf(e.ts, NY)}:${kin(e.name)}`, all = add.filter(e => !hid.has(e.id)), stale = old.filter(e => swap && [FEED, 'Forex Factory'].includes(e.source) && e.ts >= swap[0] && e.ts < swap[1]), out = new Set(stale.map(e => e.id)), known = new Set([...old.filter(e => !out.has(e.id)), ...all].filter(e => e.source !== OFFICIAL && kin(e.name)).map(key));
  const st = all.filter(e => e.source !== OFFICIAL || !known.has(key(e))).map(put), gone = old.filter(e => e.source === OFFICIAL && known.has(key(e))); await batch([...stale, ...gone].map(e => ({ sql: 'DELETE FROM economic_events WHERE id=?1', params: [e.id] } as Stmt)).concat(st));
}
type What = 'calendar' | 'gamma' | 'contracts' | 'vol' | 'index' | 'news'; const NAME: Record<What, string> = { calendar: FEED, gamma: GAMMA, contracts: CHAIN, vol: 'Cboe', index: FEED, news: 'Wikipedia' }, msg = (e: unknown): string => e instanceof Error ? e.message : String(e);
const ask = async (what: What, from?: string, to?: string): Promise<{ status: number; body: string }> => await call('day_data', { source: what, from: from ?? null, to: to ?? null }) as { status: number; body: string };
const fetched = async (what: What, from?: string, to?: string): Promise<string> => { const r = await ask(what, from, to); if (r.status === 429) throw Error(`${NAME[what]} is limiting requests right now. MOG tries again in an hour`); if (r.status !== 200) throw Error(`${NAME[what]} answered with ${r.status || 'an error'}`); return r.body; };
/** The service keeps about 90 days. The first run loads all of them, later runs only the days that can still change. */
async function calendar(full: boolean, t: string): Promise<void> {
  for (let a = addDays(t, full ? -88 : -4); a < addDays(t, 28); a = addDays(a, 29)) { const b = addDays(a, 29) < addDays(t, 28) ? addDays(a, 29) : addDays(t, 28), r = readFeed(await fetched('calendar', a, b)); if (r.length) await store(r.filter(e => e.ts < Date.parse(b)), [Date.parse(a), Date.parse(b)]); }
}
/** The clearing house only shows today's list, so MOG keeps one value and the gamma of every strike per session. It belongs to the last finished session; a value from the night is replaced once after 09:00. */
async function nasdaq(t: string, now: number): Promise<boolean> {
  let d = addDays(t, -1); while (!isTradingDay(d)) d = addDays(d, -1); const [old] = await q<{ updated_at: number }>("SELECT updated_at FROM market_gamma WHERE symbol='NDX' AND day=?1", [d]), nine = zoned(t, '09:00', NY), [lv] = await q('SELECT 1 x FROM options_levels WHERE id=?1', [`NDX:${d}`]); if (old && lv && (old.updated_at >= nine || now < nine)) return false;
  const [c, v, i] = await Promise.all([fetched('contracts'), fetched('vol'), fetched('index', d, addDays(d, 1))]), vol = readVol(v, d), price = readIndex(i, d); if (!vol || !price) throw Error(`Nasdaq gamma: no ${vol ? 'index price' : 'volatility'} for ${d} yet`);
  const rows = readSeries(c), g = netGamma(rows, d, price, vol), p = profile(rows, d, price, vol); if (!g) throw Error('Nasdaq gamma: too few open contracts in the list'); await batch([{ sql: 'INSERT OR REPLACE INTO market_gamma(symbol,day,gex,dix,price,source,updated_at) VALUES(?1,?2,?3,NULL,?4,?5,?6)', params: ['NDX', d, g.gex, g.price, CHAIN, now] }, ...(p ? [{ sql: 'INSERT OR REPLACE INTO options_levels(id,symbol,day,price,vol,data,source,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7,?8)', params: [`NDX:${d}`, 'NDX', d, price, vol, JSON.stringify(p), CHAIN, now] }] : [])]); return true;
}
let running = false;
/** Everything that is missing is tried again after ten minutes. A service that limits requests gets an hour. */
const TEN = DAY / 144, later = (now: number, e: unknown): number => /limiting/.test(msg(e)) ? now + 5 * TEN : now;
/** Fills events and gamma. The schedule is built in; the downloads run only while market data requests are on. */
export async function dayData(force = false): Promise<void> {
  if (running) return; const s = get().s; if (!s.dayData && !force) return; running = true; let changed = false; const errs: string[] = [];
  try {
    if (s.evPlan !== PLAN) { await store(official()); setSetting('evPlan', PLAN); changed = true; }
    if (s.network) {
      const now = Date.now(), last = s.dayFetch, next = { ...last }, [g] = await q<{ d: string | null }>("SELECT max(day) d FROM market_gamma WHERE symbol='SPX'"), t = dayOf(now, NY), full = !last.full; let want = hhmm(now, NY) >= '18:00' ? t : addDays(t, -1); while (!isTradingDay(want)) want = addDays(want, -1);
      const cal = now - (last.cal ?? 0) > (force ? DAY / 1440 : TEN), gam = force || (g?.d ?? '') < want && now - (last.gamma ?? 0) > TEN, nas = force || now - (last.ndx ?? 0) > TEN;
      if (cal || gam || nas) useDayData.setState({ busy: true });
      if (cal) { next.cal = now; try { await calendar(full, t); next.full = 1; changed = true; } catch (e) { next.cal = later(now, e); errs.push(msg(e)); } }
      if (gam) { next.gamma = now; try { const from = addDays(get().trades.reduce((m, x) => x.trading_date < m ? x.trading_date : m, t), -400), r = readGamma(await fetched('gamma')).filter(x => x.day >= from); await batch(r.map(x => ({ sql: 'INSERT OR REPLACE INTO market_gamma(symbol,day,gex,dix,price,source,updated_at) VALUES(?1,?2,?3,?4,?5,?6,?7)', params: [x.symbol, x.day, x.gex, x.dix, x.price, GAMMA, now] }))); changed = true; } catch (e) { next.gamma = later(now, e); errs.push(msg(e)); } }
      if (nas) { next.ndx = now; try { if (await nasdaq(t, now)) changed = true; } catch (e) { next.ndx = later(now, e); errs.push(msg(e)); } }
      if (cal || gam || nas) { setSetting('dayFetch', next); useDayData.setState({ error: errs.join('. ') }); }
    }
    if (changed) { await refresh(['economic_events']); set(x => ({ dataRev: x.dataRev + 1 })); }
  } catch (e) { useDayData.setState({ error: msg(e) }); } finally { running = false; useDayData.setState({ busy: false }); }
}
export const gammaRows = (): Promise<Gamma[]> => q<Gamma>('SELECT symbol,day,gex,dix,price FROM market_gamma ORDER BY day');
/** The headline of one past day, for Wrapped. It stays on this computer, so every day is asked for once. */
export async function dayNews(day: string): Promise<string | null> {
  const id = `headline:${day}`, [old] = await q<{ data: string }>('SELECT data FROM saved_items WHERE id=?1', [id]); if (old) return (JSON.parse(old.data) as { text: string | null }).text; const s = get().s; if (!s.network || !s.dayData || day >= dayOf(Date.now(), NY)) return null;
  const text = headline(await fetched('news', day)); await batch([{ sql: 'INSERT OR IGNORE INTO saved_items(id,kind,name,data,created_at) VALUES(?1,?2,?3,?4,?5)', params: [id, 'headline', day, JSON.stringify({ text }), Date.now()] }]); return text;
}
export { gammaFor };
