import { create } from 'zustand';
import { boardOf, clean, figure, gift, newCode, readGift, type Board, parts, readBoard, readCode, readSpot, roomOf, tradesOf, type Level, type Row } from '../core/visit.ts';
import { fromB64, pack, seal, toB64, unseal, type Keys } from '../core/phone.ts';
import type { Bar, Trade } from '../core/types.ts';
import { display } from '../core/importers.ts';
import { call, q } from './db.ts';
import { asR } from './format.ts';
import { tradeBars } from './journal.ts';
import { counted, get } from './store.ts';
/** Visits on the trading floor: two copies of MOG talk to each other directly. A public relay only passes on two short sealed notes, so that they find each other. */
export type Guest = { id: string; name: string; look: string; in: boolean };
type State = { mode: '' | 'host' | 'guest'; code: string; level: Level; status: '' | 'looking' | 'waiting' | 'in'; error: string; host: string; money: boolean; people: Guest[]; trades: Trade[]; left: number; /** A journal from a file: when it was made. Nobody is home. */ made: number };
const START: State = { mode: '', code: '', level: 'r', status: '', error: '', host: '', money: false, people: [], trades: [], left: 0, made: 0 };
export const useVisit = create<State>(() => START);
const put = useVisit.setState, now = useVisit.getState;
/** The floor listens here: where people are, what they say, and who left. */
export const floorEnd: { at?: (id: string, x: number, z: number, yaw: number) => void; say?: (id: string, s: string) => void; wave?: (id: string) => void } = {};
type Wire = { pc: RTCPeerConnection; ch: RTCDataChannel | null; id: string; buf: string[]; seen: number; strikes: number };
const ICE: RTCConfiguration = { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }] }, MAX = 4, wires = new Map<string, Wire>();
let bars = new Map<string, Bar[]>(), run = 0, room: { k: Keys; box: string } | null = null, me = { name: '', look: 'Focused' };
export const visitBars = (id: string): Bar[] => bars.get(id) ?? [];
const pause = (ms: number): Promise<void> => new Promise(f => setTimeout(f, ms));
type Note = { t: 'offer' | 'answer'; id: string; sdp: string; at: number };
const post = async (n: Note): Promise<void> => call('visit_post', { box: room!.box, body: toB64(await seal(room!.k, 'visit', n)) });
/** The relay forgets after two minutes. The clocks of both computers may be wrong, so there is more room here. Every code is new. */
async function read(): Promise<Note[]> { const l = await call<string[]>('visit_poll', { box: room!.box }), o: Note[] = []; for (const s of l) try { const n = await unseal<Note>(room!.k, 'visit', fromB64(s)); if ((n.t === 'offer' || n.t === 'answer') && /^[a-z0-9-]{8,40}$/.test(n.id) && typeof n.sdp === 'string' && Math.abs(Date.now() - n.at) < 30 * 60_000) o.push(n); } catch { /* not for us */ } return o; }
/** Waits until the computer knows under which addresses it can be reached. */
const ready = (pc: RTCPeerConnection): Promise<string> => new Promise(f => { const done = (): void => { clearTimeout(t); f(pc.localDescription!.sdp); }, t = setTimeout(done, 3500); if (pc.iceGatheringState === 'complete') done(); else pc.onicegatheringstatechange = () => { if (pc.iceGatheringState === 'complete') done(); }; });
const tell = (w: Wire | undefined, v: unknown): void => { if (w?.ch?.readyState === 'open' && w.ch.bufferedAmount < 2_000_000) w.ch.send(JSON.stringify(v)); };
const all = (v: unknown, but = ''): void => { for (const g of now().people) if (g.in && g.id !== but) tell(wires.get(g.id), v); };
const log = (what: string): void => void q("SELECT 1").then(() => call('db_batch', { stmts: [{ sql: 'INSERT INTO network_log(ts,url,status,bytes,error) VALUES(?1,?2,200,0,NULL)', params: [Date.now(), what] }] })).catch(() => 0);
function drop(id: string): void { const w = wires.get(id); if (!w) return; wires.delete(id); try { w.ch?.close(); w.pc.close(); } catch { /* gone already */ } const was = now().people.find(g => g.id === id); put(s => ({ people: s.people.filter(g => g.id !== id) })); if (was?.in) all({ t: 'out', id }); }

