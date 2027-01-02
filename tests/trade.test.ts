import { expect, it } from 'vitest';
import { stepsTo, tags } from '../src/film/trade.ts';
import type { Run } from '../src/film/recap.ts';
const ink = { up: '#00ff00', down: '#ff0000', accent: '#0000ff' } as unknown as Parameters<typeof tags>[2], run = (o: object): Run => ({ t: { direction: -1, exit_reason: null }, entry: 100, exit: 94, sl: 102, tp: 94, in: 0, out: 10, val: 3, knots: [], ...o }) as unknown as Run;
it('lists the prices from high to low and fills only the one that ended the trade', () => { expect(tags(run({}), false, ink, '#fff').map(l => [l.p, l.on])).toEqual([[102, false], [100, false], [94, false]]); const done = tags(run({ exit: 97, val: 1.5 }), true, ink, '#fff'); expect(done.filter(l => l.on).map(l => l.p)).toEqual([97]); expect(done.map(l => l.p)).toEqual([102, 100, 97, 94]); });
it('makes a step for every whole R on the way to the target', () => { expect(stepsTo(run({}), 0)).toBe(3); expect(stepsTo(run({ tp: null }), 1.4)).toBe(1); expect(stepsTo(run({ sl: null }), 0)).toBe(0); });
