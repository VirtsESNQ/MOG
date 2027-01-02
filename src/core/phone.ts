/** Shared by the Mac app and the web version for the phone. Everything that leaves the Mac is packed and encrypted here. */
import { gunzipSync, gzipSync } from 'fflate';
import type { Json, Trade } from './types.ts';
import type { Imp } from './upload.ts';
export type Slim = Pick<Trade, 'id' | 'account_id' | 'instrument_id' | 'contract_id' | 'trading_date' | 'status' | 'direction' | 'entry_ts' | 'exit_ts' | 'max_qty_u' | 'avg_entry_u' | 'avg_exit_u' | 'gross_u' | 'net_u' | 'r' | 'stop_u' | 'target_u' | 'mae_u' | 'mfe_u' | 'strategy_id' | 'plan_followed' | 'focus' | 'patience' | 'stress' | 'confidence' | 'emo_before' | 'emo_during' | 'emo_after' | 'mistakes' | 'notes' | 'lessons'> & { /** Left out of statistics on the Mac. */ x?: 1; /** Candles around the trade: minutes from the first, open, high, low, close. */ b?: number[][]; b0?: number; /** Name of the first fill, so changes made before the import find their trade. */ n?: string; /** Only in an uploaded file so far. */ w?: 1 };
export const SLIM = ['id', 'account_id', 'instrument_id', 'contract_id', 'trading_date', 'status', 'direction', 'entry_ts', 'exit_ts', 'max_qty_u', 'avg_entry_u', 'avg_exit_u', 'gross_u', 'net_u', 'r', 'stop_u', 'target_u', 'mae_u', 'mfe_u', 'strategy_id', 'plan_followed', 'focus', 'patience', 'stress', 'confidence', 'emo_before', 'emo_during', 'emo_after', 'mistakes', 'notes', 'lessons'] as const;
export type Name = { id: string; name: string };
export type Snap = { v: 1; at: number; acks: string[]; be_u: number; colors: { accent: string; profit: string; loss: string }; emotions: Name[]; mistakes: (Name & { builtin: number })[]; accounts: Name[]; strategies: Name[]; trades: Slim[]; days: Record<string, Json>; /** Number of the upload link, below zero when it is off. */ up?: number; imp?: Imp };
/** One change made on the phone. Text fields carry the text they started from, so nothing typed on the Mac meanwhile is lost. */
export type Edit = { id: string; at: number; k: 't' | 'd'; ref: string; set: Json; base: Json };

const te = new TextEncoder(), td = new TextDecoder();
export const toB64 = (b: Uint8Array): string => { let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return btoa(s); };
export const fromB64 = (s: string): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const url = (b: Uint8Array): string => toB64(b).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, ''), unurl = (s: string): Uint8Array<ArrayBuffer> => fromB64(s.replaceAll('-', '+').replaceAll('_', '/'));
export const hex = (b: ArrayBuffer): string => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
export const sha256 = async (s: string | Uint8Array): Promise<string> => hex(await crypto.subtle.digest('SHA-256', (typeof s === 'string' ? te.encode(s) : s) as BufferSource));
export const newKey = (): string => url(crypto.getRandomValues(new Uint8Array(32)));
/** Accepts the whole link or only the key. */
export const readKey = (s: string): string | null => { const k = s.trim().match(/(?:#k=|^)([A-Za-z0-9_-]{43})$/)?.[1]; return k && unurl(k).length === 32 ? k : null; };
export type Keys = { enc: CryptoKey; token: string };
/** Two separate keys come from one secret. The server only ever sees the token, which cannot open anything. */
export async function derive(key: string): Promise<Keys> {
  const m = await crypto.subtle.importKey('raw', unurl(key), 'HKDF', false, ['deriveKey', 'deriveBits']), p = (info: string): HkdfParams => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: te.encode(info) });
  return { enc: await crypto.subtle.deriveKey(p('mog phone data v1'), m, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']), token: url(new Uint8Array(await crypto.subtle.deriveBits(p('mog phone access v1'), m, 256))) };
}
/** The upload link has a key of its own. It comes from the main key, but does not lead back to it. Every new link gets a new number. */
export const uploadKey = async (key: string, n: number): Promise<string> => { const m = await crypto.subtle.importKey('raw', unurl(key), 'HKDF', false, ['deriveBits']); return url(new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: te.encode(`mog upload v1 ${n}`) }, m, 256))); };
export const readUploadKey = (s: string): string | null => { const k = s.trim().match(/#u=([A-Za-z0-9_-]{43})$/)?.[1]; return k && unurl(k).length === 32 ? k : null; };
type Purpose = 'snap' | 'edit' | 'file' | 'full' | 'blob' | 'visit' | 'visitfile';
/** The name of a stored piece. It says nothing about what is inside. */
export const blobId = (k: Keys, name: string): Promise<string> => sha256(`mog blob v1\n${k.token}\n${name}`);
/** The purpose is part of the seal, so the server cannot pass one kind of message off as the other. */
export async function seal(k: Keys, purpose: Purpose, v: unknown): Promise<Uint8Array<ArrayBuffer>> { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(purpose) }, k.enc, gzipSync(te.encode(JSON.stringify(v))) as BufferSource)), o = new Uint8Array(13 + c.length); o[0] = 1; o.set(iv, 1); o.set(c, 13); return o; }
export async function unseal<T>(k: Keys, purpose: Purpose, b: Uint8Array): Promise<T> { if (b[0] !== 1 || b.length < 30) throw Error('Unknown format'); return JSON.parse(td.decode(gunzipSync(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(1, 13), additionalData: te.encode(purpose) }, k.enc, b.slice(13)))))); }