/** What the walls show to a friend. Candles only for the newest trades, in small. */
async function paint(level: Level): Promise<{ board: Board; left: number }> {
  const l = counted(get().trades), { board, left } = boardOf(l, level, t => clean(display(t.contract_id), 16) || 'Trade');
  const by = new Map(l.map(t => [`${t.entry_ts}|${t.exit_ts}`, t])); for (const r of board.rows.slice(0, 30)) { const t = by.get(`${r.a}|${r.b}`); if (!t) continue; const pad = Math.max(20 * 60000, (r.b - r.a) * .4), b = (await tradeBars(t).catch(() => [] as Bar[])).filter(x => x.t >= r.a - pad && x.t <= r.b + pad); if (b.length) { r.c0 = b[0]!.t; r.c = pack(b) as Row['c']; } }
  return { board, left };
}
async function sendBoard(w: Wire): Promise<void> {
  const { board, left } = await paint(now().level); put({ left });
  const p = parts(JSON.stringify(board)); for (let i = 0; i < p.length; i++) { while ((w.ch?.bufferedAmount ?? 0) > 500_000) await pause(30); tell(w, { t: 'board', i, n: p.length, d: p[i] }); }
}
/** One file that opens in any browser. The journal inside is sealed with the code, and nothing is sent anywhere. */
export async function fileFor(name: string, look: string, level: Level): Promise<{ html: string; code: string; left: number; n: number }> {
  const code = newCode(), { board, left } = await paint(level), r = await fetch('/visit.txt'), page = r.ok ? await r.text() : ''; if (!page.includes('<!--journal-->')) throw Error('The page for the browser is missing in this copy of MOG.');
  const s = await gift(code, { name: clean(name, 24) || 'Friend', look: figure(look), at: Date.now(), board }); return { html: page.replace('<!--journal-->', () => `<script type="text/plain" id="journal">${s}</script>`), code, left, n: board.rows.length };
}
/** What a friend shows, on the walls. */
const hang = (b: Board): void => { bars = new Map(b.rows.flatMap((r, i) => r.c ? [[`visit-${i}`, r.c.map(([t, o, h, l, c]) => ({ t: r.c0! + t * 60000, o, h, l, c, v: 0 }) as Bar)] as [string, Bar[]]] : [])); asR.on = !b.money; put({ trades: tradesOf(b), money: b.money }); };
/** Opens the journal of such a file. False when the code belongs to something else. */
export async function openFile(s: string, text: string): Promise<boolean> { const code = readCode(text), g = code && await readGift(code, s); if (!g) return false; leaveVisit(); run++; hang(g.board); put({ mode: 'guest', status: 'in', code: '', host: g.name, made: g.at, people: [{ id: 'host', name: g.name, look: g.look, in: true }] }); return true; }
function listen(w: Wire, f: (m: any) => void): void { w.ch!.onmessage = e => { w.seen = Date.now(); if (typeof e.data !== 'string' || e.data.length > 70_000) return; let m: any; try { m = JSON.parse(e.data); } catch { return; } if (m && typeof m === 'object') try { f(m); } catch (x) { console.warn(x); } }; }

