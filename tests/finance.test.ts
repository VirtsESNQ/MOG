import { rateOf } from '../src/core/costs.ts';
import { goalRisk } from '../src/core/trades.ts';
import { describe, expect, it } from 'vitest';
import { core, enrich, group, initialRisk, rMultiple } from '../src/core/trades.ts';
import { pnl, toU, fromU } from '../src/core/money.ts';
import { drawdown, monteCarlo, perf } from '../src/core/metrics.ts';
import { account, checkDay, size } from '../src/core/rules.ts';
import { autoMap, dedupeKeys, detectDelimiter, num, numFormat, parseCsv, parseFills, parseOhlcv, symbol, when } from '../src/core/importers.ts';
import { compile } from '../src/core/formula.ts';
import { split, QUESTIONS } from '../src/core/research.ts';
import { INS, PV, at, ex, trade } from './h.ts';
const all = (l: ReturnType<typeof ex>[], pv = PV.NQ) => group(l).map(g => core(g.parts, pv));
describe('accounting', () => {
  it('values 20 points on NQ, MNQ and two MNQ', () => { expect(fromU(pnl(1, toU(20000), toU(20020), toU(1), PV.NQ))).toBe(400); expect(fromU(pnl(1, toU(20000), toU(20020), toU(1), PV.MNQ))).toBe(40); expect(fromU(pnl(1, toU(20000), toU(20020), toU(2), PV.MNQ))).toBe(80); });
  it('inverts a short', () => { const [t] = all([ex(-1, 1, 20020), ex(1, 1, 20000)]); expect(t!.direction).toBe(-1); expect(fromU(t!.gross_u)).toBe(400); expect(fromU(all([ex(-1, 1, 20000), ex(1, 1, 20020)])[0]!.gross_u)).toBe(-400); });
  it('deducts commission and fees once', () => { const t = all([ex(1, 1, 20000, 1, { commission_u: toU(2.05), fees_u: toU(.1) }), ex(-1, 1, 20020, 2, { commission_u: toU(2.05) })])[0]!; expect(fromU(t.net_u)).toBe(395.8); });
  it('reconciles scaling in and partial exits', () => { const t = all([ex(1, 1, 20000), ex(1, 2, 20003), ex(-1, 1, 20010), ex(-1, 2, 20020)])[0]!; expect(fromU(t.avg_entry_u)).toBe(20002); expect(t.max_qty_u).toBe(3e6); expect(fromU(t.gross_u)).toBe((20010 + 40040 - 20000 - 40006) * 20); });
  it('keeps thirds exact on a closed trade', () => { const t = all([ex(1, 1, 100), ex(1, 2, 100.25), ex(-1, 3, 101)])[0]!; expect(fromU(t.gross_u)).toBe((303 - 300.5) * 20); });
  it('realises part of an open position', () => { const t = all([ex(1, 2, 100), ex(-1, 1, 110)])[0]!; expect(t.status).toBe('open'); expect(t.exit_ts).toBeNull(); expect(fromU(t.gross_u)).toBe(200); });
  it('splits a reversal into two trades and prorates its fee', () => { const r = all([ex(1, 1, 100), ex(-1, 3, 110, undefined, { commission_u: toU(3) }), ex(1, 2, 105)]); expect(r.map(t => t.direction)).toEqual([1, -1]); expect(r.map(t => fromU(t.gross_u))).toEqual([200, 200]); expect(r.map(t => fromU(t.commission_u))).toEqual([1, 2]); });
  it('groups by account and contract', () => { expect(group([ex(1, 1, 100, 1), ex(-1, 1, 101, 2, { account_id: 'B' }), ex(-1, 1, 101, 3, { contract_id: 'NQM27' })])).toHaveLength(3); });
  it('uses the usual stop only where a trade has none', () => { const t = { instrument_id: 'MNQ', max_qty_u: toU(2) }; expect(goalRisk(t, 20, toU(2))).toBe(toU(80)); expect(goalRisk({ ...t, instrument_id: 'ES' }, 20, toU(50))).toBeNull(); expect(goalRisk(t, 0, toU(2))).toBeNull(); expect(rMultiple(toU(-90), goalRisk(t, 20, toU(2)))).toBeCloseTo(-1.125); });
  it('takes published fees, and your own amount first', () => { expect(rateOf('MNQ', 0, 'Lucid funded 1')).toEqual({ u: 500000, from: 'Lucid' }); expect(rateOf('NQ', 0, 'lucid')!.u).toBe(1750000); expect(rateOf('MNQ', 0, 'Apex 1')).toEqual({ u: 360000, from: 'CME and NFA' }); expect(rateOf('MNQ', 620000, 'Lucid')).toEqual({ u: 620000, from: 'yours' }); expect(rateOf('ES', 0, 'Apex')).toBeNull(); expect(rateOf('MNQ', 0, 'Lucid', false)).toBeNull(); });
  it('never invents risk', () => { const b = { direction: 1 as const, avg_entry_u: toU(100), max_qty_u: toU(1), risk_u: null, risk_source: null }; expect(initialRisk({ ...b, stop_u: null }, PV.NQ)).toBeNull(); expect(initialRisk({ ...b, stop_u: toU(101) }, PV.NQ)).toBeNull(); expect(rMultiple(5, null)).toBeNull(); expect(fromU(initialRisk({ ...b, stop_u: toU(80) }, PV.NQ)!)).toBe(400); });
});
describe('metrics', () => {
  it('measures drawdown from the historical peak', () => { const d = drawdown([100, -50, -30, 200, -10]); expect(d.max).toBe(80); expect(d.current).toBe(10); expect(drawdown([-40, 10]).max).toBe(40); });
  it('handles zero denominators', () => { const p = perf([trade('2026-03-03', '10:00', 50)]); expect(p.profitFactor).toBeNull(); expect(p.payoff).toBeNull(); expect(p.totalR).toBeNull(); expect(perf([]).winRate).toBeNull(); });
  it('computes the core set', () => { const p = perf([trade('2026-03-03', '10:00', 300), trade('2026-03-03', '10:10', -100), trade('2026-03-04', '10:00', -50), trade('2026-03-04', '10:20', 0)]); expect(p.net).toBe(150); expect(p.profitFactor).toBe(2); expect(p.expectancy).toBe(37.5); expect(p.be).toBe(1); expect(p.maxDD).toBe(150); expect(p.days).toBe(2); expect(p.calmar).toBeNull(); });
  it('sequences only trades that had already closed', () => { const a = trade('2026-03-03', '10:00', -100, { exit_ts: at('2026-03-03', '10:30') }), b = trade('2026-03-03', '10:10', 50), c = trade('2026-03-03', '10:40', 50); enrich([a, b, c]); expect([b.seq, b.prev, b.dayNetBefore]).toEqual([2, 'none', 0]); expect(c.prev).toBe('loss'); });
  it('Monte Carlo probabilities add up and respect limits', () => { const m = monteCarlo([[-10]], { sims: 50, horizon: 20, blocks: false, scale: 1, start: 0, target: 100, maxDD: 100, trailing: false }); expect(m.bust).toBe(1); expect(m.hit + m.bust + m.neither).toBe(1); });
});
describe('accounts and rules', () => {
  const t = [trade('2026-03-03', '10:00', 300), trade('2026-03-04', '10:00', 200)];
  it('keeps deposits and withdrawals out of performance', () => { const a = account(t, [{ ts: 1, kind: 'deposit', amount_u: toU(5000) }, { ts: 2, kind: 'withdrawal', amount_u: toU(1000) }], toU(25000), {}); expect(a.pl).toBe(500); expect(a.balance).toBe(29500); expect(perf(t).net).toBe(500); });
  it('trails the end-of-day floor up to its lock', () => { const a = account([...t, trade('2026-03-05', '10:00', -400)], [], toU(25000), { maxDrawdown: 1000, ddMode: 'eod', ddLockAt: 24400 }); expect(a.floor).toBe(24400); expect(a.buffer).toBe(700); expect(a.failed).toBeNull(); });
  it('checks consistency', () => { expect(account(t, [], 0, { consistency: 50 }).consOk).toBe(false); expect(account(t, [], 0, { consistency: 60 }).consOk).toBe(true); });
  it('sizes within every limit', () => { expect(size({ risk: 100, stop: 20, pv: 2 }).contracts).toBe(2); expect(size({ risk: 1000, stop: 20, pv: 20, capDaily: 500 })).toMatchObject({ contracts: 1, limit: 'the remaining daily loss limit' }); });
  it('does not pass a rule it cannot judge', () => { const c = checkDay(t.slice(0, 1), [{ id: 'x', name: '', kind: 'max_risk', params: { usd: 1 }, active: 1 }], { pre: false, post: false, widened: new Set(), visuals: new Set(), manual: new Map() }); expect(c[0]!.pass).toBeNull(); });
});
const CSV = `symbol,_priceFormat,_priceFormatType,_tickSize,buyFillId,sellFillId,qty,buyPrice,sellPrice,pnl,boughtTimestamp,soldTimestamp,duration
MNQH7,-2,0,0.25,11,21,2,20000.00,20020.00,$80.00,01/05/2027 15:41:17,01/05/2027 15:45:01,3min
MNQH7,-2,0,0.25,12,22,1,20050.00,20040.00,$(20.00),01/05/2027 15:51:17,01/05/2027 15:50:01,1min
MNQH7,-2,0,0.25,12,23,1,20050.00,20045.00,$(10.00),01/05/2027 15:51:17,01/05/2027 15:50:05,1min`;
describe('imports', () => {
  it('reads Tradovate Performance and matches its P&L', () => { const g = parseCsv(CSV, ','), m = autoMap(g, 'Europe/Berlin'), p = parseFills(g, m, INS); expect(m.kind).toBe('tradovate-performance'); expect(p.errors).toEqual([]); expect(p.fills).toHaveLength(5); expect(p.fills.find(f => f.id === '12')!.qty_u).toBe(2e6); expect(p.reported.every(r => r.pnl === r.calc)).toBe(true); expect(p.fills[0]!.ts).toBe(at('2027-01-05', '09:41:17')); expect(p.fills[0]!.sym.id).toBe('MNQH27'); });
  it('gives identical fills distinct keys that survive a re-import', () => { const g = parseCsv('time,symbol,side,qty,price\n2026-03-03 10:00:00,NQH6,Buy,1,20000\n2026-03-03 10:00:00,NQH6,Buy,1,20000', ','), k = () => dedupeKeys(parseFills(g, autoMap(g, 'America/New_York'), INS).fills, () => 'A'); expect(new Set(k()).size).toBe(2); expect(k()).toEqual(k()); });
  it('reads German and US numbers', () => { expect(num('1.234,56')).toBe(1234.56); expect(num('1,234.56')).toBe(1234.56); expect(num('$(90.00)')).toBe(-90); expect(num('25,5')).toBe(25.5); expect(num('abc')).toBeNull(); expect(numFormat(['25.123,25', '25.124,50'])).toBe('de'); expect(num('25.123', 'de')).toBe(25123); });
  it('detects delimiters and quoted cells', () => { expect(detectDelimiter('a;b;c\n1;2,5;3')).toBe(';'); expect(detectDelimiter('a\tb\n1\t2')).toBe('\t'); expect(parseCsv('"a,1",b\n', ',')).toEqual([['a,1', 'b']]); });
  it('parses dates, milliseconds and rejects impossible ones', () => { expect(when('03.02.2026 15:30:00.250', 'Europe/Berlin', 'dmy')).toBe(Date.UTC(2026, 1, 3, 14, 30, 0, 250)); expect(when('2/3/2026 3:30:00 PM', 'UTC', 'mdy')).toBe(Date.UTC(2026, 1, 3, 15, 30)); expect(when('02/31/2026 10:00', 'UTC', 'mdy')).toBeNull(); expect(when('1751409877000000000', 'UTC', 'ymd')).toBe(1751409877000); });
  it('resolves contract symbols', () => { const r = new Set(['NQ', 'MNQ', 'ES']), t = Date.UTC(2026, 11, 1); expect(symbol('NQH7', t, r)!.id).toBe('NQH27'); expect(symbol('MNQU6.CME', Date.UTC(2026, 7, 1), r)!.id).toBe('MNQU26'); expect(symbol('NQ 03-27', t, r)!.id).toBe('NQH27'); expect(symbol('NQZ9', Date.UTC(2029, 5, 1), r)!.id).toBe('NQZ29'); });
  it('reports unreadable rows without dropping good ones', () => { const g = parseCsv('time,symbol,side,qty,price\nbad,NQH6,Buy,1,20000\n2026-03-03 10:00:00,NQH6,Sell,1,20000', ','), p = parseFills(g, autoMap(g, 'UTC'), INS); expect(p.fills).toHaveLength(1); expect(p.errors[0]!.line).toBe(2); });
  it('reads OHLCV with split date and time', () => { const p = parseOhlcv(parseCsv('Date, Time, Open, High, Low, Last, Volume\n2026/3/3, 09:30:00, 1, 3, 0.5, 2, 10', ','), { tz: 'America/New_York' }); expect(p.rows[0]).toEqual({ t: at('2026-03-03', '09:30'), o: 1, h: 3, l: .5, c: 2, v: 10 }); });
});
describe('formula and research', () => {
  it('evaluates safely', () => { const g = (n: string) => ({ net: 10, risk: 4 })[n] ?? null; expect(compile('if([net] > 5 and risk = 4, round(net / risk, 1), 0)')(g)).toBe(2.5); expect(compile('net / 0')(g)).toBeNull(); expect(compile('missing + 1')(g)).toBeNull(); expect(compile('-2 + 3 * 2 ^ 2')(g)).toBe(10); expect(() => compile('constructor("x")')).toThrow(); expect(() => compile('a; b')).toThrow(); });
  it('stops after the first loser and keeps overlapping entries', () => { const a = trade('2026-03-03', '10:00', -10), b = trade('2026-03-03', '10:05', 50), c = trade('2026-03-04', '10:05', 50); const q = QUESTIONS.find(q => q.id === 'stoploss')!.sets!([a, b, c], 0)[0]![1]; expect(q.map(t => t.id)).toEqual([a.id, c.id]); });
  it('splits chronologically', () => { const l = ['05', '02', '03', '04'].map(d => trade('2026-03-' + d, '10:00', 1)), [i, o] = split(l, .5); expect(i.every(x => o.every(y => x.entry_ts < y.entry_ts))).toBe(true); });
});

