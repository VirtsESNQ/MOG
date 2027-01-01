import { describe, expect, it } from 'vitest';
import { twin, cnbcSymbol, pause, readCnbc, readYahoo, yahooSymbol } from '../src/core/feeds.ts';
import { checkTrade } from '../src/core/integrity.ts';
const T = 1798468680, y = (symbol: string, ts: number[], c: (number | null)[]): string => JSON.stringify({ chart: { result: [{ meta: { symbol, dataGranularity: '1m' }, timestamp: ts, indicators: { quote: [{ open: c, high: c, low: c, close: c, volume: c.map(() => 5) }] } }], error: null } });
describe('free candle sources', () => {
  it('knows the mini of every micro and the other way round', () => {
    expect(twin('MNQH27', 'MNQ')).toEqual({ c: 'NQH27', inst: 'NQ' }); expect(twin('NQH27', 'NQ')).toEqual({ c: 'MNQH27', inst: 'MNQ' }); expect(twin('M2KZ26', 'M2K')).toEqual({ c: 'RTYZ26', inst: 'RTY' });
    expect(twin('MNQ', 'MNQ')).toBeNull(); expect(twin('ZBH27', 'ZB')).toBeNull();
  });
  it('asks for the exact contract', () => { expect(yahooSymbol('MNQH27', 'MNQ', 'CME')).toBe('MNQH27.CME'); expect(yahooSymbol('MYMH27', 'MYM', 'CBOT')).toBe('MYMH27.CBT'); expect(yahooSymbol('MNQ', 'MNQ', 'CME')).toBeNull(); expect(yahooSymbol('MNQH27', 'MNQ', 'NYSE')).toBeNull(); });
  it('uses the full-size contract of the same month at CNBC', () => { expect(cnbcSymbol('MNQH27', 'MNQ')).toEqual({ symbol: '@ND.1', big: 'NQH27' }); expect(cnbcSymbol('M2KH27', 'M2K')).toEqual({ symbol: '@TFS.1', big: 'RTYH27' }); expect(cnbcSymbol('AAPL', 'AAPL')).toBeNull(); });
  it('drops empty minutes, seconds in between and the running minute', () => { expect(readYahoo(y('MNQH27.CME', [T, T + 60, T + 120, T + 180, T + 185], [1, null, 3, 4, 5]), 'MNQH27.CME').map(b => b.c)).toEqual([1, 3]); });
  it('refuses another contract or an error', () => { expect(() => readYahoo(y('MNQM27.CME', [T], [1]), 'MNQH27.CME')).toThrow(/instead/); expect(() => readYahoo('{"chart":{"result":null,"error":{"description":"Not found"}}}', 'X')).toThrow('Not found'); expect(() => readCnbc('{"barData":{"symbol":"NQM27","priceBars":[]}}', 'NQH27')).toThrow(/instead/); expect(() => readCnbc('{"status":"ERROR"}', 'NQH27')).toThrow(); });
  it('reads CNBC', () => { const b = (m: number) => ({ open: '1.5', high: '3', low: '1', close: '2', volume: 7, tradeTimeinMills: (T + m * 60) * 1000 }); expect(readCnbc(JSON.stringify({ barData: { symbol: 'NQH27', priceBars: [b(0), b(1)] } }), 'NQH27')).toEqual([{ t: T * 1000, o: 1.5, h: 3, l: 1, c: 2, v: 7 }]); });
  it('slows down after misses', () => { expect([0, 3, 4, 5, 20].map(n => pause(true, n))).toEqual([2, 2, 4, 8, 30]); expect(pause(false, 0)).toBe(30); });
  it('shows a fresh trade as waiting, not as an error', () => { const t = { contract_id: 'MNQH27', instrument_id: 'MNQ', trading_date: '2026-12-28', entry_ts: T * 1000, exit_ts: T * 1000 + 6e4 } as never, base = { t, parts: [], bars: [], inst: { tick_size_u: 250000, asset_class: 'future', point_value_u: 2e6 } as never, twins: new Set<string>() }; expect(checkTrade({ ...base, due: 'Soon' })[0]).toMatchObject({ kind: 'candles', level: 'wait', text: 'Soon' }); expect(checkTrade(base)[0]).toMatchObject({ kind: 'candles', level: 'error' }); });
});