/** Host: someone has the code and is connected. They see nothing until the door is opened. */
async function knock(n: Note, turn: number): Promise<void> {
  if (wires.has(n.id) || wires.size >= MAX) return; const pc = new RTCPeerConnection(ICE), w: Wire = { pc, ch: null, id: n.id, buf: [], seen: Date.now(), strikes: 0 }; wires.set(n.id, w);
  pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') drop(n.id); };
  pc.ondatachannel = e => { if (w.ch) return e.channel.close(); w.ch = e.channel; w.ch.onclose = () => drop(n.id); listen(w, m => {
    const g = now().people.find(x => x.id === n.id);
    if (m.t === 'hi' && !g) { put(s => ({ people: [...s.people, { id: n.id, name: clean(m.name, 24) || 'Friend', look: figure(m.look), in: false }] })); return; } if (!g?.in) return;
    if (m.t === 'at') { const p = readSpot(m); if (p) { floorEnd.at?.(n.id, p.x, p.z, p.y); all({ t: 'at', id: n.id, ...p }, n.id); } } else if (m.t === 'say') { const s = clean(m.s, 140); if (s) { floorEnd.say?.(n.id, s); all({ t: 'say', id: n.id, s }, n.id); } } else if (m.t === 'wave') { floorEnd.wave?.(n.id); all({ t: 'wave', id: n.id }, n.id); } }); };
  try { await pc.setRemoteDescription({ type: 'offer', sdp: n.sdp }); await pc.setLocalDescription(await pc.createAnswer()); const sdp = await ready(pc); if (run !== turn) return drop(n.id); await post({ t: 'answer', id: n.id, sdp, at: Date.now() }); } catch (e) { drop(n.id); throw e; }
  setTimeout(() => { if (w.ch?.readyState !== 'open') drop(n.id); }, 40_000);
}
export function letIn(id: string): void { const w = wires.get(id), g = now().people.find(x => x.id === id); if (!w || !g || g.in) return; const rest = now().people.filter(x => x.in).map(({ id, name, look }) => ({ id, name, look })); put(s => ({ people: s.people.map(x => x.id === id ? { ...x, in: true } : x) })); tell(w, { t: 'in', name: me.name, look: me.look, money: now().level === 'all', people: rest }); all({ t: 'new', id, name: g.name, look: g.look }, id); log('Visit: a friend sees the journal'); void sendBoard(w); }
export function sendAway(id: string): void { tell(wires.get(id), { t: 'no' }); setTimeout(() => drop(id), 150); }
/** Host: opens the door with a new code. It works until the door is closed. */
export async function openDoor(name: string, look: string, level: Level): Promise<void> {
  leaveVisit(); const turn = ++run, code = newCode(); me = { name: clean(name, 24) || 'Friend', look: figure(look) }; put({ ...START, mode: 'host', code, level, status: 'looking' }); room = await roomOf(code); let bad = 0;
  void (async () => { while (run === turn) { try { const l = await read(); if (run !== turn) return; for (const n of l) if (n.t === 'offer' && !seen.has(n.id)) { seen.add(n.id); void knock(n, turn).catch(e => put({ error: String((e as Error).message ?? e) })); } bad = 0; if (now().error) put({ error: '' }); } catch (e) { if (run === turn && ++bad > 2) put({ error: String((e as Error).message ?? e) }); } for (const w of wires.values()) if (Date.now() - w.seen > 45_000) drop(w.id); await pause(bad ? 15_000 : 7000); } })();
}
const seen = new Set<string>();
/** Guest: knocks at the door of a friend. */
export async function visit(text: string, name: string, look: string): Promise<void> {
  const code = readCode(text); if (!code) throw Error('This code is not complete. It has 12 letters and numbers.');
  leaveVisit(); const turn = ++run; me = { name: clean(name, 24) || 'Friend', look: figure(look) }; put({ ...START, mode: 'guest', code, status: 'looking' }); const fail = (s: string): void => { if (run === turn) { leaveVisit(); put({ error: s }); } };
  try {
    room = await roomOf(code); const id = crypto.randomUUID(), pc = new RTCPeerConnection(ICE), w: Wire = { pc, ch: pc.createDataChannel('mog'), id, buf: [], seen: Date.now(), strikes: 0 }; wires.set('host', w);
    w.ch!.onopen = () => { put({ status: 'waiting' }); tell(w, { t: 'hi', name: me.name, look: me.look }); }; w.ch!.onclose = () => fail(now().status === 'in' ? 'The visit is over.' : 'The door stayed closed.');
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') fail('No direct connection between both networks. Try a phone hotspot, or ask for the file for the browser.'); };
    listen(w, m => {
      if (m.t === 'no') return fail('Your friend did not open the door.');
      if (m.t === 'in') { const l = Array.isArray(m.people) ? m.people.slice(0, MAX) : []; put({ status: 'in', host: clean(m.name, 24) || 'Friend', money: m.money === true, people: [{ id: 'host', name: clean(m.name, 24) || 'Friend', look: figure(m.look), in: true }, ...l.map((g: any) => ({ id: clean(g?.id, 40), name: clean(g?.name, 24) || 'Friend', look: figure(g?.look), in: true }))] }); log('Visit: a friend’s journal was opened'); return; }
      if (now().status !== 'in') return; const from = m.id ? clean(m.id, 40) : 'host';
      if (m.t === 'board' && Number.isInteger(m.i) && Number.isInteger(m.n) && m.n > 0 && m.n < 400 && m.i >= 0 && m.i < m.n && typeof m.d === 'string') { if (m.i === 0) w.buf = []; w.buf[m.i] = m.d; if (m.i === m.n - 1) { const b = readBoard(JSON.parse(w.buf.join(''))); w.buf = []; hang(b); } }
      else if (m.t === 'at') { const p = readSpot(m); if (p) floorEnd.at?.(from, p.x, p.z, p.y); } else if (m.t === 'say') { const s = clean(m.s, 140); if (s) floorEnd.say?.(from, s); } else if (m.t === 'wave') floorEnd.wave?.(from);
      else if (m.t === 'new') put(s => ({ people: [...s.people.filter(g => g.id !== from), { id: from, name: clean(m.name, 24) || 'Friend', look: figure(m.look), in: true }].slice(0, MAX + 1) })); else if (m.t === 'out') put(s => ({ people: s.people.filter(g => g.id !== from) }));
    });
    await pc.setLocalDescription(await pc.createOffer()); const sdp = await ready(pc); if (run !== turn) return; await post({ t: 'offer', id, sdp, at: Date.now() });
    for (let i = 0; i < 12 && run === turn; i++) { await pause(i < 5 ? 2500 : 5000); const a = (await read()).find(n => n.t === 'answer' && n.id === id); if (run !== turn) return; if (a) { await pc.setRemoteDescription({ type: 'answer', sdp: a.sdp }); void (async () => { await pause(25_000); if (run === turn && now().status === 'looking') fail('No direct connection between both networks. Try a phone hotspot, or ask for the file for the browser.'); })(); return; } }
    fail('Nobody answered. Your friend has to open the door first, and the code changes every time.');
  } catch (e) { fail(String((e as Error).message ?? e)); }
}
/** Where I stand, several times a second. */
export const here_ = (x: number, z: number, y: number): void => { const r = (n: number): number => Math.round(n * 100) / 100, m = { t: 'at', x: r(x), z: r(z), y: r(y) }; if (now().mode === 'host') all(m); else if (now().status === 'in') tell(wires.get('host'), m); };
export const sayThere = (s: string): void => { const m = { t: 'say', s: clean(s, 140) }; if (!m.s) return; if (now().mode === 'host') all(m); else tell(wires.get('host'), m); };
export const waveThere = (): void => { if (now().mode === 'host') all({ t: 'wave' }); else tell(wires.get('host'), { t: 'wave' }); };
/** Closes the door or goes home. What the friend showed is forgotten. */
export function leaveVisit(): void { run++; for (const id of [...wires.keys()]) { const w = wires.get(id)!; wires.delete(id); if (w.ch) w.ch.onclose = null; w.pc.onconnectionstatechange = null; try { w.ch?.close(); w.pc.close(); } catch { /* gone */ } } seen.clear(); bars = new Map(); room = null; asR.on = false; put(START); }
