/** What trading costs and pays beside the trades themselves: payouts, prop firm fees, software. Commissions are not here, they are already inside every trade result. */
import { fromU } from './money.ts';
import type { Json } from './types.ts';
export type Cat = 'payout' | 'eval' | 'reset' | 'activation' | 'software' | 'data' | 'hardware' | 'education' | 'other';
/** id, name, +1 for money that comes in, and whether it belongs to a prop firm. */
export const CATS: { id: Cat; l: string; dir: 1 | -1; prop?: true }[] = [{ id: 'payout', l: 'Payout', dir: 1, prop: true }, { id: 'eval', l: 'Evaluation', dir: -1, prop: true }, { id: 'reset', l: 'Reset', dir: -1, prop: true }, { id: 'activation', l: 'Activation', dir: -1, prop: true }, { id: 'software', l: 'Software', dir: -1 }, { id: 'data', l: 'Market data', dir: -1 }, { id: 'hardware', l: 'Hardware', dir: -1 }, { id: 'education', l: 'Education', dir: -1 }, { id: 'other', l: 'Other', dir: -1 }];
export const catOf = (id: string): (typeof CATS)[number] => CATS.find(c => c.id === id) ?? CATS.at(-1)!;
/** The names the accounts page uses for the same things. Deposits and withdrawals only move money, so they are not a cost. */
export const TX: Record<string, Cat> = { payout: 'payout', fee: 'eval', reset: 'reset', activation: 'activation', subscription: 'eval' };
export const toTx: Partial<Record<Cat, string>> = { payout: 'payout', eval: 'fee', reset: 'reset', activation: 'activation' };
export type Every = 'once' | 'month' | 'year';
/** What the user writes down. Amounts are positive, the kind says which way the money goes. `end` is the last day of something that repeats. */
export type Cost = { day: string; cat: Cat; amount: number; firm: string; note?: string; every?: Every; end?: string };
export type Line = { /** Record it comes from. */ id: string; src: 'item' | 'tx'; day: string; cat: Cat; /** Signed: in is positive. */ v: number; firm: string; note: string; every: Every; account?: string };
/** The same day some months later. The 31st becomes the last day of a shorter month. */
export function later(day: string, months: number): string { const [y, m, d] = day.split('-').map(Number) as [number, number, number], k = y * 12 + m - 1 + months, Y = Math.floor(k / 12), M = k % 12, last = new Date(Date.UTC(Y, M + 1, 0)).getUTCDate(); return `${Y}-${String(M + 1).padStart(2, '0')}-${String(Math.min(d, last)).padStart(2, '0')}`; }
/** Every payment of something up to a day. Nothing is counted before it is due. */
export function lines(id: string, c: Cost, until: string): Line[] {
  const every = c.every ?? 'once', k = catOf(c.cat), out: Line[] = [], step = every === 'year' ? 12 : 1, stop = c.end && c.end < until ? c.end : until;
  for (let i = 0; i < 1200; i++) { const day = every === 'once' ? c.day : later(c.day, i * step); if (day > stop) break; out.push({ id, src: 'item', day, cat: k.id, v: k.dir * Math.abs(c.amount), firm: c.firm, note: c.note ?? '', every }); if (every === 'once') break; } return out;
}
export const fromTx = (t: Json, day: string, firm: string): Line | null => { const cat = TX[t.kind]; return cat ? { id: t.id, src: 'tx', day, cat, v: catOf(cat).dir * Math.abs(fromU(t.amount_u)), firm, note: t.note ?? '', every: 'once', account: t.account_id } : null; };
/** What runs on by itself, per month. */
export const perMonth = (l: Cost[], today: string): number => l.reduce((n, c) => n + (!c.every || c.every === 'once' || (c.end && c.end < today) || c.day > today ? 0 : catOf(c.cat).dir < 0 ? c.amount / (c.every === 'year' ? 12 : 1) : 0), 0);
/** The next day something is paid, or null when it is over. */
export function due(c: Cost, today: string): string | null { if (!c.every || c.every === 'once') return null; for (let i = 0; i < 1200; i++) { const d = later(c.day, i * (c.every === 'year' ? 12 : 1)); if (c.end && d > c.end) return null; if (d >= today) return d; } return null; }
const add = (m: Map<string, [number, number]>, k: string, v: number): void => { const x = m.get(k) ?? m.set(k, [0, 0]).get(k)!; x[v > 0 ? 0 : 1] += Math.abs(v); };
export function totals(l: Line[]): { in: number; out: number; net: number; cats: [Cat, number][]; firms: { firm: string; in: number; out: number; net: number }[]; months: { m: string; in: number; out: number }[] } {
  const c = new Map<Cat, number>(), f = new Map<string, [number, number]>(), m = new Map<string, [number, number]>(); let i = 0, o = 0;
  for (const x of l) { if (x.v > 0) i += x.v; else o -= x.v; c.set(x.cat, (c.get(x.cat) ?? 0) + Math.abs(x.v)); add(f, x.firm || 'No name', x.v); add(m, x.day.slice(0, 7), x.v); }
  const ks = [...m.keys()].sort(), months: { m: string; in: number; out: number }[] = []; if (ks.length) for (let k = ks[0]! + '-01'; k.slice(0, 7) <= ks.at(-1)!; k = later(k, 1)) { const q = m.get(k.slice(0, 7)); months.push({ m: k.slice(0, 7), in: q?.[0] ?? 0, out: q?.[1] ?? 0 }); }
  return { in: i, out: o, net: i - o, cats: [...c].sort((a, b) => b[1] - a[1]), firms: [...f].map(([firm, [a, b]]) => ({ firm, in: a, out: b, net: a - b })).sort((a, b) => b.net - a.net), months };
}
