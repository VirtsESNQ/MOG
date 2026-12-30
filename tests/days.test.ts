import { expect, it, describe } from 'vitest';
import type { Trade } from '../src/core/types.ts';
import { bars } from '../src/core/days.ts';
import { plan } from '../src/ui/solid.ts';
let n = 0; const t = (d: string, net: number): Trade => { n++; const x = Date.parse(d + 'T15:00:00Z') + n * 6e4; return { id: 't' + n, status: 'closed', trading_date: d, net_u: net * 1e6, entry_ts: x, exit_ts: x + 1000 } as Trade; };
describe('Candles on Home', () => {
  const l = [t('2026-12-21', 100), t('2026-12-21', -40), t('2026-12-22', -90), t('2026-12-23', 30)];
  it('opens every day where the last one closed', () => { const b = bars(l, 'week', '2026-12-23'); expect(b.map(x => [x.open, x.close])).toEqual([[0, 60], [60, -30], [-30, 0]]); expect([b[0]!.hi, b[0]!.lo]).toEqual([100, 0]); expect(b.every(x => x.on)).toBe(true); });
  it('marks only today and leaves nothing marked on a day without trades', () => { expect(bars(l, 'day', '2026-12-23').map(x => x.on)).toEqual([false, false, true]); expect(bars(l, 'day', '2026-12-24').some(x => x.on)).toBe(false); });
  it('never shows a day after today or an open trade', () => { expect(bars([...l, t('2026-12-28', 5), { ...t('2026-12-23', 999), status: 'open' } as Trade], 'all', '2026-12-23').at(-1)!.close).toBe(0); });
  it('turns to weeks and months when there are too many days', () => { const d = Array.from({ length: 300 }, (_, i) => t(new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), 10)); const w = bars(d.slice(0, 100), 'all', '2026-12-31'), m = bars(d, 'all', '2026-12-31'); expect(w[0]!.unit).toBe('week'); expect(m[0]!.unit).toBe('month'); expect(m.at(-1)!.close).toBe(3000); expect(m.flatMap(x => x.ids)).toHaveLength(300); });
  it('keeps every candle inside the picture', () => { for (const [w, h] of [[600, 180], [220, 110]] as const) for (const b of [bars(l, 'all', '2026-12-23'), bars(l.slice(0, 1), 'all', '2026-12-23'), bars([t('2026-12-01', 0)], 'all', '2026-12-23')]) for (const c of plan(b, w, h, w * .3, w)) { expect(c.y0).toBeGreaterThanOrEqual(0); expect(c.y1).toBeLessThanOrEqual(h); expect(c.x - c.r).toBeGreaterThanOrEqual(0); expect(c.x + c.r).toBeLessThanOrEqual(w); expect(Number.isFinite(c.top + c.bot)).toBe(true); } });
});
import { ticks } from '../src/ui/solid.ts';
describe('Axis of the solid charts', () => { it('uses round, rising steps inside the range and hits zero exactly', () => { for (const [a, b] of [[-587, 1421], [0, 10], [-1.3, 2.6], [-1500, 0], [0, .4]] as const) { const t = ticks(a, b); expect(t.length).toBeGreaterThan(1); expect(t.length).toBeLessThan(8); expect(t).toContain(0); expect(t.every((v, i) => v >= a - 1e-9 && v <= b + 1e-3 && (!i || v > t[i - 1]!))).toBe(true); } }); });
