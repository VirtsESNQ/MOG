import { describe, expect, it, vi } from 'vitest';
vi.hoisted(() => { (globalThis as any).window ??= globalThis; (globalThis as any).addEventListener ??= () => {}; (globalThis as any).document ??= { createElement: () => ({}), addEventListener: () => {}, documentElement: {} }; });
import { ahead, slot, tape, timing } from '../src/floor/storeys.ts';
import { BOARDS, HANG, plain } from '../src/floor/boards.ts';
import { ROOMS } from '../src/floor/plan.ts';
import { gift, newCode, readGift } from '../src/core/visit.ts';
describe('the storeys', () => {
  it('counts the short way round the kart track', () => { expect(ahead(358, 2, 360)).toBe(4); expect(ahead(2, 358, 360)).toBe(-4); });
  it('pays less than it takes at the slot machines', () => { let n = 0; for (let a = 0; a < 6; a++) for (let b = 0; b < 6; b++) for (let c = 0; c < 6; c++) n += slot(a, b, c); expect(slot(0, 0, 0)).toBe(40); expect(n / 216).toBeLessThan(1); expect(n / 216).toBeGreaterThan(.7); });
  it('follows the crowd in the pit', () => { expect(tape(100, 10, 1, .5)).toBe(110); expect(tape(2, -50, 1, .5)).toBe(1); });
  it('rates the beat', () => { expect([timing(.01), timing(-.1), timing(.3)]).toEqual([100, 50, 0]); });
});
describe('the journal boards', () => {
  it('hang inside the second room', () => { const [[x0, z0, x1, z1]] = ROOMS.find(x => x.id === 'desks')!.at as [[number, number, number, number]]; expect(Object.keys(HANG).sort()).toEqual(BOARDS.map(b => b.id).sort()); for (const [x, z] of Object.values(HANG)) { expect(x).toBeGreaterThan(x0); expect(x).toBeLessThan(x1); expect(z).toBeGreaterThan(z0); expect(z).toBeLessThan(z1 + .2); } });
  it('turns a written note into plain words', () => { expect(plain('Waited for the pullback')).toContain('Waited for the pullback'); });
});
describe('the file for a browser', () => {
  it('opens only with its own code', async () => { const code = newCode(), b = { money: false, rows: [] }, s = await gift(code, { name: 'A', look: 'Calm', at: 5, board: b }); expect(s).not.toContain('Calm'); expect(await readGift(newCode(), s)).toBeNull(); expect((await readGift(code, s))?.name).toBe('A'); });
});
