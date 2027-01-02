import { describe, expect, it } from 'vitest';
import { factsOf, headline, type Half } from '../src/film/news.ts';
import { beatsFor } from '../src/film/light.ts';
const line = (s: string): string => `*${s} [https://example.com (Example)]`, H = 1800e3, open = Date.parse('2026-12-14T14:30:00Z');
const halves = (wide: number): Half[] => Array.from({ length: 15 }, (_, d) => d).filter(d => d % 7 < 5).flatMap(d => Array.from({ length: 13 }, (_, i) => ({ t: open - d * 864e5 + i * H, o: 100, c: 101, h: 101 + (d ? 10 : wide), l: 100 })));
const base = { day: '2026-12-14', name: 'MNQ', events: [], gamma: [], halves: [], days: [], news: null };
describe('what else happened in the film', () => {
  it('takes a money headline in plain words and leaves out links', () => {
    expect(headline(["'''Politics and elections'''", line('[[Testland]] holds its first vote on the new parliament.'), "'''Business and economy'''", line("The [[Federal Reserve|Fed]] holds its ''interest rate'' where it was{{note}}.")].join('\n'))).toBe('The Fed holds its interest rate where it was.');
  });
  it('shows nothing rather than deaths, unsourced or overlong lines', () => {
    expect(headline(["'''Business and economy'''", line('A fire at a chip plant kills three workers in the north.'), '*A bank without any source opens its doors today.', line('A bank ' + 'very '.repeat(50) + 'big opens.')].join('\n'))).toBeNull(); expect(headline('')).toBeNull();
  });
  it('calls a day the wildest only when it was', () => {
    expect(factsOf({ ...base, halves: halves(50) }).map(f => f.head)).toContain('Wildest day in weeks'); expect(factsOf({ ...base, halves: halves(10) }).map(f => f.head)).not.toContain('Wildest day in weeks');
  });
  it('counts the streak and the record from the days before', () => {
    const d = (rs: number[]): { day: string; r: number }[] => rs.map((r, i) => ({ day: `2026-12-${String(15 - rs.length + i).padStart(2, '0')}`, r }));
    expect(factsOf({ ...base, days: d([-1, 3, 1, 1]) })[0]?.text).toBe('Green day number 3 in a row.'); expect(factsOf({ ...base, days: d([-1, 1, 1, 2]) })[0]?.text).toBe('Your best day so far, out of 4.'); expect(factsOf({ ...base, days: d([1, 1, 1, -2]) })[0]?.head).toBe('A hard one'); expect(factsOf(base)).toEqual([]);
  });
  it('fills its beats exactly', () => { const f = factsOf({ ...base, halves: halves(50), news: 'A long headline about the bank.' }); expect(beatsFor(f, 9).reduce((a, b) => a + b, 0)).toBe(9); });
});
