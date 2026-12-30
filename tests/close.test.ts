import { describe, expect, it } from 'vitest';
import { closable, flip, followed, suggest } from '../src/core/close.ts';
import type { Check } from '../src/core/rules.ts';
import { trade } from './h.ts';
const D = '2026-12-23', t = trade(D, '10:00', 50), end = t.exit_ts!, no = new Set<string>();
describe('day close', () => {
  it('waits until trading is over', () => { expect(closable([t], no, D, end + 5 * 60000)).toBeNull(); expect(closable([t], no, D, end + 20 * 60000)).toBe(D); expect(closable([t], no, D, end, 0)).toBe(D); expect(closable([{ ...t, status: 'open' }], no, D, end + 9e6)).toBeNull(); });
  it('offers only the latest day, once, and lets old days rest', () => { const old = trade('2026-12-21', '10:00', 5); expect(closable([old, t], no, '2026-12-24', end + 9e7)).toBe(D); expect(closable([old, t], new Set([D]), '2026-12-24', end + 9e7)).toBeNull(); expect(closable([t], no, '2027-01-15', end + 9e9)).toBeNull(); expect(closable([], no, D, end)).toBeNull(); });
  it('keeps own words when answers are switched', () => { const a = flip('My own note', 'Stayed calm'); expect(a).toBe('My own note\nStayed calm'); expect(flip(a, 'Stayed calm')).toBe('My own note'); expect(flip('Stayed calm', 'Stayed calm')).toBeNull(); expect(flip('FOMO', 'FOMO', true)).toBe('FOMO'); });
  it('judges the plan only when every trade has an answer', () => { expect(followed([])).toBeNull(); expect(followed([{ plan_followed: 1 }, { plan_followed: null }])).toBeNull(); expect(followed([{ plan_followed: 1 }, { plan_followed: 0 }])).toBe(false); expect(followed([{ plan_followed: 1 }])).toBe(true); });
  it('suggests from mistakes first, then broken rules', () => { const c = (kind: string, params: object, pass: boolean | null): Check => ({ rule: { id: kind, name: kind, kind, params, active: 1 }, pass }); expect(suggest(['Greed', 'FOMO', 'Chasing price'], [c('max_trades', { n: 2 }, false), c('time_window', { from: '09:30', to: '11:00' }, true), c('stop_not_widened', {}, null)])).toEqual(['Wait for my setup', 'Take the target', 'At most 2 trades']); expect(suggest([], [])).toEqual([]); });
});
