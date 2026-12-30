import { describe, expect, it } from 'vitest';
import type { Trade } from '../src/core/types.ts';
import { causes, lastDay, trust, verdict, within } from '../src/core/plain.ts';
import { buildFields } from '../src/core/fields.ts';
import { trade } from './h.ts';
const F = new Map(buildFields({ labels: new Map([['f', 'Fearful']]), accounts: new Map(), strategies: new Map([['a', 'Flag'], ['b', 'Fade']]), be_u: 0, custom: [] } as any).map(f => [f.id, f]));
const T = (id: string, net: number, x: Partial<Trade> = {}): Trade => ({ ...trade('2026-12-21', '10:00', net), id, ctx: {}, emo_before: [], mistakes: [], confluences: [], plan_followed: null, strategy_id: null, ...x }) as Trade, ids = (l: { title: string }[]): string[] => l.map(x => x.title);
describe('plain words', () => {
  it('explains the result from wins, losses and their size', () => {
    expect(verdict([T('1', 100), T('2', 100), T('3', -500)])).toMatchObject({ net: -300, mood: 'down', wins: 2, losses: 1, avgWin: 100, avgLoss: 500, why: 'You win more often than you lose, but your losses are too big.' });
    expect(verdict([T('1', 500), T('2', -100), T('3', -100)]).why).toBe('You lose more often than you win, but your wins are big enough to pay for it.');
    expect(verdict([T('1', 50)]).why).toBe('No losing trade so far.'); expect(verdict([])).toMatchObject({ n: 0, net: 0, mood: 'flat', why: '' });
  });
  it('puts own mistakes first and says what is left without them', () => {
    const ts = [T('1', 300, { strategy_id: 'a' }), T('2', 300, { strategy_id: 'a' }), T('3', 300, { strategy_id: 'a' }), T('4', -400, { strategy_id: 'b' }), T('5', -100, { strategy_id: 'b' }), T('6', -300, { strategy_id: 'b' })], c = causes(ts, F, [{ name: 'FOMO', ids: ['5', '6'] }, { name: 'Two trades a day', ids: ['4', '6'], rule: true }]);
    expect(c.cost[0]).toMatchObject({ title: 'Breaking “Two trades a day”', net: -700, without: 800, own: true }); expect(c.cost[1]).toMatchObject({ title: 'FOMO', net: -400, without: 500, face: 'FOMO' }); expect(ids(c.cost)).toContain('Fade'); expect(ids(c.earn)).toContain('Flag');
  });
  it('names the same trades once and never blames a mistake that made money', () => { const ts = [T('1', 100), T('2', 100), T('3', -200), T('4', -200)], c = causes(ts, F, [{ name: 'FOMO', ids: ['3', '4'] }, { name: 'Greed', ids: ['4', '3'] }, { name: 'Hesitation', ids: ['1', '2'] }]); expect(ids(c.cost)).toEqual(['FOMO']); });
  it('says how far a number can be trusted', () => { expect(trust({ n: 4, level: 'early' })).toContain('luck'); expect(trust({ n: 12, level: 'hint' })).toContain('not proof'); expect(trust({ n: 40, level: 'solid' })).toBe('Holds up over 40 trades.'); });
  it('cuts the periods, and keeps the evening session in today', () => {
    const at = (id: string, d: string): Trade => T(id, 1, { trading_date: d }), ts = [at('old', '2026-11-30'), at('mon', '2026-12-01'), at('week', '2026-12-21'), at('wed', '2026-12-23'), at('eve', '2026-12-24')], n = (s: Parameters<typeof within>[1], d: string): string[] => within(ts, s, d).map(t => t.id);
    expect(n('day', '2026-12-23')).toEqual(['wed', 'eve']); expect(n('week', '2026-12-23')).toEqual(['week', 'wed', 'eve']); expect(n('month', '2026-12-23')).toHaveLength(4); expect(n('all', '2026-12-23')).toHaveLength(5); expect(n('day', '2026-12-26')).toEqual([]);
    expect(lastDay(ts, '2026-12-23').map(t => t.id)).toEqual(['week']); expect(lastDay(ts, '2026-12-26').map(t => t.id)).toEqual(['eve']); expect(lastDay(ts, '2026-11-30')).toEqual([]);
  });
});
