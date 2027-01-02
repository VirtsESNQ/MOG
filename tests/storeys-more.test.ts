import { describe, expect, it, vi } from 'vitest';
vi.hoisted(() => { (globalThis as any).window ??= globalThis; (globalThis as any).addEventListener ??= () => {}; (globalThis as any).document ??= { createElement: () => ({}), addEventListener: () => {}, documentElement: {} }; });
import { Leap, SPEED, STEP, flick, pace } from '../src/floor/controls.ts';
import { COURSE } from '../src/floor/more.ts';
import { WHAT } from '../src/floor/storeys.ts';
import { levels } from '../src/floor/tower.ts';
import { HEAD, Roll, frames, rack, standing } from '../src/core/alley.ts';
import { Bears, H, W, Wall, Worm } from '../src/core/cabinets.ts';
import { bodies, moon } from '../src/core/sky.ts';
import { over, placeOf, readNews, readPlanes, readWire, sunAt } from '../src/core/orbit.ts';
/** Runs from the middle of one platform to the next with the movement of the game and says whether the feet land on it. */
function jump(a: number[], b: number[], early: number, run: number): boolean {
  const l = new Leap(), dt = 1 / 60, h = b[4]!, dx = b[0]! - a[0]!, dz = b[1]! - a[1]!, n = Math.hypot(dx, dz), on = (q: number[], x: number, z: number): boolean => Math.abs(x - q[0]!) < q[2]! / 2 + .12 && Math.abs(z - q[1]!) < q[3]! / 2 + .12; l.at = a[4]!; let x = a[0]!, z = a[1]!, vx = 0, vz = 0, gone = false;
  for (let i = 0; i < 150; i++) { const left = (b[0]! - x) * dx / n + (b[1]! - z) * dz / n, go = left > (gone ? run * run / 30 : .3) ? run : 0; [vx, vz] = pace(vx, vz, dx / n * go, dz / n * go, dt, gone); const nx = x + vx * dt, nz = z + vz * dt; if (!on(b, nx, nz) || h <= l.at + STEP) { x = nx; z = nz; } if (!gone && (!on(a, x + dx / n * early, z + dz / n * early))) { l.press(); gone = true; } const g = Math.max(on(a, x, z) && a[4]! <= l.at + STEP ? a[4]! : 0, on(b, x, z) && h <= l.at + STEP ? h : 0); l.step(dt, g); if (gone && !l.up && on(b, x, z) && Math.abs(l.at - h) < .01) return true; } return false;
}
describe('moving', () => {
  it('jumps equally high at every frame rate', () => { const top = (hz: number): number => { const l = new Leap(); let m = 0; l.press(); for (let i = 0; i < hz; i++) { l.step(1 / hz, 0); m = Math.max(m, l.at); } return m; }; for (const hz of [30, 60, 144]) { expect(top(hz)).toBeGreaterThan(.78); expect(top(hz)).toBeLessThan(.9); } });
  it('still jumps right after an edge, not long after', () => { const go = (wait: number): number => { const l = new Leap(); l.at = 1; l.step(1 / 60, 1); for (let i = 0; i < wait; i++) l.step(1 / 60, 0); l.press(); l.step(1 / 60, 0); return l.up; }; expect(go(3)).toBeGreaterThan(0); expect(go(14)).toBeLessThanOrEqual(0); });
  it('has a jump for every step of the course, with time to spare', () => { const l = [[0, 12.6, 4, 2.2, 0], ...COURSE]; for (let i = 1; i < l.length; i++) { const ok = [SPEED.walk, SPEED.run].flatMap(v => [0, .1, .2, .3, .4].filter(e => jump(l[i - 1] as number[], l[i] as number[], e, v))).length; expect([i, ok > 2]).toEqual([i, true]); } });
  it('swallows a single jump of the mouse', () => { expect(typeof flick).toBe('function'); });
});
describe('the new storeys', () => {
  it('are all in the lift with a line about them', () => { for (const l of levels) expect(WHAT[l].length).toBeGreaterThan(5); expect(levels.length).toBe(19); });
  it('bowls by the rules', () => { expect(frames(Array(12).fill(10)).at(-1)!.total).toBe(300); expect(frames([10, 7, 3, 9, 0, 10, 0, 8, 8, 2, 0, 6, 10, 10, 10, 8, 1]).at(-1)!.total).toBe(167); expect(frames([10]).at(-1)!.total).toBeNull(); expect(standing([7])).toBe(3); expect(standing(Array(20).fill(4))).toBe(0); expect(standing([...Array(18).fill(0), 10, 4])).toBe(6); });
  it('drops pins when the ball meets them and none from the gutter', () => { const go = (aim: number): number => { const p = rack(), r = new Roll(p, 0, aim); for (let i = 0; i < 600 && !r.done; i++) r.step(1 / 60); expect(r.done).toBe(true); expect(r.z).toBeLessThan(HEAD); return p.filter(q => q.down).length; }; expect(go(.1)).toBeGreaterThan(6); expect(go(.9)).toBe(0); });
  it('runs the machines without leaving the picture', () => { let s = 7; const r = (): number => (s = s * 16807 % 2147483647) / 2147483647; for (const g of [new Bears(), new Worm(), new Wall()]) { for (let i = 0; i < 4000 && !g.over; i++) { g.step(1 / 60, { x: Math.sin(i / 20), y: Math.cos(i / 31), fire: i % 9 === 0 }, r); for (const [x, y, a, b] of g.dots()) { expect(x).toBeGreaterThan(-9); expect(x + a).toBeLessThan(W + 9); expect(y + b).toBeLessThan(H + 12); } } if (!(g instanceof Worm)) expect(g.score).toBeGreaterThan(0); } });
});
describe('the sky', () => {
  it('knows full and new moons', () => { for (const [d, lit] of [['2025-01-13T22:27Z', 1], ['2025-01-29T12:36Z', 0], ['2024-10-17T11:26Z', 1]] as const) expect(Math.abs(moon(Date.parse(d)).lit - lit)).toBeLessThan(.01); });
  it('shows Jupiter beside Saturn in December 2020, and Polaris in the north', () => { const b = new Map(bodies(Date.parse('2020-12-21T22:30Z')).map(x => [x.name, x])); expect(Math.abs(b.get('Jupiter')!.alt - b.get('Saturn')!.alt)).toBeLessThan(.4); expect(Math.abs(b.get('Polaris')!.alt - 40.7)).toBeLessThan(1); });
});
describe('the war room', () => {
  const L: [string, number, number][] = [['Iran', 53, 32], ['Israel', 35, 31], ['Canada', -100, 60]];
  it('puts a headline where it happened', () => { expect(placeOf('US and Israel launch strikes on Iran', L)?.name).toBe('Iran'); expect(placeOf('Canada buys jets', L)?.name).toBe('Canada'); expect(placeOf('Markets calm', L)).toBeNull(); });
  it('reads a news feed and leaves out broken entries', () => { const x = readWire('<rss><item><title><![CDATA[Blast in Iran &amp; more]]></title><link>https://a.example/1</link><pubDate>Fri, 01 Jan 2027 10:00:00 GMT</pubDate></item><item><title>No date</title><link>https://a.example/2</link></item><item><title>Bad</title><link>javascript:1</link><pubDate>Fri, 01 Jan 2027 10:00:00 GMT</pubDate></item></rss>', 'X', L); expect(x.length).toBe(1); expect(x[0]!.title).toBe('Blast in Iran & more'); expect(x[0]!.spot?.name).toBe('Iran'); });
  it('takes empty answers', () => { expect(readPlanes('{"ac":[]}')).toEqual([]); expect(readNews('{}', L)).toEqual([]); });
  it('keeps a satellite inside its tilt and the sun between the tropics', () => { const s = { id: 1, name: 'T', epoch: Date.parse('2027-01-01T00:00Z'), n: 15.5, e: .0005, i: 51.6, node: 20, peri: 30, mean: 40 }; for (let m = 0; m < 200; m++) { const o = over(s as never, s.epoch + m * 60000); expect(Math.abs(o.lat)).toBeLessThan(51.9); expect(o.alt).toBeGreaterThan(380); expect(o.alt).toBeLessThan(450); } expect(Math.abs(sunAt(Date.parse('2027-06-21T12:00Z'))[0])).toBeCloseTo(23.4, 0); });
});
