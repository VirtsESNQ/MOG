import type { Bar } from '../core/days.ts';
/** Draws the days on Home as solid candles, cell by cell, in the manner of the candle characters: a brightness for every cell, three tones of one colour through a fixed dot pattern, and a glow of its own. */
const { abs, ceil, floor, max, min, round, sqrt, sign } = Math, sat = (x: number): number => x < 0 ? 0 : x > 1 ? 1 : x, ss = (a: number, b: number, x: number): number => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const B8 = Array.from({ length: 64 }, (_, i) => { let v = 0; const x = i & 7, y = i >> 3; for (let b = 0; b < 3; b++) v |= ((x >> b ^ y >> b) & 1) << (5 - 2 * b) | (y >> b & 1) << (4 - 2 * b); return (v + .5) / 64; });
/** x: middle, r: half the width, top and bot: the body, y0 and y1: the ends of the wick. All in cells. */
export type Spot = { x: number; r: number; top: number; bot: number; y0: number; y1: number; up: boolean; on: boolean };
/** Where every candle stands. They keep to the right, so the latest one is always next to the figure. */
export function plan(b: Bar[], w: number, h: number, x0: number, x1: number): Spot[] {
  if (!b.length) return []; const step = min((x1 - x0) / b.length, h * .24), r = max(2, min(step * .41, h * .085)), pad = r + 5, hi = max(...b.map(k => k.hi)), lo = min(...b.map(k => k.lo)), d = hi - lo || 1, Y = (v: number): number => pad + (hi - v) / d * (h - 2 * pad);
  return b.map((k, i) => { const m = (Y(k.open) + Y(k.close)) / 2, half = max(1.5, abs(Y(k.open) - Y(k.close)) / 2), top = m - half, bot = m + half; return { x: x1 - step * (b.length - i - .5), r, top, bot, y0: max(1, min(top - r * .5, Y(k.hi))), y1: min(h - 1, max(bot + r * .5, Y(k.lo))), up: k.close >= k.open, on: k.on }; });
}
/** The same places on a larger canvas, so the glow has room to run out. */
export const shift = (s: Spot[], d: number): Spot[] => s.map(c => ({ ...c, x: c.x + d, top: c.top + d, bot: c.bot + d, y0: c.y0 + d, y1: c.y1 + d }));
/** The height of the level the first candle starts from, for the dashed line. */
export const level = (b: Bar[], s: Spot[]): number => !s.length ? 0 : s[0]!.up ? s[0]!.bot : s[0]!.top;
const rgb = (c: string): number[] => { const h = c.trim().replace('#', ''), f = h.length === 3 ? [...h].map(x => x + x).join('') : h; return [0, 2, 4].map(i => parseInt(f.slice(i, i + 2), 16)); };
/** Dark, middle and light tone of a result colour. */
const three = (c: string, day: boolean): number[][] => { const m = rgb(c); return [m.map(v => day ? v * .62 : v * .17 + 3), m, m.map(v => 255 - (255 - v) * .14)]; };
type Look = { up: string; down: string; day: boolean; hot: number; grow: (i: number) => number };
export function draw(cv: HTMLCanvasElement, s: Spot[], o: Look): void {
  const w = cv.width, h = cv.height, any = s.some(c => c.on), g = cv.getContext('2d')!, n = w * h, L = new Float32Array(n).fill(-1), M = new Uint8Array(n), D = new Float32Array(n);
  s.forEach((c, i) => {
    const k = o.grow(i); if (k <= 0) return; const from = c.up ? c.bot : c.top, G = (y: number): number => from + (y - from) * k, top = G(c.top), bot = G(c.bot), e = c.r * .34, dim = c.on ? 1 : !any ? .78 : o.day ? .5 : .42, lift = i === o.hot ? .16 : 0;
    const put = (x: number, y: number, l: number): void => { if (x < 0 || y < 0 || x >= w || y >= h) return; const j = y * w + x; L[j] = sat(l + lift); M[j] = c.up ? 0 : 1; D[j] = i === o.hot ? max(dim, .8) : dim; };
    const thin = max(1, c.r * .15); for (let y = round(G(c.y0)); y < G(c.y1); y++) for (let x = round(c.x - thin); x < c.x + thin; x++) put(x, y, .62 - .3 * (x - c.x) / thin);
    for (let y = floor(top - e); y <= ceil(bot + e); y++) for (let x = floor(c.x - c.r); x <= ceil(c.x + c.r); x++) {
      const u = (x + .5 - c.x) / c.r; if (abs(u) > 1) continue; const cap = sqrt(1 - abs(u) ** 2.6) * e, a = y + .5 - top, t = sat((y + .5 - top) / max(6, bot - top)); if (a < -cap || y + .5 > bot + cap) continue;
      if (a < cap) { put(x, y, .74 - .2 * u + .2 * ss(.3, -.9, a / e)); continue; }
      // A round, slightly flattened front: light from the upper left, a bright streak and a thin lit edge on the right.
      const nx = sign(u) * abs(u) ** 1.7, nz = sqrt(1 - nx * nx); put(x, y, .1 + .56 * max(0, nz * .74 - nx * .6) + .5 * ss(.2, .02, abs(u + .5)) * ss(1.05, .25, t) + .22 * ss(.72, .98, u) - .16 * t + (a < cap + 1.2 ? .12 : 0));
    }
  });
  ink(cv, L, M, D, [three(o.up, o.day), three(o.down, o.day)], o.day ? [] : [[8, .34], [24, .3]]);
}
/** Turns brightness into tones through the dot pattern and lays the glow under it. */
function ink(cv: HTMLCanvasElement, L: Float32Array, M: Uint8Array, D: Float32Array, P: number[][][], glow: [number, number][]): void {
  const w = cv.width, h = cv.height, g = cv.getContext('2d')!, n = w * h, im = new ImageData(w, h), q = im.data;
  for (let i = 0; i < n; i++) { const l = L[i]!; if (l < 0) continue; const b = B8[(floor(i / w) & 7) * 8 + (i % w & 7)]!, p = P[M[i]!]!, c = l < .5 ? p[l * 2 > b ? 1 : 0]! : p[(l - .5) * 1.7 > b ? 2 : 1]!; q[i * 4] = c[0]!; q[i * 4 + 1] = c[1]!; q[i * 4 + 2] = c[2]!; q[i * 4 + 3] = 255 * D[i]!; }
  const a = document.createElement('canvas'); a.width = w; a.height = h; a.getContext('2d')!.putImageData(im, 0, 0); g.clearRect(0, 0, w, h);
  for (const [k, al] of glow) { const b = document.createElement('canvas'); b.width = ceil(w / k); b.height = ceil(h / k); const gb = b.getContext('2d')!; gb.imageSmoothingQuality = 'high'; gb.drawImage(a, 0, 0, b.width, b.height); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.globalAlpha = al; g.drawImage(b, 0, 0, w, h); }
  g.globalAlpha = 1; g.drawImage(a, 0, 0);
}
/** 0 won, 1 lost, 2 accent, 3 quiet, from 4 on the colours in `more`. */
export type Mat = number;
export type Tones = { up: string; down: string; accent: string; quiet: string; day: boolean; more?: string[] };
/** A drawing area of whole cells for the charts on Home. Every shape is lit from the upper left like the candles. */
export class Board {
  readonly w: number; readonly h: number; private L: Float32Array; private M: Uint8Array; private D: Float32Array; private cv: HTMLCanvasElement; private t: Tones;
  constructor(cv: HTMLCanvasElement, w: number, h: number, t: Tones) { this.w = cv.width = max(1, round(w)); this.h = cv.height = max(1, round(h)); this.cv = cv; this.t = t; const n = this.w * this.h; this.L = new Float32Array(n).fill(-1); this.M = new Uint8Array(n); this.D = new Float32Array(n); }
  private put(x: number, y: number, l: number, m: Mat, d: number): void { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return; const j = y * this.w + x; this.L[j] = sat(l); this.M[j] = m; this.D[j] = d; }
  /** A standing round column from the base to a value. The far end has the visible cap when it rises, the near one when it hangs. */
  column(x: number, r: number, base: number, to: number, m: Mat, hot = false, d = 1): void {
    const top = min(base, to), bot = max(top + 1.5, max(base, to)), e = min(r * .34, 5), lift = hot ? .18 : 0;
    for (let y = floor(top - e); y <= ceil(bot + e); y++) for (let i = floor(x - r); i <= ceil(x + r); i++) { const u = (i + .5 - x) / r; if (abs(u) > 1) continue; const cap = sqrt(1 - abs(u) ** 2.6) * e, a = y + .5 - top, t = sat(a / max(6, bot - top)); if (a < -cap || y + .5 > bot + cap) continue; if (a < cap) { this.put(i, y, .74 - .2 * u + .2 * ss(.3, -.9, a / max(e, .5)) + lift, m, d); continue; } this.put(i, y, round_(u) - .16 * t + .12 * ss(1.05, .25, t) + (a < cap + 1.2 ? .12 : 0) + lift, m, d); }
  }
  /** A lying round bar. */
  rod(x0: number, x1: number, y: number, r: number, m: Mat, hot = false, d = 1): void {
    const a = min(x0, x1), b = max(a + 1, max(x0, x1)), e = min(r * .5, 4); for (let j = floor(y - r); j <= ceil(y + r); j++) { const v = (j + .5 - y) / r; if (abs(v) > 1) continue; const cap = sqrt(1 - v * v) * e; for (let i = floor(a - e); i <= ceil(b + e); i++) { const p = i + .5; if (p < a + e - cap || p > b - e + cap) continue; const end = p > b - e - cap && b - a > e * 3; this.put(i, j, (end ? .8 - .25 * v : round_(v) + .1 * ss(b, a, p)) + (hot ? .18 : 0), m, d); } }
  }
  ball(x: number, y: number, r: number, m: Mat, hot = false, d = 1): void { for (let j = floor(y - r); j <= ceil(y + r); j++) for (let i = floor(x - r); i <= ceil(x + r); i++) { const u = (i + .5 - x) / r, v = (j + .5 - y) / r, k = u * u + v * v; if (k > 1) continue; const z = sqrt(1 - k), l = max(0, z * .66 - u * .5 - v * .56), g = max(0, 1 - ((u + .36) ** 2 + (v + .4) ** 2) * 9); this.put(i, j, .06 + .66 * l + .6 * g + .3 * ss(.72, 1, k) * sat(u + v) + (hot ? .18 : 0), m, d); } }
  /** A cliff under a line: a bright solid edge on top, a front that dissolves toward the base. With `gaps` nothing is drawn where the line lies on the base. `y` holds one height per cell. */
  ridge(y: ArrayLike<number>, base: number, x0: number, mat: (above: boolean) => Mat, gaps = false): void {
    const n = y.length, T = 3.2; for (let i = 0; i < n; i++) {
      const v = y[i]!; if (gaps && abs(v - base) < .6) continue; const up = v <= base, m = mat(up), s = (y[min(n - 1, i + 2)]! - y[max(0, i - 2)]!) / 4, x = x0 + i, B = B8, deep = max(26, abs(base - v)), from = min(v, base), to = max(v, base);
      const reach = min(9, max(0, abs((y[min(n - 1, i + 1)]! - v)))) ; // steep parts keep a closed edge
      for (let j = floor(from); j <= ceil(to); j++) { const u = abs(j + .5 - v); if (j + .5 < from || j + .5 > to) continue; const b = B[(j & 7) * 8 + (x & 7)]!, cover = 1.02 * (1 - u / deep) ** 1.5; if (cover < b) continue; this.put(x, j, .3 + .3 * sat(.5 - s * .5) * (1 - u / deep) + .24 * ss(12, 0, u), m, 1); }
      for (let j = floor(v - T); j <= ceil(v + reach); j++) { const k = (j + .5 - (v - T)) / T; if (k < 0) continue; this.put(x, j, k < .45 ? .98 : .74 + .16 * sat(-s), m, 1); }
    }
  }
  /** A round tube along a line. `y` holds one height per cell, NaN leaves a gap. */
  wire(y: ArrayLike<number>, x0: number, m: Mat, r = 1.6, d = 1): void {
    const n = y.length; for (let i = 0; i < n; i++) { const v = y[i]!; if (!(v === v)) continue; const a = y[max(0, i - 1)]!, z = y[min(n - 1, i + 1)]!, lo = min(v, a === a ? (a + v) / 2 : v, z === z ? (z + v) / 2 : v) - r, hi = max(v, a === a ? (a + v) / 2 : v, z === z ? (z + v) / 2 : v) + r; for (let j = round(lo); j < round(hi); j++) this.put(x0 + i, j, .92 - .62 * sat((j + .5 - lo) / (hi - lo)), m, d); }
  }
  /** The room between two lines, filled with dots. `cover` from 0 to 1. */
  band(y0: ArrayLike<number>, y1: ArrayLike<number>, x0: number, m: Mat, cover: number): void { for (let i = 0; i < y0.length; i++) { const a = min(y0[i]!, y1[i]!), z = max(y0[i]!, y1[i]!); for (let j = round(a); j < round(z); j++) if (B8[(j & 7) * 8 + (x0 + i & 7)]! < cover) this.put(x0 + i, j, .5, m, 1); } }
  /** A block seen from the front with a lit upper and left edge. `k` from 0 to 1 is how brightly its face stands out. */
  tile(x: number, y: number, w: number, h: number, m: Mat, k = .5, hot = false, d = 1): void { const e = max(1, round(min(w, h) * .13)); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { if ((i === 0 || i === w - 1) && (j === 0 || j === h - 1)) continue; const l = i < e || j < e, s = i >= w - e || j >= h - e; this.put(round(x) + i, round(y) + j, (l && !s ? .62 + .36 * k : s ? .04 + .16 * k : .1 + .48 * k + .16 * (1 - (i + j) / (w + h))) + (hot ? .2 : 0), m, d); } }
  done(glow = true): void { const t = this.t; ink(this.cv, this.L, this.M, this.D, [t.up, t.down, t.accent, t.quiet, ...(t.more ?? [])].map(c => three(c, t.day)), t.day || !glow ? [] : [[8, .3], [18, .22]]); }
}
/** Light across a round front, from the left edge (-1) to the right one (1). */
const round_ = (u: number): number => { const nx = sign(u) * abs(u) ** 1.7, nz = sqrt(max(0, 1 - nx * nx)); return .1 + .56 * max(0, nz * .74 - nx * .6) + .46 * ss(.2, .02, abs(u + .5)) + .2 * ss(.72, .98, u); };
/** Even steps for an axis that holds both ends. */
export function ticks(lo: number, hi: number, n = 4): number[] { const d = hi - lo || 1, raw = d / n, p = 10 ** floor(Math.log10(raw)), s = [1, 2, 2.5, 5, 10].map(k => k * p).find(k => k >= raw) ?? raw, o: number[] = []; for (let v = ceil(lo / s - 1e-9) * s; v <= hi + s * 1e-6; v += s) o.push(abs(v) < s * 1e-6 ? 0 : +v.toPrecision(12)); return o; }
