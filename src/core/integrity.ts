import type { Bar, Exec, Instrument, Trade } from './types.ts';
import { core, type Part } from './trades.ts';
import { lower } from './bars.ts';
import { MIN, addDays, dow, isTradingDay, rthClose, zoned, NY } from './time.ts';
import { fromU } from './money.ts';
export type Kind = 'candles' | 'contract' | 'fills' | 'unverified';
/** error: the figures of this trade cannot be trusted. warn: they are probably right, but something is missing. */
export type Issue = { kind: Kind; level: 'error' | 'warn' | 'wait'; text: string; fix?: 'candles' | 'costs' | 'edit' };
export const KINDS: Record<Kind, { l: string; ok: string }> = { candles: { l: 'Missing candles', ok: 'Every trade has its candles' }, contract: { l: 'Contract month', ok: 'Every trade is in the right contract' }, fills: { l: 'Mismatched fills', ok: 'Every fill fits the market and the trade' }, unverified: { l: 'Unverified trades', ok: 'Every trade is verified' } };
const INDEX = new Set(['NQ', 'MNQ', 'ES', 'MES', 'YM', 'MYM', 'RTY', 'M2K']), CODE = 'FGHJKMNQUVXZ';
const third = (y: number, m: number): string => { const f = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); return new Date(Date.UTC(y, m - 1, 1 + ((5 - f + 7) % 7) + 14)).toISOString().slice(0, 10); };
/** Quarterly index futures: last trading day is the third Friday, volume moves on in the week before. During that week both months are accepted. */
export function monthCheck(contract: string, inst: string, day: string): { ok: boolean; expired: boolean; want: string } | null {
  if (!INDEX.has(inst)) return null; const m = contract.slice(inst.length).match(/^([FGHJKMNQUVXZ])(\d\d)$/); if (!m) return null; const mo = CODE.indexOf(m[1]!) + 1, yr = 2000 + +m[2]!, exp = third(yr, mo), y = +day.slice(0, 4);
  const list = [y, y + 1].flatMap(Y => [3, 6, 9, 12].map(M => ({ id: `${CODE[M - 1]}${String(Y).slice(2)}`, exp: third(Y, M) }))).filter(x => x.exp >= day), a = list[0]!, b = list[1]!, roll = addDays(a.exp, -8), id = m[1]! + m[2]!, late = day >= roll;
  if (day > exp) return { ok: false, expired: true, want: inst + (late ? b : a).id }; const ok = late ? id === b.id || id === a.id : id === a.id || (id === b.id && day >= addDays(roll, -3)); return { ok, expired: false, want: inst + (late ? b : a).id };
}
export type In = { t: Trade; parts: Part[]; bars: Bar[]; inst: Instrument; twins: Set<string>; lastDay?: string | null; /** Candles are on the way: what to say instead of an error. */ due?: string | null; /** Candles of the full-size contract stand in for now, so fills may lie a little outside. */ standIn?: boolean };
/** Minutes missing while the trade was open and in the 30 minutes before it, inside the regular session. Quiet markets are covered by a small allowance. */
export function missing(b: Bar[], t: Trade): { n: number; of: number } { const d = t.trading_date, open = zoned(d, '09:30', NY), close = zoned(d, rthClose(d), NY), a = Math.floor(t.entry_ts / MIN) * MIN, from = a >= open && a < close ? Math.max(open, a - 30 * MIN) : a, to = Math.floor((t.exit_ts ?? t.entry_ts) / MIN) * MIN; let n = 0, of = 0; for (let m = from; m <= to && of < 2000; m += MIN) { of++; const i = lower(b, m); if (b[i]?.t !== m) n++; } return { n, of }; }
export function checkTrade({ t, parts, bars, inst, twins, lastDay, due, standIn }: In): Issue[] {
  const o: Issue[] = [], tick = fromU(inst.tick_size_u), fut = inst.asset_class === 'future';
  const mi = bars.length ? missing(bars, t) : null; if (due && (!mi || mi.n > Math.max(1, mi.of * .05))) o.push({ kind: 'candles', level: 'wait', text: due, fix: 'candles' }); else if (!mi || mi.n === mi.of) o.push({ kind: 'candles', level: 'error', text: 'No candles are stored for this trade. Excursions, regime and simulations are empty.', fix: 'candles' }); else if (mi.n > Math.max(1, mi.of * .05)) o.push({ kind: 'candles', level: 'warn', text: `${mi.n} of ${mi.of} minutes around the trade are missing.`, fix: 'candles' });
  const mc = monthCheck(t.contract_id, t.instrument_id, t.trading_date); if (mc && !mc.ok) o.push({ kind: 'contract', level: mc.expired ? 'error' : 'warn', text: mc.expired ? `This contract had already expired. The active month was ${mc.want.slice(0, -2) + mc.want.slice(-1)}.` : `Most volume was in ${mc.want.slice(0, -2) + mc.want.slice(-1)} on this day.`, fix: 'edit' }); else if (!mc && fut && lastDay && t.trading_date > lastDay) o.push({ kind: 'contract', level: 'error', text: `This contract stopped trading on ${lastDay}.`, fix: 'edit' });
  if (fut && t.contract_id === t.instrument_id) o.push({ kind: 'contract', level: 'error', text: 'The contract month is missing.', fix: 'edit' });
  if (!parts.length) o.push({ kind: 'fills', level: 'error', text: 'No fills belong to this trade.', fix: 'edit' }); else {
    const c = core(parts, inst.point_value_u); if (c.net_u !== t.net_u || c.qty_u !== t.qty_u || c.avg_entry_u !== t.avg_entry_u || c.status !== t.status) o.push({ kind: 'fills', level: 'error', text: 'The stored result differs from what its fills add up to.', fix: 'edit' });
    let out = 0, near = 0; if (!standIn) for (const { exec: e } of parts) { const m = Math.floor(e.ts / MIN) * MIN, i = lower(bars, m), p = fromU(e.price_u), inBar = (b?: Bar): boolean => !!b && p >= b.l - tick / 2 && p <= b.h + tick / 2; if (bars[i]?.t !== m || inBar(bars[i])) continue; if (inBar(bars[i - 1]) || inBar(bars[i + 1])) near++; else out++; }
    if (out) o.push({ kind: 'fills', level: 'error', text: `${out} of ${parts.length} fills lie outside the candle of their minute. The time zone, the contract or the price is wrong.`, fix: 'edit' }); else if (near) o.push({ kind: 'fills', level: 'warn', text: `${near} of ${parts.length} fills fit only the candle next to their minute. The clock may be a few seconds off.` });
    if (parts.some(p => twins.has(p.exec.id))) o.push({ kind: 'fills', level: 'warn', text: 'The same fill exists twice from different sources. It may be counted double.', fix: 'edit' });
  }
  if (!isTradingDay(t.trading_date) && fut && dow(t.trading_date) % 6 === 0) o.push({ kind: 'fills', level: 'warn', text: 'The trading day falls on a weekend.' });
  if (t.status === 'open') o.push({ kind: 'unverified', level: 'warn', text: 'The position is still open in the journal. The closing fill may be missing.', fix: 'edit' });
  if (t.source === 'manual' || t.source === 'duplicate') o.push({ kind: 'unverified', level: 'warn', text: 'Typed in by hand, not confirmed by a broker file.' });
  if (fut && parts.length && !t.commission_u && !t.fees_u) o.push({ kind: 'unverified', level: 'warn', text: 'No commission is recorded, so the net result is higher than what you received.', fix: 'costs' });
  return o;
}
/** Fills that agree in everything but come from different imports or sources. */
export function twins(e: Exec[]): Set<string> { const m = new Map<string, Exec[]>(), out = new Set<string>(); for (const x of e) { const k = [x.account_id, x.contract_id, x.ts, x.side, x.price_u, x.qty_u].join('|'); (m.get(k) ?? m.set(k, []).get(k)!).push(x); } for (const l of m.values()) if (new Set(l.map(x => x.import_id ?? x.source)).size > 1) l.forEach(x => out.add(x.id)); return out; }
