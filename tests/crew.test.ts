import { expect, test } from 'vitest';
import { crew, quip } from '../src/floor/crew.ts';
const t = (id: string, net: number, b: string[], a: string[] = [], status = 'closed'): any => ({ id, net_u: net * 1e6, emo_before: b, emo_during: [], emo_after: a, status });
test('one trader per feeling with its own trades, a trade counts once per feeling, open trades do not count', () => {
  const l = crew([t('1', 100, ['c'], ['c']), t('2', -40, ['c', 'x']), t('3', 5, ['a'], [], 'open')], id => ({ c: 'Calm', a: 'Angry' })[id], 4);
  expect(l[0]).toMatchObject({ name: 'Calm', net: 60, won: 1 }); expect(l[0]!.ts.map(x => x.id)).toEqual(['1', '2']); expect(l).toHaveLength(4); expect(new Set(l.map(x => x.name)).size).toBe(4); expect(l.find(x => x.name === 'Angry')?.ts ?? []).toEqual([]); expect(quip('Calm', 1)).not.toBe(quip('Calm', 0)); expect(quip('My own label', 7)).toBeTruthy();
});
