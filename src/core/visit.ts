/** Visits in 3D mode. What may leave this computer is put together here, and everything a friend sends is checked here. */
import { derive, fromB64, hex, seal, toB64, unseal, type Keys } from './phone.ts';
import { dayOf, NY } from './time.ts';
import type { Trade } from './types.ts';
/** r: results only in R, without dollars and contracts. all: the same as on this computer, but never notes. */
export type Level = 'r' | 'all';
/** The figures to choose from. */
export const FIGURES = ['Focused', 'Calm', 'Confident', 'Greedy', 'Excited', 'Tired', 'Angry', 'Neutral'] as const;
const ABC = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const newCode = (): string => { const l: string[] = []; while (l.length < 12) for (const b of crypto.getRandomValues(new Uint8Array(24))) if (b < 248 && l.length < 12) l.push(ABC[b % 31]!); return [0, 4, 8].map(i => l.slice(i, i + 4).join('')).join('-'); };
export const readCode = (s: string): string | null => { const k = s.toUpperCase().replace(/[^A-Z0-9]/g, ''); return k.length === 12 && [...k].every(c => ABC.includes(c)) ? [0, 4, 8].map(i => k.slice(i, i + 4)).join('-') : null; };
/** The code is the key. The relay between both only sees the name of a mailbox that says nothing, and content it cannot open. */
export async function roomOf(code: string): Promise<{ k: Keys; box: string }> {
  const e = new TextEncoder(), m = await crypto.subtle.importKey('raw', e.encode(code), 'PBKDF2', false, ['deriveBits']), b = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: e.encode('mog visit v1'), iterations: 400_000 }, m, 256)), k = await derive(btoa(String.fromCharCode(...b)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, ''));
  return { k, box: 'mog' + hex(await crypto.subtle.digest('SHA-256', e.encode(`box ${k.token}`))).slice(0, 48) };
}
export type Candle = [minute: number, o: number, h: number, l: number, c: number];
/** One trade on the wall of a friend. net is in dollars times a million, or null when only R is shown. */
export type Row = { a: number; b: number; d: 1 | -1; s: string; in: number; out: number; sl: number | null; tp: number | null; r: number | null; net: number | null; qty: number | null; c?: Candle[]; c0?: number };
export type Board = { money: boolean; rows: Row[] };
const MOST = 1500;
/** Nothing but these fields leaves the computer: no notes, no feelings, no names of accounts. */
export function boardOf(ts: Trade[], level: Level, name: (t: Trade) => string): { board: Board; left: number } {
  const all = ts.filter(t => t.status === 'closed' && t.exit_ts != null && t.avg_exit_u != null).sort((a, b) => b.entry_ts - a.entry_ts).slice(0, MOST), money = level === 'all', l = money ? all : all.filter(t => t.r != null);
  return { left: all.length - l.length, board: { money, rows: l.map(t => ({ a: t.entry_ts, b: t.exit_ts!, d: t.direction as 1 | -1, s: name(t), in: t.avg_entry_u, out: t.avg_exit_u!, sl: t.stop_u, tp: t.target_u, r: t.r == null ? null : Math.round(t.r * 100) / 100, net: money ? t.net_u : null, qty: money ? t.max_qty_u : null })) } };
}
const fin = (v: unknown, max = 1e15): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= max, opt = (v: unknown): number | null => fin(v) ? v : null;
/** Plain text of a friend: no control characters, never longer than it should be. */
export const clean = (v: unknown, n: number): string => typeof v === 'string' ? v.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '';
export const figure = (v: unknown): string => FIGURES.includes(v as typeof FIGURES[number]) ? v as string : 'Neutral';
export function readBoard(v: unknown): Board {
  const x = v as Partial<Board> | null; if (!x || !Array.isArray(x.rows)) throw Error('This journal could not be read.');
  const rows = x.rows.slice(0, MOST).flatMap((r: any): Row[] => { if (!r || !fin(r.a, 4e12) || !fin(r.b, 4e12) || r.a < 0 || r.b < r.a || !fin(r.in) || !fin(r.out)) return []; const s = clean(r.s, 16), c = Array.isArray(r.c) && fin(r.c0, 4e12) ? r.c.slice(0, 120).filter((q: unknown): q is Candle => Array.isArray(q) && q.length === 5 && q.every(n => fin(n, 1e9))) : []; return s ? [{ a: r.a, b: r.b, d: r.d === -1 ? -1 : 1, s, in: r.in, out: r.out, sl: opt(r.sl), tp: opt(r.tp), r: opt(r.r), net: x.money === true ? opt(r.net) : null, qty: x.money === true ? opt(r.qty) : null, ...(c.length ? { c, c0: r.c0 } : {}) }] : []; });
  return { money: x.money === true, rows };
}
/** The journal inside the file for a browser. Without the right code it stays closed. */
export type Gift = { name: string; look: string; at: number; board: Board };
export const gift = async (code: string, g: Gift): Promise<string> => toB64(await seal((await roomOf(code)).k, 'visitfile', g));
export async function readGift(code: string, s: string): Promise<Gift | null> { let v: any; try { v = await unseal<any>((await roomOf(code)).k, 'visitfile', fromB64(s)); } catch { return null; } return { name: clean(v?.name, 24) || 'Friend', look: figure(v?.look), at: fin(v?.at, 4e12) ? v.at : 0, board: readBoard(v?.board) }; }
/** Turns what a friend shows into trades the walls of the floor can draw. They live in memory only. Without dollars, one R counts as one. */
export const tradesOf = (b: Board): Trade[] => b.rows.map((r, i) => ({ id: `visit-${i}`, account_id: '', instrument_id: '', contract_id: r.s, source: 'visit', trading_date: dayOf(r.a, NY), status: 'closed', direction: r.d, entry_ts: r.a, exit_ts: r.b, avg_entry_u: r.in, avg_exit_u: r.out, stop_u: r.sl, target_u: r.tp, r: r.r, net_u: r.net ?? Math.round((r.r ?? 0) * 1e6), gross_u: r.net ?? 0, max_qty_u: r.qty ?? 1e6, ratings: {}, tags: [], mistakes: [], confluences: [], emo_before: [], emo_during: [], emo_after: [], custom: {}, ctx: {}, notes: null, lessons: null, plan_followed: null, strategy_id: null, deleted_at: null }) as unknown as Trade);
/** Where somebody stands. Nobody gets farther than the building. */
export const readSpot = (v: any): { x: number; z: number; y: number } | null => v && fin(v.x, 200) && fin(v.z, 200) && fin(v.y, 1e4) ? { x: v.x, z: v.z, y: v.y } : null;
/** Long messages travel in parts. */
export const PART = 15000;
export const parts = (s: string): string[] => { const o: string[] = []; for (let i = 0; i < s.length; i += PART) o.push(s.slice(i, i + PART)); return o; };
