import type { Trade } from './types.ts';
import type { FieldDef } from './fields.ts';
import { groups, type Level } from './edge.ts';
import { byExit, perf, sum } from './metrics.ts';
import { fromU, U } from './money.ts';
import { isoWeek } from './time.ts';
/** The journal in plain words: how it is going, what costs money and what makes money. Every sentence is arithmetic on recorded trades. */
export type Verdict = { n: number; net: number; mood: 'up' | 'down' | 'flat'; wins: number; losses: number; avgWin: number | null; avgLoss: number | null; why: string };
export function verdict(ts: Trade[], be_u = 0): Verdict {
  const p = perf(ts, { be_u }), net = p.net ?? 0, w = p.avgWin == null ? 0 : Math.abs(p.avgWin), l = p.avgLoss == null ? 0 : Math.abs(p.avgLoss), often = p.wins > p.losses, rare = p.wins < p.losses, big = w >= l;
  const why = !p.n ? '' : !p.losses ? p.wins ? 'No losing trade so far.' : '' : !p.wins ? 'No winning trade yet.'
    : net > 0 ? often ? big ? 'You win more often than you lose, and your wins are bigger.' : 'You win often enough to pay for losses that are bigger than your wins.' : rare ? 'You lose more often than you win, but your wins are big enough to pay for it.' : 'You win as often as you lose, but your wins are bigger.'
    : net < 0 ? often ? 'You win more often than you lose, but your losses are too big.' : rare ? big ? 'Your wins are bigger than your losses, but there are too few of them.' : 'You lose more often than you win, and your losses are bigger.' : 'You win as often as you lose, but your losses are bigger.' : 'Wins and losses cancel each other out.';
  return { n: p.n, net, mood: net > 0 ? 'up' : net < 0 ? 'down' : 'flat', wins: p.wins, losses: p.losses, avgWin: p.wins ? w : null, avgLoss: p.losses ? l : null, why };
}
export type Cause = { id: string; title: string; face: string | null; n: number; net: number; without: number; level: Level; ids: string[]; own: boolean };
const TH = (k: string): string => ({ 1: '1st', 2: '2nd', 3: '3rd' })[k] ?? k + 'th', plus15 = (k: string): string => { const m = +k.slice(0, 2) * 60 + +k.slice(3) + 15; return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
/** Only things a trader can change. Moving averages, regimes and the like stay on the detail pages. */
const SAY: Record<string, (k: string) => string> = { strategy: k => k, m15: k => `Entries between ${k} and ${plus15(k)}`, seq: k => /^\d+$/.test(k) ? `Your ${TH(k)} trade of the day` : `Trades ${k} of the day`, direction: k => `${k} trades`, plan: k => k === 'Yes' ? 'Following your plan' : 'Trading without your plan', emo_before: k => `Trading while ${k.toLowerCase()}`, confluences: k => `Trades with ${k}`, newsday: k => k === 'Yes' ? 'Trading on news days' : 'Trading on days without news' };
const OWN = new Set(['plan', 'emo_before']), RANK: Record<Level, number> = { early: 0, hint: 1, solid: 2 };
export type Slip = { name: string; ids: string[]; rule?: boolean };
/** What loses and what earns, in money. Mistakes, broken rules, the plan and feelings come before market patterns, because they are in the trader's own hands. */
export function causes(all: Trade[], F: Map<string, FieldDef>, slips: Slip[]): { cost: Cause[]; earn: Cause[] } {
  const ts = byExit(all), by = new Map(ts.map(t => [t.id, t])), total = fromU(sum(ts.map(t => t.net_u))), g = groups(ts, F, { f: t => t.net_u / U, label: '$', real: true }, Object.keys(SAY), 2);
  const own = slips.flatMap((s): Cause[] => { const l = s.ids.flatMap(i => by.get(i) ?? []), net = fromU(sum(l.map(t => t.net_u))); return l.length < 2 || ts.length - l.length < 1 || net >= 0 ? [] : [{ id: 'slip:' + s.name, title: s.rule ? `Breaking “${s.name}”` : s.name, face: s.rule ? null : s.name, n: l.length, net, without: total - net, level: l.length < 10 ? 'early' : 'hint', ids: l.map(t => t.id), own: true }]; });
  const from = (x: (typeof g)[number]): Cause => { const net = x.avg * x.n; return { id: `${x.f}:${x.key}`, title: SAY[x.f]!(x.key), face: x.f === 'emo_before' ? x.key : null, n: x.n, net, without: total - net, level: x.level, ids: x.ids, own: OWN.has(x.f) }; };
  const order = (a: Cause, b: Cause): number => +(RANK[b.level] === 2) - +(RANK[a.level] === 2) || +b.own - +a.own || Math.abs(b.net) - Math.abs(a.net);
  /** The same trades under two names say one thing, so only the first name stays. */
  const once = (l: Cause[]): Cause[] => { const seen = new Set<string>(); return l.sort(order).filter(c => { const k = [...c.ids].sort().join(); return !seen.has(k) && !!seen.add(k); }).slice(0, 3); };
  const able = g.filter(x => OWN.has(x.f) || x.n >= 3); return { cost: once([...own, ...able.filter(x => x.avg < 0 && x.diff < 0).map(from)]), earn: once(able.filter(x => x.avg > 0 && x.diff > 0).map(from)) };
}
export const trust = (c: Pick<Cause, 'n' | 'level'>): string => c.level === 'solid' ? `Holds up over ${c.n} trades.` : c.level === 'hint' ? `${c.n} trades. A hint, not proof yet.` : `Only ${c.n} trades, so it could still be luck.`;
export type Span = 'day' | 'week' | 'month' | 'all';
/** Closed trades of a period that ends today. Evening trades already belong to the next trading day and count as today. */
export const within = (ts: Trade[], span: Span, day: string): Trade[] => { const from = span === 'day' ? day : span === 'week' ? isoWeek(day) : span === 'month' ? day.slice(0, 7) : ''; return ts.filter(t => t.status === 'closed' && t.trading_date >= from); };
/** The last day with a closed trade before today. */
export const lastDay = (ts: Trade[], day: string): Trade[] => { let d = ''; for (const t of ts) if (t.status === 'closed' && t.trading_date < day && t.trading_date > d) d = t.trading_date; return d ? ts.filter(t => t.status === 'closed' && t.trading_date === d) : []; };