export const slim = (t: Trade): Slim => Object.fromEntries(SLIM.map(k => [k, t[k]])) as unknown as Slim;
/** At most n candles, joined properly, so no high or low goes missing. */
export function pack(b: { t: number; o: number; h: number; l: number; c: number }[], n = 80): number[][] { const s = Math.ceil(b.length / n) || 1, out: number[][] = []; for (let i = 0; i < b.length; i += s) { const g = b.slice(i, i + s); out.push([(g[0]!.t - b[0]!.t) / 60000, g[0]!.o, Math.max(...g.map(x => x.h)), Math.min(...g.map(x => x.l)), g.at(-1)!.c]); } return out; }

const ln = (s: unknown): string[] => String(s ?? '').split('\n').map(x => x.trim()).filter(Boolean);
/** Lines the phone added or removed, applied to what the Mac has now. */
export const mergeLines = (base: unknown, now: unknown, next: unknown): string | null => { const b = ln(base), n = ln(next), gone = new Set(b.filter(x => !n.includes(x))), add = n.filter(x => !b.includes(x)), cur = ln(now).filter(x => !gone.has(x)); return [...cur, ...add.filter(x => !cur.includes(x))].join('\n') || null; };
/** Free text: if both sides changed it, both versions stay. */
export const mergeText = (base: unknown, now: unknown, next: unknown): string | null => { const b = String(base ?? ''), c = String(now ?? ''), n = String(next ?? ''); return (c === b || c === n || !c ? n : !n || c.includes(n) ? c : n.startsWith(c) ? n : `${c}\n\n${n}`) || null; };

const TEXT = ['notes', 'lessons'], LINES = ['well', 'wrong'], LEVEL = ['focus', 'patience', 'stress', 'confidence'], EMO = ['emo_before', 'emo_during', 'emo_after'];
const str = (v: unknown): v is string | null => v === null || (typeof v === 'string' && v.length <= 20000), ids = (v: unknown, ok: Set<string>): v is string[] => Array.isArray(v) && v.length <= 40 && v.every(x => typeof x === 'string' && ok.has(x));
/** Turns a change from the phone into a change for the journal. Unknown fields and values are dropped. */
export function accept(e: Edit, cur: Json, emotions: Set<string>, mistakes: Set<string>): Json {
  const o: Json = {}, s = e?.set && typeof e.set === 'object' ? e.set : {}, base = e?.base ?? {};
  for (const [k, v] of Object.entries(s)) {
    if (e.k === 't') { if (k === 'plan_followed' ? v === null || v === 0 || v === 1 : LEVEL.includes(k) ? v === null || (Number.isInteger(v) && v >= 1 && v <= 5) : EMO.includes(k) ? ids(v, emotions) : k === 'mistakes' ? ids(v, mistakes) : false) o[k] = v; else if (TEXT.includes(k) && str(v)) o[k] = mergeText(base[k], cur[k], v); }
    else if (e.k === 'd') { if (LINES.includes(k) && str(v)) o[k] = mergeLines(base[k], cur[k], v); else if ((k === 'tomorrow' && str(v)) || (k === 'emotions' && ids(v, emotions)) || ((k === 'done' || k === 'followed') && typeof v === 'boolean')) o[k] = v; }
  }
  for (const k of Object.keys(o)) if (JSON.stringify(o[k]) === JSON.stringify(cur[k] ?? null)) delete o[k];
  return o;
}
export const isEdit = (e: any): e is Edit => !!e && typeof e.id === 'string' && e.id.length < 60 && (e.k === 't' || e.k === 'd') && typeof e.ref === 'string' && (e.k === 't' || /^\d{4}-\d\d-\d\d$/.test(e.ref));
/** What the phone shows: the last state from the Mac with its own changes on top. */
export function overlay(s: Snap, edits: Edit[]): Snap { const l = edits.filter(e => !s.acks.includes(e.id)); if (!l.length) return s; const m = new Map(s.trades.map(t => [t.id, t])), late = new Map(s.trades.flatMap(t => t.n && t.n !== t.id ? [[t.n, t.id], [t.n.slice(0, 15), t.id]] as [string, string][] : [])), days = { ...s.days }; for (const e of l) if (e.k === 't') { const id = m.has(e.ref) ? e.ref : late.get(e.ref) ?? '', t = m.get(id); if (t) m.set(id, { ...t, ...e.set }); } else days[e.ref] = { ...days[e.ref], ...e.set }; return { ...s, trades: s.trades.map(t => m.get(t.id)!), days }; }
/** Joins a change into the last unsent one for the same trade or day. */
export function queue(l: Edit[], sent: Set<string>, e: Edit): Edit[] { const i = l.findIndex(x => x.k === e.k && x.ref === e.ref && !sent.has(x.id)); return i < 0 ? [...l, e] : l.map((x, n) => n === i ? { ...x, at: e.at, set: { ...x.set, ...e.set }, base: { ...e.base, ...x.base } } : x); }
/** Only free Netlify addresses, only over https. */
export const siteOf = (s: string): string | null => s.trim().toLowerCase().replace(/^https:\/\//, '').replace(/\/.*$/, '').match(/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.netlify\.app$/)?.[0] ?? null;
