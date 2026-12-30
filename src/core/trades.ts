import type { Exec, Trade, TradeCore } from './types.ts';
import { divR, fromU, mul, notionalToMoney, riskFromStop, toU } from './money.ts';
import { isoWeek } from './time.ts';
export type Part = { exec: Exec; qty_u: number };
export type Group = { account_id: string; contract_id: string; instrument_id: string; parts: Part[] };
/** Flat-to-flat grouping per account and contract. A fill that crosses zero is split between the closing and the new trade. */
export function group(execs: Exec[]): Group[] {
  const by = new Map<string, Exec[]>(); for (const e of execs) { const k = e.account_id + '|' + e.contract_id; (by.get(k) ?? by.set(k, []).get(k)!).push(e); }
  const out: Group[] = [];
  for (const list of by.values()) {
    list.sort((a, b) => a.ts - b.ts || a.seq - b.seq || (a.id < b.id ? -1 : 1));
    let pos = 0, cur: Group | null = null;
    for (const e of list) {
      let left = e.qty_u;
      while (left > 0) {
        cur ??= { account_id: e.account_id, contract_id: e.contract_id, instrument_id: e.instrument_id, parts: [] };
        const closing = pos !== 0 && Math.sign(pos) !== e.side, q = closing ? Math.min(left, Math.abs(pos)) : left;
        cur.parts.push({ exec: e, qty_u: q }); pos += e.side * q; left -= q;
        if (pos === 0) { out.push(cur); cur = null; }
      }
    }
    if (cur) out.push(cur);
  }
  return out.sort((a, b) => a.parts[0]!.exec.ts - b.parts[0]!.exec.ts);
}
/** Average-cost accounting. For a closed trade this equals sells minus buys exactly. */
export function core(parts: Part[], pv_u: number): TradeCore {
  const dir = parts[0]!.exec.side; let inQ = 0, outQ = 0, inN = 0n, outN = 0n, pos = 0, max = 0, com = 0, fee = 0, last = 0;
  for (const { exec: e, qty_u: q } of parts) {
    if (e.side === dir) { inQ += q; inN += mul(e.price_u, q); } else { outQ += q; outN += mul(e.price_u, q); last = e.ts; }
    pos += e.side * dir * q; max = Math.max(max, pos); com += Math.round(e.commission_u * q / e.qty_u); fee += Math.round(e.fees_u * q / e.qty_u);
  }
  const closed = pos === 0, cost = closed ? inN : divR(inN * BigInt(outQ), BigInt(inQ)), gross = outQ ? notionalToMoney((outN - cost) * BigInt(dir), pv_u) : 0;
  return { direction: dir, status: closed ? 'closed' : 'open', entry_ts: parts[0]!.exec.ts, exit_ts: closed ? last : null, qty_u: inQ, max_qty_u: max, avg_entry_u: Number(divR(inN, BigInt(inQ))), avg_exit_u: outQ ? Number(divR(outN, BigInt(outQ))) : null, gross_u: gross, commission_u: com, fees_u: fee, net_u: gross - com - fee };
}
/** First-in-first-out pairs of entry and exit fills, as indexes into the list. Used for the lines on the chart. */
export function legs(f: { side: number; q: number }[], dir: number): [number, number][] { const open: [number, number][] = [], out: [number, number][] = []; f.forEach((x, i) => { if (x.side === dir) { open.push([i, x.q]); return; } let q = x.q; while (q > 0 && open.length) { const o = open[0]!, n = Math.min(q, o[1]); out.push([o[0], i]); q -= n; o[1] -= n; if (o[1] <= 0) open.shift(); } }); return out; }
/** The usual stop and target in points. A stop recorded on the trade always wins over them. */
export type Plan = { stop_u: number | null; target_u: number | null };
export const PLAN_FOR = ['NQ', 'MNQ'];
export const planOf = (t: Pick<Trade, 'instrument_id' | 'direction' | 'avg_entry_u'>, sl: number, tp: number): Plan | undefined => PLAN_FOR.includes(t.instrument_id) && (sl > 0 || tp > 0) ? { stop_u: sl > 0 ? t.avg_entry_u - t.direction * toU(sl) : null, target_u: tp > 0 ? t.avg_entry_u + t.direction * toU(tp) : null } : undefined;
/** What the trade did against the plan: points taken, best and worst open points. Unknown stays null. */
export function versusPlan(t: Pick<Trade, 'direction' | 'avg_entry_u' | 'avg_exit_u' | 'status' | 'mae_u' | 'mfe_u'>, sl: number, tp: number): { got: number | null; best: number | null; worst: number | null; hit: boolean | null; offered: boolean | null; held: boolean | null } { const got = t.status === 'closed' && t.avg_exit_u != null ? fromU((t.avg_exit_u - t.avg_entry_u) * t.direction) : null, best = t.mfe_u == null ? null : Math.max(fromU(t.mfe_u), got ?? 0), worst = t.mae_u == null ? null : Math.max(fromU(t.mae_u), -(got ?? 0)); return { got, best, worst, hit: got == null || !(tp > 0) ? null : got >= tp, offered: best == null || !(tp > 0) ? null : best >= tp, held: got == null || !(sl > 0) ? null : got >= -sl }; }
/** Documented initial risk: an entered amount wins, then a valid stop on the protective side. Otherwise null. */
export const initialRisk = (t: Pick<Trade, 'direction' | 'avg_entry_u' | 'stop_u' | 'max_qty_u' | 'risk_u' | 'risk_source'>, pv_u: number): number | null => t.risk_source === 'manual' && t.risk_u ? t.risk_u : riskFromStop(t.direction, t.avg_entry_u, t.stop_u, t.max_qty_u, pv_u);
/** Risk of the usual stop in points, for trades without a stop or amount of their own. Only NQ and MNQ, because the usual stop is set for them. */
export const goalRisk = (t: Pick<Trade, 'instrument_id' | 'max_qty_u'>, sl: number, pv_u: number): number | null => PLAN_FOR.includes(t.instrument_id) && sl > 0 ? Math.round(sl * (pv_u / 1e6) * (t.max_qty_u / 1e6) * 1e6) : null;
export const rMultiple = (net_u: number, risk_u: number | null): number | null => risk_u && risk_u > 0 ? net_u / risk_u : null;
export const outcome = (net_u: number, be_u = 0): 'win' | 'loss' | 'be' => Math.abs(net_u) <= be_u ? 'be' : net_u > 0 ? 'win' : 'loss';
/** Sequence context per account. Only trades that had already closed at the entry time are counted. */
export function enrich(ts: Trade[], be_u = 0): Trade[] {
  const by = new Map<string, Trade[]>(); for (const t of ts) (by.get(t.account_id) ?? by.set(t.account_id, []).get(t.account_id)!).push(t);
  for (const l of by.values()) {
    l.sort((a, b) => a.entry_ts - b.entry_ts); const done = l.filter(t => t.exit_ts != null).sort((a, b) => a.exit_ts! - b.exit_ts!);
    let i = 0, eq = 0, peak = 0, streak = 0, day = '', dn = 0, week = '', wn = 0, n = 0, nd = '', prev: Trade | null = null, pday = ''; const days = new Map<string, number>();
    for (const t of l) {
      while (i < done.length && done[i]!.exit_ts! <= t.entry_ts) { const d = done[i++]!; if (d.trading_date !== day) { if (day) pday = day; day = d.trading_date; dn = 0; } const w = isoWeek(d.trading_date); if (w !== week) { week = w; wn = 0; } dn += d.net_u; wn += d.net_u; eq += d.net_u; peak = Math.max(peak, eq); days.set(day, dn); const o = outcome(d.net_u, be_u); if (o !== 'be') streak = o === 'win' ? Math.max(1, streak + 1) : Math.min(-1, streak - 1); prev = d; }
      if (t.trading_date !== nd) { nd = t.trading_date; n = 0; } t.seq = ++n;
      t.prev = prev && prev.trading_date === t.trading_date ? outcome(prev.net_u, be_u) : 'none';
      const pd = day && day < t.trading_date ? day : pday; t.prevDay = pd && days.has(pd) ? outcome(days.get(pd)!, be_u) : 'none';
      t.streak = streak; t.dayNetBefore = day === t.trading_date ? dn : 0; t.weekNetBefore = week === isoWeek(t.trading_date) ? wn : 0; t.ddBefore = peak - eq; t.sincePrev = prev ? (t.entry_ts - prev.exit_ts!) / 60000 : null;
    }
  }
  return ts;
}
