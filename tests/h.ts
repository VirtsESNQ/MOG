import type { Bar, Exec, Instrument, Trade } from '../src/core/types.ts';
import { toU } from '../src/core/money.ts';
import { core } from '../src/core/trades.ts';
import { zoned, NY, tradingDate, MIN } from '../src/core/time.ts';
export const PV = { NQ: 20_000_000, MNQ: 2_000_000 };
export const INS = new Map<string, Instrument>([['NQ', 20], ['MNQ', 2], ['ES', 50], ['MES', 5]].map(([id, p]) => [id as string, { id: id as string, name: '', asset_class: 'future', tick_size_u: 250000, point_value_u: +p! * 1e6, currency: 'USD', exchange: 'CME', commission_u: 0, builtin: 1 }]));
let n = 0; export const ex = (side: 1 | -1, qty: number, price: number, ts = ++n * 1000, o: Partial<Exec> = {}): Exec => ({ id: 'e' + ++n, dedupe_key: 'k' + n, account_id: 'A', instrument_id: 'NQ', contract_id: 'NQH27', ts, side, qty_u: toU(qty), price_u: toU(price), commission_u: 0, fees_u: 0, broker_id: null, import_id: null, source: 'manual', raw_ts: null, raw_tz: null, seq: n, deleted_at: null, ...o });
export const at = (d: string, t: string): number => zoned(d, t, NY);
export function trade(day: string, time: string, net: number, o: Partial<Trade> = {}): Trade { const ts = at(day, time), c = core([{ exec: ex(1, 1, 100, ts), qty_u: 1e6 }, { exec: ex(-1, 1, 100, ts + 60000), qty_u: 1e6 }], PV.MNQ); return { ...c, net_u: toU(net), gross_u: toU(net), id: 't' + ++n, account_id: 'A', instrument_id: 'NQ', contract_id: 'NQH27', source: 'manual', trading_date: tradingDate(ts), stop_u: null, target_u: null, risk_u: null, ratings: {}, tags: [], mistakes: [], confluences: [], emo_before: [], emo_during: [], emo_after: [], custom: {}, ctx: {}, r: null, pv: 2, seq: 1, prev: 'none', prevDay: 'none', streak: 0, score: null, mfe_u: null, mae_u: null, reviewed: 0, strategy_id: null, ...o } as Trade; }
/** Deterministic minute bars from a price function. */
export const mk = (from: number, count: number, f: (i: number) => number, r = 1): Bar[] => Array.from({ length: count }, (_, i) => { const o = f(i), c = f(i + 1); return { t: from + i * MIN, o, c, h: Math.max(o, c) + r, l: Math.min(o, c) - r, v: 100 + i % 7 }; });
