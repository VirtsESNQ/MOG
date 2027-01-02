/** The line drawings of the themes as numbers: one motif per theme, 212 by 212. */
const { sin, cos, PI, abs } = Math, f = (n: number): string => n.toFixed(1);
export type Motif = 'path' | 'guilloche' | 'tide' | 'orbit' | 'book' | 'bell' | 'rings' | 'grid';
const OF: Record<string, Motif> = { mog: 'path', midnight: 'orbit', forest: 'rings', plum: 'guilloche', ember: 'bell', terminal: 'grid', harbour: 'tide', brass: 'guilloche', observatory: 'orbit', verdigris: 'rings', graphite: 'path', overnight: 'tide', opening: 'bell', field: 'book', sand: 'rings', ledger: 'guilloche', drafting: 'grid', sky: 'tide', mint: 'book', rose: 'bell' };
export const motifOf = (look: string): Motif => OF[look] ?? 'path';
export const MOTIF: Record<Motif, string> = { path: 'Price path', guilloche: 'Banknote engraving', tide: 'Tide', orbit: 'Night sky', book: 'Order book', bell: 'Opening bell', rings: 'Contour lines', grid: 'Plotting paper' };
const line = (n: number, at: (k: number) => [number, number], close = false): string => { let d = ''; for (let i = 0; i <= n; i++) { const [x, y] = at(i / n); d += (i ? 'L' : 'M') + f(x) + ' ' + f(y); } return d + (close ? 'Z' : ''); };
/** A price that climbs with two setbacks. */
const price = (k: number): number => 150 - 96 * k + 26 * sin(k * 9.4) * (1 - k * .35) + 9 * sin(k * 23 + 1) + 4 * sin(k * 51);
/** Everything is drawn into 212 by 212. `a` is the strength of a line, the first lines carry the accent colour. */
export function strokes(m: Motif): { d: string; a: number; hot?: boolean }[] {
  const r: { d: string; a: number; hot?: boolean }[] = [];
  if (m === 'path') { for (let i = 9; i > 0; i--) r.push({ d: line(90, k => [k * 212, price(k) + i * 9 + i * i * .35]), a: 1 - i * .088 }); r.push({ d: line(90, k => [k * 212, price(k)]), a: 1.5, hot: true }); }
  else if (m === 'guilloche') for (let i = 0; i < 9; i++) r.push({ d: line(360, k => { const t = k * 2 * PI, q = 70 + 15 * cos(12 * t + i * PI / 4.5) + 9 * cos(5 * t - i * .35); return [112 + q * cos(t), 112 + q * sin(t)]; }, true), a: i ? .62 : 1.2, hot: !i });
  else if (m === 'tide') for (let i = 0; i < 13; i++) { const y = 44 + i * 13.5; r.push({ d: line(70, k => [k * 212, y + (3 + i * .75) * sin(k * 7.5 + i * .62) + 2 * sin(k * 17 - i)]), a: i === 4 ? 1.5 : .45 + .5 * sin(i / 12 * PI), hot: i === 4 }); }
  else if (m === 'orbit') { for (let i = 0; i < 8; i++) { const q = 34 + i * 21, a0 = 2.4 + i * .41, l = 1.5 + .7 * sin(i * 2.1); r.push({ d: line(48, k => [176 + q * cos(a0 + k * l), 176 + q * sin(a0 + k * l)]), a: i === 3 ? 1.5 : .85 - i * .05, hot: i === 3 }); const e = a0 + l; r.push({ d: line(12, k => [176 + q * cos(e) + 2.4 * cos(k * 2 * PI), 176 + q * sin(e) + 2.4 * sin(k * 2 * PI)], true), a: 1.2, hot: i === 3 }); } }
  else if (m === 'book') { const w = (i: number): number => 26 + 74 * abs(sin(i * 1.7 + .6)) * (.45 + i * .055); for (let i = 0; i < 9; i++) { const y = 100 - i * 11, z = 116 + i * 11; r.push({ d: `M212 ${y}H${f(212 - w(i))}v-6H212`, a: 1 - i * .07 }, { d: `M0 ${z}h${f(w(i + 4))}v6H0`, a: 1 - i * .07 }); } r.push({ d: 'M0 108H212', a: 1.5, hot: true }); }
  else if (m === 'bell') { const x = 150, y = 168; for (let i = 0; i < 25; i++) { const a = PI + i / 24 * PI, q = i % 2 ? 120 : 148; r.push({ d: `M${f(x + 62 * cos(a))} ${f(y + 62 * sin(a))}L${f(x + q * cos(a))} ${f(y + q * sin(a))}`, a: i % 2 ? .5 : .85 }); } for (let i = 0; i < 4; i++) r.push({ d: line(40, k => [x + (52 - i * 10) * cos(PI + k * PI), y + (52 - i * 10) * sin(PI + k * PI)]), a: i ? .8 : 1.5, hot: !i }); r.push({ d: `M${x - 66} ${y}h132M${x - 5} ${y - 52}v-7h10v7`, a: 1.1 }); }
  else if (m === 'rings') for (let i = 0; i < 11; i++) r.push({ d: line(120, k => { const t = k * 2 * PI, q = 12 + i * 12.5, w = 1 + .2 * sin(2 * t + .7) + .11 * sin(3 * t - i * .16) + .05 * sin(5 * t + 2); return [132 + q * w * cos(t) * 1.15, 118 + q * w * sin(t)]; }, true), a: i === 3 ? 1.5 : 1 - i * .06, hot: i === 3 });
  else { for (let i = 0; i <= 10; i++) { const p = 6 + i * 20; r.push({ d: `M${p} 0V212`, a: i % 5 ? .38 : .8 }, { d: `M0 ${p}H212`, a: i % 5 ? .38 : .8 }); } r.push({ d: line(10, k => [6 + k * 200, 6 + Math.round(price(k) / 20 + 1) * 20]), a: 1.5, hot: true }); }
  return r;
}
