import { expect, test } from 'vitest';
import { due, fromTx, later, lines, perMonth, totals } from '../src/core/ledger.ts';
import { groups, readDay, readR, readTable, readTime, stats, trust } from '../src/core/backtest.ts';
test('the 31st becomes the last day of a short month and comes back', () => { expect([1, 2, 12].map(n => later('2026-01-31', n))).toEqual(['2026-02-28', '2026-03-31', '2027-01-31']); expect(later('2026-12-05', 1)).toBe('2027-01-05'); });
test('something monthly is paid once a month, until its end and never before it is due', () => {
  const c = { day: '2026-09-15', cat: 'software' as const, amount: 30, firm: 'TradingView', every: 'month' as const };
  expect(lines('a', c, '2026-12-14').map(x => x.day)).toEqual(['2026-09-15', '2026-10-15', '2026-11-15']); expect(lines('a', { ...c, end: '2026-10-20' }, '2026-12-31')).toHaveLength(2); expect(lines('a', { ...c, every: 'once' }, '2026-12-31')).toHaveLength(1); expect(lines('a', c, '2026-01-01')).toEqual([]);
  expect(perMonth([c, { ...c, every: 'year', amount: 120 }, { ...c, end: '2026-10-01' }], '2026-12-01')).toBe(40); expect(due(c, '2026-12-16')).toBe('2027-01-15'); expect(due({ ...c, end: '2026-12-20' }, '2026-12-16')).toBe(null);
});
test('payouts minus costs, by kind, firm and month with empty months kept', () => {
  const tx = (kind: string, a: number) => fromTx({ id: kind, kind, amount_u: a * 1e6, account_id: 'x' }, '2026-12-02', 'Apex'), l = [tx('payout', 1500)!, tx('fee', 167)!, ...lines('s', { day: '2026-10-01', cat: 'software', amount: 50, firm: 'ATAS' }, '2026-12-31')], t = totals(l);
  expect(tx('deposit', 9)).toBe(null); expect([t.in, t.out, t.net]).toEqual([1500, 217, 1283]); expect(t.firms.map(f => [f.firm, f.net])).toEqual([['Apex', 1333], ['ATAS', -50]]); expect(t.months.map(m => m.m)).toEqual(['2026-10', '2026-11', '2026-12']); expect(t.months[1]).toEqual({ m: '2026-11', in: 0, out: 0 });
});
test('numbers of a backtest', () => {
  const s = stats([2, -1, -1, 0, 2, null].map(r => ({ r }))); expect([s.n, s.wins, s.losses, s.even, s.total, s.win, s.pf, s.dd, s.streak]).toEqual([5, 2, 2, 1, 2, .5, 2, 2, 2]); expect(s.curve).toEqual([0, 2, 1, 0, 0, 2]); expect(s.lo!).toBeLessThan(0); expect(s.hi!).toBeGreaterThan(.4);
  const good = stats(Array.from({ length: 60 }, (_, i) => ({ r: i % 2 ? 2 : -1 }))); expect(good.lo!).toBeGreaterThan(0); expect(trust(good)).toContain('above zero'); expect(stats([]).avg).toBe(null); expect(trust(stats([]))).toContain('30');
});
test('dates, times and results as people write them', () => {
  expect(['2026-12-01', '01.12.2026', '12/1/2026', '13/1/2026', '1.2.26', '31.02.2026', 'hello'].map(readDay)).toEqual(['2026-12-01', '2026-12-01', '2026-12-01', '2026-01-13', '2026-02-01', null, null]); expect(['9:35', '09:35:10', '1:05 PM', '12:01 am', '25:00'].map(readTime)).toEqual(['09:35', '09:35', '13:05', '00:01', null]); expect(['2R', '+1,5', '−1', '1.5 r', 'x'].map(readR)).toEqual([2, 1.5, -1, 1.5, null]);
});
test('rows from Google Sheets with a header, unknown columns are kept', () => {
  const r = readTable('#\tDate\tSide\tResult\tSetup\tSession\tNotes\n1\t01.12.2026\tlong\tWin\tFVG\tNY\t"two\nlines"\n2\t\tshort\tL\tFVG\tLondon\t\n3\t02.12.2026\tshort\t?\t\t\t', 2);
  expect(r.cols).toEqual(['Session']); expect(r.open).toBe(1); expect(r.rows[0]).toEqual({ day: '2026-12-01', time: '', side: 'long', r: 2, tag: 'FVG', note: 'two\nlines', x: { Session: 'NY' } }); expect(r.rows[1]).toMatchObject({ day: '2026-12-01', side: 'short', r: -1 });
});
test('rows without a header are recognised by what is in them', () => { const r = readTable('2026-12-01,09:40,long,2,clean\n2026-12-01,10:15,short,-1,late', 2); expect(r.rows).toMatchObject([{ day: '2026-12-01', time: '09:40', side: 'long', r: 2, note: 'clean' }, { r: -1, side: 'short' }]); expect(readTable('W\nL\nBE', 3).rows.map(x => x.r)).toEqual([3, -1, 0]); expect(readTable('', 2).rows).toEqual([]); });
test('a loss written without a minus stays a loss', () => { expect(readTable('Result\tR\nLoss\t1\nWin\t2.5', 2).rows.map(x => x.r)).toEqual([-1, 2.5]); });
test('results by group', () => { const mk = (tag: string, r: number) => ({ day: '', time: '', side: '' as const, r, tag, note: '' }); expect(groups([mk('A', 2), mk('B', -1), mk('A', -1), mk('', 5)], x => x.tag).map(g => [g.k, g.s.total])).toEqual([['A', 1], ['B', -1]]); });
