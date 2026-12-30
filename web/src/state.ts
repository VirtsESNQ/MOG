import { create } from 'zustand';
import type { Json } from '../../src/core/types.ts';
import { isRef, isUpload, preview, sameRef, type Seen, type Upload } from '../../src/core/upload.ts';
import { derive, fromB64, isEdit, overlay, queue, readKey, readUploadKey, seal, unseal, uploadKey, type Edit, type Keys, type Slim, type Snap } from '../../src/core/phone.ts';
import { dayOf, NY } from '../../src/core/time.ts';
type Saved = { v: string; b: Uint8Array };
type Waiting = { k: string; u: Upload };
type S = { ready: boolean; /** Opened with a link that can only upload. */ up: string | null; /** Uploaded files the Mac has not imported yet, and the trades in them. */ files: Waiting[]; fresh: { trades: Slim[]; files: Seen[] }; key: string | null; snap: Snap | null; edits: Edit[]; tried: string[]; sent: string[]; /** Changes from other devices that the Mac has not picked up yet. */ others: Edit[]; error: string; busy: boolean; last: number };
export const useApp = create<S>(() => ({ ready: false, up: null, files: [], fresh: { trades: [], files: [] }, key: null, snap: null, edits: [], tried: [], sent: [], others: [], error: '', busy: false, last: 0 }));
const get = useApp.getState, set = useApp.setState;
/** On iPhone and iPad the Home Screen app has its own storage and needs the link once more. */
export const touch = /iPhone|iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
export const installed = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
/* Everything is kept in one small table on the phone. */
const db = new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('mog', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const kv = async <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest): Promise<T> => { const d = await db; return new Promise((ok, no) => { const t = d.transaction('kv', mode), r = f(t.objectStore('kv')); t.oncomplete = () => ok(r.result as T); t.onerror = t.onabort = () => no(t.error); }); };
const load = <T>(k: string): Promise<T | undefined> => kv('readonly', s => s.get(k)), save = (k: string, v: unknown): Promise<void> => kv('readwrite', s => s.put(v, k));
let keys: Keys | null = null, wq: Promise<unknown> = Promise.resolve(), pend = 0;
type Q = Pick<S, 'edits' | 'tried' | 'sent'>; const none: Q = { edits: [], tried: [], sent: [] }, only = ({ edits, tried, sent }: Q): Q => ({ edits, tried, sent });
/** Changes the waiting list on screen at once and then in storage, read and written in one step, so two open tabs never overwrite each other. */
const mut = (f: (q: Q) => Q): Promise<unknown> => { set(f(only(get()))); pend++; return wq = wq.then(async () => { const d = await db; let out: Q = none; await new Promise<void>((ok, no) => { const t = d.transaction('kv', 'readwrite'), s = t.objectStore('kv'), r = s.get('edits'); r.onsuccess = () => { out = f(only({ ...none, ...r.result })); s.put(out, 'edits'); }; t.oncomplete = () => ok(); t.onerror = t.onabort = () => no(t.error); }); if (pend === 1) set(out); }).catch(() => set({ error: 'This device could not save the change. Check its free storage.' })).finally(() => { pend--; }); };
const settle = (s: Snap): void => { const done = new Set(s.acks); set({ snap: s }); void mut(q => ({ edits: q.edits.filter(e => !done.has(e.id)), tried: q.tried.filter(x => !done.has(x)), sent: q.sent.filter(x => !done.has(x)) })); };
/** Works out the trades of waiting files again, whenever the files or the journal change. */
let turn = 0; const unpack = async (): Promise<void> => { const n = ++turn, { files, snap } = get(); const fresh = snap && files.length ? await preview(files.map(x => x.u), snap) : { trades: [], files: [] }; if (n === turn) set({ fresh }); };
const colors = (s: Snap): void => { for (const k of ['accent', 'profit', 'loss'] as const) if (/^#[0-9a-f]{6}$/i.test(s.colors[k])) document.documentElement.style.setProperty('--' + k, s.colors[k]); };

async function open(key: string): Promise<void> { keys = await derive(key); set({ key }); set({ others: await load<Edit[]>('others') ?? [], files: await load<Waiting[]>('files') ?? [] }); const b = await load<Saved>('snap'); if (b) try { const s = await unseal<Snap>(keys, 'snap', b.b); colors(s); settle(s); await unpack(); } catch { await save('snap', undefined); } }
export async function start(): Promise<void> {
  const up = readUploadKey(location.hash); if (up) { keys = await derive(up); set({ up, ready: true }); return; }
  try {
    const hash = readKey(location.hash), had = await load<string>('key'), e = await load<Pick<S, 'edits' | 'tried' | 'sent'>>('edits'); if (e) set(e);
    if (hash && hash !== had) await use(hash); else if (had) await open(had);
    // On the Home Screen the key is stored, so it leaves the address. In Safari on iPhone and iPad it stays until the app is added.
    if (hash && (installed || !touch)) history.replaceState(null, '', '/');
  } catch { set({ error: 'This browser does not let MOG store anything. Private tabs do not work.' }); }
  set({ ready: true }); void sync();
}
export async function use(key: string): Promise<void> { const old = await load<string>('key'); if (old && old !== key) { await save('snap', undefined); await save('others', undefined); await save('files', undefined); set({ snap: null, others: [], files: [], fresh: { trades: [], files: [] } }); await mut(() => none); } await save('key', key); await open(key); }
export async function forget(): Promise<void> { for (const k of ['key', 'snap', 'edits', 'others', 'files']) await save(k, undefined); keys = null; history.replaceState(null, '', '/'); set({ key: null, snap: null, ...none, others: [], files: [], fresh: { trades: [], files: [] }, error: '', last: 0 }); }

const api = (method: string, what: string, body?: BodyInit): Promise<Response> => fetch('/api/sync?what=' + what, { method, body, cache: 'no-store', credentials: 'omit', headers: { authorization: 'Bearer ' + keys!.token, /* Netlify drops binary bodies without a type. */ ...(body ? { 'content-type': 'application/octet-stream' } : {}) } });
export const newUpload = (name: string, text: string): Upload => ({ id: crypto.randomUUID(), at: Date.now(), name: name.slice(-200), text });
export async function sendFile(u: Upload): Promise<void> {
  if (!keys) return; let r: Response; const b = await seal(keys, 'file', u); try { r = await api('POST', 'files', b); } catch { throw Error('No connection. The file was not uploaded.'); }
  if (!r.ok) throw Error(r.status === 401 && get().up ? 'This upload link is no longer valid. Ask for a new one.' : r.status === 413 ? 'This file is too large. Export a shorter period.' : r.status === 429 ? 'Too many files are waiting. Open MOG on the Mac.' : why(r.status)); if (!get().up) await sync();
}
export async function drop(k: string): Promise<void> { try { const r = await api('DELETE', 'box', JSON.stringify([k])); if (!r.ok) throw Error(why(r.status)); const files = get().files.filter(x => x.k !== k); set({ files }); await save('files', files); await unpack(); } catch (e) { set({ error: e instanceof TypeError ? 'No connection. The file was not removed.' : (e as Error).message }); } }
let again = false;
export async function sync(): Promise<void> {
  if (!keys || get().up) return; if (get().busy) { again = true; return; } set({ busy: true }); const k = keys;
  try {
    const ids = get().edits.filter(e => !get().sent.includes(e.id)).map(e => e.id);
    if (ids.length) { await mut(q => ({ ...q, tried: [...new Set([...q.tried, ...ids])] })); const out = get().edits.filter(e => ids.includes(e.id)), r = await api('POST', 'inbox', await seal(k, 'edit', out)); if (!r.ok) throw Error(why(r.status)); if (keys !== k) return; await mut(q => ({ ...q, sent: [...new Set([...q.sent, ...ids])] })); }
    const box = await api('GET', 'box'); if (!box.ok) throw Error(why(box.status)); const mine = new Set(get().edits.map(e => e.id)), others: Edit[] = [], items = await box.json() as { k: string; b: string }[], was = new Map(get().files.map(x => [x.k, x])), files: Waiting[] = [], sealed = items.filter(x => x.k.startsWith('f/')); for (const x of items) if (!x.k.startsWith('f/')) try { const l = await unseal<unknown>(k, 'edit', fromB64(x.b)); others.push(...(Array.isArray(l) ? l : []).filter(isEdit).filter(e => !mine.has(e.id))); } catch { /* Not readable with this key. The Mac reports it. */ }
    const have = await load<Saved>('snap'), r = await api('GET', 'snap' + (have ? '&v=' + have.v : '')); if (keys !== k) return;
    if (r.status === 200) { const b = new Uint8Array(await r.arrayBuffer()); let s: Snap; try { s = await unseal<Snap>(k, 'snap', b); } catch { throw Error('This data does not fit your key. Scan the QR code on your Mac again.'); } if (!get().snap || s.at >= get().snap!.at) { await save('snap', { v: r.headers.get('x-version') ?? '', b }); colors(s); settle(s); } }
    else if (r.status !== 204) throw Error(why(r.status)); if (keys !== k) return; const n = Math.abs(get().snap?.up ?? 0), ks = sealed.some(x => !was.has(x.k)) ? [k, ...await Promise.all([n, n - 1, n - 2].filter(x => x > 0).map(async x => derive(await uploadKey(get().key!, x))))] : []; for (const x of sealed) { const old = was.get(x.k); if (old) { files.push(old); continue; } for (const y of ks) try { const u = await unseal<unknown>(y, 'file', fromB64(x.b)); if (isUpload(u)) files.push({ k: x.k, u }); break; } catch { /* another key */ } }
    if (keys !== k) return; set({ others, files }); await save('others', others); await save('files', files); await unpack(); set({ error: '', last: Date.now() });
  } catch (e) { set({ error: navigator.onLine && !(e instanceof TypeError) ? (e as Error).message : 'No connection. Changes stay on this device and are sent later.' }); }
  finally { set({ busy: false }); } if (again) { again = false; void sync(); }
}
const why = (s: number): string => s === 401 ? 'The key is no longer valid. Scan the QR code on your Mac again.' : s === 404 ? 'Nothing here yet. Open MOG on your Mac.' : s === 429 ? 'Too many changes are waiting. Open MOG on your Mac.' : s === 503 ? 'Netlify has paused the site. The free credits of this month may be used up.' : `Netlify answered with ${s}.`;
let timer = 0;
/** Saved on the phone at once, sent a few seconds later. */
export function edit(k: 't' | 'd', ref: string, p: Json): void {
  const s = view(get()); if (!s) return; const cur: Json = (k === 't' ? find(s, ref) : s.days[ref]) ?? {}, base = Object.fromEntries(Object.keys(p).map(x => [x, cur[x] ?? null]));
  const e: Edit = { id: crypto.randomUUID(), at: Date.now(), k, ref, set: p, base }; void mut(q => ({ ...q, edits: queue(q.edits, new Set(q.tried), e) })); clearTimeout(timer); timer = window.setTimeout(() => void sync(), 3000);
}
let memo: { a: Snap; b: Edit[]; c: Edit[]; d: Slim[]; r: Snap } | null = null;
/** Trades of a file whose import already arrived with the journal are left out, so none shows twice for a moment. */
const joined = (s: Snap, l: Slim[]): Snap => { if (!l.length) return s; const has = new Set(s.trades.flatMap(t => t.n ? [t.n, t.n.slice(0, 15)] : [])), add = l.filter(t => !has.has(t.id)); return { ...s, trades: [...s.trades, ...add].sort((a, b) => a.entry_ts - b.entry_ts) }; };
export const view = (s: S): Snap | null => { if (!s.snap) return null; if (memo?.a !== s.snap || memo.b !== s.edits || memo.c !== s.others || memo.d !== s.fresh.trades) memo = { a: s.snap, b: s.edits, c: s.others, d: s.fresh.trades, r: overlay(joined(s.snap, s.fresh.trades), [...s.others, ...s.edits].sort((a, b) => a.at - b.at)) }; return memo.r; };
/** A trade opened before its import keeps showing under its new id. */
export const find = (s: Snap, id: string): Slim | undefined => s.trades.find(t => t.id === id) ?? (isRef(id) ? s.trades.find(t => sameRef(id, t.n)) : undefined);
export const useSnap = (): Snap => useApp(s => view(s)!);
export const today = (): string => dayOf(Date.now(), NY);
export const felt = (t: Slim): boolean => t.emo_before.length + t.emo_during.length + t.emo_after.length > 0 || t.plan_followed != null || (['focus', 'patience', 'stress', 'confidence'] as const).some(k => t[k] != null);
addEventListener('hashchange', () => { if (readKey(location.hash) || readUploadKey(location.hash)) location.reload(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) void mut(q => q); void sync(); }); addEventListener('online', () => void sync()); setInterval(() => { if (!document.hidden) void sync(); }, 60_000);
