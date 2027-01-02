import { invoke } from '@tauri-apps/api/core';
import type { Json } from '../core/types.ts';
export const native = '__TAURI_INTERNALS__' in window;
/** The page for visitors has no core. It answers here. */
export const outside: { f?: (c: string, a: Json) => Promise<any> } = {};
/** Production always talks to the native core. The development server uses a separate test database. */
export async function call<T = any>(c: string, a: Json = {}): Promise<T> {
  if (outside.f) return outside.f(c, a);
  if (native) return invoke<T>(c, a);
  if (import.meta.env.DEV) { const r = await (await fetch('/__mog' + (globalThis.location?.search ?? ''), { method: 'POST', body: JSON.stringify({ c, a }) })).json(); if (r.error) throw r.error; return r.ok; }
  throw 'MOG runs as a desktop app. Open MOG.app.';
}
export const q = <T = Json>(sql: string, params: any[] = []): Promise<T[]> => call('db_query', { sql, params });
export type Stmt = { sql: string; params: any[] };
/** Told after every write, so the other devices can get it. */
export const onWrite: { f: () => void } = { f: () => {} };
export const batch = async (stmts: Stmt[]): Promise<number> => { const n = await call<number>('db_batch', { stmts }); onWrite.f(); return n; };
export const uid = (): string => crypto.randomUUID();
const val = (v: any): any => v === undefined ? null : typeof v === 'boolean' ? +v : v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
export const upsert = (t: string, row: Json): Stmt => { const k = Object.keys(row), up = k.filter(x => x !== 'id'); return { sql: `INSERT INTO ${t}(${k.join(',')}) VALUES(${k.map((_, i) => '?' + (i + 1)).join(',')}) ON CONFLICT(id) DO ${up.length ? 'UPDATE SET ' + up.map(x => `${x}=excluded.${x}`).join(',') : 'NOTHING'}`, params: k.map(x => val(row[x])) }; };
const update = (t: string, id: string, p: Json): Stmt => { const k = Object.keys(p); return { sql: `UPDATE ${t} SET ${k.map((x, i) => `${x}=?${i + 1}`).join(',')} WHERE id=?${k.length + 1}`, params: [...k.map(x => val(p[x])), id] }; };
export const del = (t: string, id: string): Stmt => ({ sql: `DELETE FROM ${t} WHERE id=?1`, params: [id] });
export type Change = { t: string; id: string; set: Json | null };
/** An update logs only the columns it touched (u), so undo never rolls back other fields of the row. */
type Logged = { t: string; id: string; u?: 1; before: Json | null; after: Json | null };
/** While someone types in one field, every save belongs to the same undo step. The field sets the id for the duration of its save call. */
export const burst = { id: '' };
const bursts = new Map<string, string>(); let mq: Promise<unknown> = Promise.resolve();
const fold = (a: Logged[], b: Logged[]): Logged[] => { const m = new Map(a.map(x => [x.t + x.id, x])); for (const y of b) { const x = m.get(y.t + y.id); m.set(y.t + y.id, !x ? y : x.u && y.u ? { ...x, before: { ...y.before, ...x.before }, after: { ...x.after, ...y.after } } : { t: x.t, id: x.id, before: x.before, after: y.after && { ...x.after, ...y.after } }); } return [...m.values()]; };
/** Every user edit runs here: one transaction, an audit record, and the previous rows kept for undo. Edits run one after another, so fast typing cannot overtake itself. */
export function mutate(label: string, ch: Change[]): Promise<string> { const b = burst.id, p = mq.then(() => write(label, ch, b)); mq = p.catch(() => 0); return p; }
/** Runs between two edits, never beside one. */
export const exclusive = <T,>(f: () => Promise<T>): Promise<T> => { const p = mq.then(f); mq = p.catch(() => 0); return p; };
async function write(label: string, ch: Change[], bid: string): Promise<string> {
  const before = new Map<string, Json>(), by = new Map<string, string[]>(); for (const c of ch) (by.get(c.t) ?? by.set(c.t, []).get(c.t)!).push(c.id);
  for (const [t, ids] of by) for (let i = 0; i < ids.length; i += 400) { const s = ids.slice(i, i + 400); for (const r of await q(`SELECT * FROM ${t} WHERE id IN (${s.map((_, k) => '?' + (k + 1)).join(',')})`, s)) before.set(t + r.id, r); }
  const log: Logged[] = [], st: Stmt[] = []; for (const c of ch) { const b = before.get(c.t + c.id) ?? null; if (c.set === null) { if (b) st.push(del(c.t, c.id)); } else st.push(b ? update(c.t, c.id, c.set) : upsert(c.t, { id: c.id, ...c.set })); const v = c.set && Object.fromEntries(Object.entries(c.set).map(([k, x]) => [k, val(x)])); log.push(b && v ? { t: c.t, id: c.id, u: 1, before: Object.fromEntries(Object.keys(v).map(k => [k, b[k] ?? null])), after: v } : { t: c.t, id: c.id, before: b, after: v && { id: c.id, ...v } }); if (c.set === null) before.delete(c.t + c.id); else before.set(c.t + c.id, { ...(b ?? { id: c.id }), ...v }); }
  if (bid && bursts.has(bid)) { const [e] = await q('SELECT id,changes FROM audit_events WHERE undone=0 ORDER BY ts DESC, rowid DESC LIMIT 1'); if (e?.id === bursts.get(bid)) { await batch([...st, { sql: 'UPDATE audit_events SET changes=?1,ts=?2 WHERE id=?3', params: [JSON.stringify(fold(JSON.parse(e.changes), log)), Date.now(), e.id] }]); return e.id; } }
  const id = uid(); if (bid) { if (bursts.size > 50) bursts.clear(); bursts.set(bid, id); } await batch([...st, { sql: 'INSERT INTO audit_events VALUES(?1,?2,?3,?4,0)', params: [id, Date.now(), label, JSON.stringify(log)] }, { sql: 'DELETE FROM audit_events WHERE undone=1 AND id<>?1', params: [id] }]); return id;
}
const replay = async (redo: boolean): Promise<{ label: string; tables: string[]; tradeIds: string[] } | null> => {
  const [e] = await q(redo ? 'SELECT rowid,* FROM audit_events WHERE undone=1 ORDER BY ts, rowid LIMIT 1' : "SELECT rowid,* FROM audit_events WHERE undone=0 AND changes<>'[]' ORDER BY ts DESC, rowid DESC LIMIT 1"); if (!e) return null; const log: Logged[] = JSON.parse(e.changes), l = redo ? log : [...log].reverse();
  await batch([...l.map(c => { const r = redo ? c.after : c.before; return !r ? del(c.t, c.id) : c.u ? update(c.t, c.id, r) : upsert(c.t, r); }), { sql: 'UPDATE audit_events SET undone=?1 WHERE id=?2', params: [+redo ^ 1, e.id] }]); return { label: e.label, tables: [...new Set(log.map(c => c.t))], tradeIds: log.filter(c => c.t === 'trades').map(c => c.id) };
};
export const undoLast = () => replay(false), redoLast = () => replay(true);
export const b64 = (b: Uint8Array): string => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
export const unb64 = (s: string): Uint8Array<ArrayBuffer> => { const x = atob(s), a = new Uint8Array(x.length); for (let i = 0; i < x.length; i++) a[i] = x.charCodeAt(i); return a; };
export const sha = async (b: Uint8Array): Promise<string> => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b as BufferSource))].map(x => x.toString(16).padStart(2, '0')).join('');
