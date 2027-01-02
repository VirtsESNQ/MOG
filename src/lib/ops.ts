import { create } from 'zustand';
import atlas from '../floor/atlas.json';
import { readNews, readWire, readPlanes, readQuakes, readSats, readStorms, type News, type Plane, type Quake, type Sat, type Storm } from '../core/orbit.ts';
import { call } from './db.ts';
import { get } from './store.ts';
/** What the war room knows. It asks only while someone is in there and has switched it on. The addresses are fixed in Rust and nothing is sent along. */
export type Land = [name: string, lon: number, lat: number, rings: number[][]];
export const LANDS = atlas as unknown as Land[], SPOTS = LANDS.map(([n, x, y]): [string, number, number] => [n, x, y]);
export type What = 'planes' | 'sats' | 'station' | 'quakes' | 'storms' | 'news' | 'bbc' | 'jazeera';
type State = { planes: Plane[]; sats: Sat[]; quakes: Quake[]; storms: Storm[]; news: News[]; at: Partial<Record<What, number>>; bad: Partial<Record<What, string>> };
export const useOps = create<State>(() => ({ planes: [], sats: [], quakes: [], storms: [], news: [], at: {}, bad: {} }));
/** Headlines about fighting come before the rest. */
const WAR = /\b(war|strikes?|air ?strikes?|missiles?|drones?|troops?|attacks?|navy|naval|warships?|army|military|cease-?fire|bomb\w*|nuclear|sanctions?|invasion|offensive|front ?line|rebels?|coup|hostages?)\b/i, wires: Partial<Record<What, News[]>> = {};
/** How long an answer stays fresh. Orbits hardly change, and their source asks for long pauses. */
const FRESH: Record<What, number> = { planes: 30_000, quakes: 300_000, news: 900_000, bbc: 600_000, jazeera: 600_000, storms: 3_600_000, sats: 6 * 3_600_000, station: 6 * 3_600_000 }, busy = new Set<What>(), tried: Partial<Record<What, number>> = {};
const keep = (k: 'sats' | 'station', body: string): void => { try { localStorage.setItem('mog.ops.' + k, JSON.stringify({ at: Date.now(), body })); } catch { /* full */ } }, had = (k: string): { at: number; body: string } | null => { try { return JSON.parse(localStorage.getItem('mog.ops.' + k) ?? 'null'); } catch { return null; } };
const take = (k: What, body: string, at: number): void => useOps.setState(s => { const now = { ...s.at, [k]: at }, bad = { ...s.bad, [k]: undefined };
  if (k === 'planes') return { planes: readPlanes(body), at: now, bad }; if (k === 'quakes') return { quakes: readQuakes(body), at: now, bad }; if (k === 'storms') return { storms: readStorms(body), at: now, bad }; if (k === 'news' || k === 'bbc' || k === 'jazeera') { const n = k === 'news' ? readNews(body, SPOTS) : readWire(body, k === 'bbc' ? 'BBC News' : 'Al Jazeera', SPOTS); wires[k] = n.filter(x => x.spot && Date.now() - x.at < 2 * 86_400_000); const all = Object.values(wires).flat(), war = (x: News): number => WAR.test(x.title) ? 1 : 0; return { news: all.sort((a, b) => war(b) - war(a) || b.at - a.at).slice(0, 60), at: now, bad }; }
  const l = k === 'station' ? readSats(body).filter(x => /^(ISS \(ZARYA\)|CSS \(TIANHE\))/.test(x.name)) : readSats(body); return { sats: [...new Map([...s.sats, ...l].map(x => [x.id, x])).values()], at: now, bad }; });
/** Asks for everything that has grown old. Called once a second from the room. */
export function watch(): void {
  if (!get().s.network || !get().s.warLive) return; const s = useOps.getState(), now = Date.now();
  for (const k of Object.keys(FRESH) as What[]) { if (busy.has(k) || now - (s.at[k] ?? 0) < FRESH[k] || now - (tried[k] ?? 0) < Math.min(FRESH[k], 60_000)) continue;
    if (k === 'sats' || k === 'station') { const h = had(k); if (h && now - h.at < FRESH[k]) { try { take(k, h.body, h.at); continue; } catch { /* asked again */ } } }
    busy.add(k); tried[k] = now; void call('world_feed', { what: k }).then(r => { if (r.status !== 200) throw Error(`Answer ${r.status}`); take(k, r.body, Date.now()); if (k === 'sats' || k === 'station') keep(k, r.body); }).catch(e => useOps.setState(x => ({ bad: { ...x.bad, [k]: String(e?.message ?? e) } }))).finally(() => busy.delete(k)); }
}