import { legs as _legs, planOf as _plan, versusPlan as _vs } from '../src/core/trades.ts';
describe('chart lines and the usual plan', () => {
  it('connects entries to exits first in, first out', () => { const L = (l: [number, number][], d = 1) => _legs(l.map(([side, q]) => ({ side, q })), d); expect(L([[1, 2], [-1, 1], [-1, 1]])).toEqual([[0, 1], [0, 2]]); expect(L([[1, 1], [1, 1], [-1, 2]])).toEqual([[0, 2], [1, 2]]); expect(L([[-1, 1], [1, 1]], -1)).toEqual([[0, 1]]); expect(L([[1, 1]])).toEqual([]); });
  it('places goals on the right side and keeps unknown values unknown', () => { const t = { instrument_id: 'MNQ', direction: -1 as const, avg_entry_u: 20000e6, avg_exit_u: 19950e6, status: 'closed' as const, mae_u: 5e6, mfe_u: 70e6 }; expect(_plan(t, 20, 60)).toEqual({ stop_u: 20020e6, target_u: 19940e6 }); expect(_plan({ ...t, instrument_id: 'ES' }, 20, 60)).toBeUndefined(); expect(_vs(t, 20, 60)).toMatchObject({ got: 50, hit: false, offered: true, held: true }); expect(_vs({ ...t, mfe_u: null, mae_u: null }, 20, 60).offered).toBeNull(); });
});
