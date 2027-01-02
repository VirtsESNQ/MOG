import { type C3, fine, hex, ss } from './colour.ts';
/** Large solid forms from the world of trading, lit from one side and drawn in a few flat tones that meet in a dot pattern, like the candle characters. Each one is worked out ray by ray at a third of the size of the window. The upper left stays quiet, the menu and the titles are there. */
const { abs, cos, exp, floor, hypot, max, min, sin, sqrt } = Math, sat = (x: number): number => x < 0 ? 0 : x > 1 ? 1 : x, hash = (x: number, y = 0): number => { const s = sin(x * 127.1 + y * 311.7) * 43758.5453; return s - floor(s); };
/** l: light from the front, r: the coloured light from behind. */
type Lit = { l: number; r: number }; type Scene = (x: number, y: number) => Lit;
type V = [number, number, number];
const norm = (a: V): V => { const n = hypot(...a); return [a[0] / n, a[1] / n, a[2] / n]; }, dot = (a: V, b: V): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** Walks along a ray to a form given by its distance, then lights the point it meets with a lamp near by, so flat sides get a gradient too. */
function solid(o: V, d: V, f: (x: number, y: number, z: number) => number, far: number, low = .1): Lit | null {
  let t = 0, i = 0; for (; i < 80 && t < far; i++) { const s = f(o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t); if (s < .003) break; t += s; } if (t >= far || i === 80) return null;
  const x = o[0] + d[0] * t, y = o[1] + d[1] * t, z = o[2] + d[2] * t, e = .004, n = norm([f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)]), to: V = [LAMP[0] - x, LAMP[1] - y, LAMP[2] - z], far2 = dot(to, to), sun = norm(to), k = max(0, dot(n, sun)) * min(1.25, 3.1 / far2), h = norm([sun[0] - d[0], sun[1] - d[1], sun[2] - d[2]]), edge = (1 - sat(-dot(n, d))) ** 2;
  return { l: low + .8 * k + .55 * max(0, dot(n, h)) ** 34, r: sat(1.5 * max(0, dot(n, BACK) - .1) * (.35 + edge)) };
}
const rbox = (x: number, y: number, z: number, a: number, b: number, c: number, r: number): number => { const p = abs(x) - a + r, q = abs(y) - b + r, s = abs(z) - c + r; return hypot(max(p, 0), max(q, 0), max(s, 0)) + min(max(p, q, s), 0) - r; };
const turn = (x: number, y: number, a: number): [number, number] => [x * cos(a) - y * sin(a), x * sin(a) + y * cos(a)];
const LAMP: V = [-.35, 1.35, -1.75], BACK = norm([.86, -.3, .3]);
/** One day as a price path: a drift, two swings and a few hard steps. */
const path = (i: number, x: number): number => { const q = floor(x * 9 + hash(i) * 5) / 9; return .55 * fine(x * 1.15 + i * 3.7, i * 1.9) + .26 * fine(x * 3.1 + i * 7.3, i + .5) + .13 * hash(q * 31, i) - .4; };
const BELL = [.88, .72, .61, .55, .515, .49, .465, .42, .3];
/** Bodies of the valley: how tall the candle on a field of the ground is. */
const tall = (i: number, j: number): number => { const v = abs(i + .5 - 2.2 - 1.6 * sin(j * .28)); return .3 + min(5.4, .085 * v ** 1.8) * (.55 + .75 * hash(i, j)) + .5 * hash(j, i + 7); };
export const RELIEFS: Record<string, Scene> = {
  valley: (x, y) => {
    const o: V = [2.1, 3.1, -2], [dy, dz] = turn(-y * .62 + .02, 1, .1), d = norm([x * .62, dy, dz]); let i = floor(o[0]), j = floor(o[2]); const si = d[0] < 0 ? -1 : 1, di = abs(1 / d[0]), dj = 1 / d[2]; let ti = (d[0] < 0 ? o[0] - i : i + 1 - o[0]) * di, tj = (j + 1 - o[2]) * dj;
    const glow = exp(-(((x - .42) / 1.05) ** 2) - (((y + .1) / .5) ** 2)), sky: Lit = { l: .3 * glow, r: .85 * ss(.62, .1, hypot(x - .42, (y + .1) * 1.15)) };
    for (let n = 0; n < 70; n++) {
      const h = tall(i, j), up = hash(i + 3, j) > .42, cx = i + .5, cz = j + .5, hit = (a: number, lo: number, hi: number): [number, number] | null => { const p = (cx - a * Math.sign(d[0]) - o[0]) / d[0], q = (cz - a - o[2]) / d[2], ys = d[1] < 0 ? (hi - o[1]) / d[1] : (lo - o[1]) / d[1], m = max(p, q, ys), e = min((cx + a * Math.sign(d[0]) - o[0]) / d[0], (cz + a - o[2]) / d[2], d[1] < 0 ? (lo - o[1]) / d[1] : (hi - o[1]) / d[1]); return m > 0 && m < e ? [m, m === ys ? 0 : m === p ? 1 : 2] : null; };
      const b = hit(.29, .22 * hash(i, j + 5), h) ?? hit(.05, 0, h + .35 + 1.1 * hash(i, j + 2));
      if (b) { const [t, face] = b, py = o[1] + d[1] * t, fog = exp(-t * .062), top = sat(1 - (h - py) * .8), l = face === 0 ? .92 : face === 1 ? (si < 0 ? .5 : .17) : .27; return { l: (l * (up ? 1 : .62) + .25 * top * (face ? 1 : 0)) * fog * sat(.25 + py * .55) + (1 - fog) * sky.l, r: (face === 1 && si > 0 ? .75 * top : 0) * fog + (1 - fog) * sky.r * .6 }; }
      if (ti < tj) { ti += di; i += si; } else { tj += dj; j++; }
    } return sky;
  },
  monolith: (x, y) => {
    const f = (a: number, b: number, c: number): number => { const [p, q] = turn(a - .95, b + .02, .26), [u, w] = turn(p, c, .72); return min(rbox(u, q, w, .5, .98, .5, .16), max(hypot(u, w) - .1, abs(q) - 1.5)); };
    const s = solid([0, 0, -4], norm([x * .3, -y * .3, 1]), f, 7), g = exp(-(hypot((x - 1.02) * .8, y + .05) ** 2) * 1.3); return s ? { l: s.l * 1.25, r: s.r } : { l: .3 * g, r: 0 };
  },
  terraces: (x, y) => {
    // The order book as a hall: every step is a price, its width the orders that wait there.
    const o: V = [0, 3.2, -3.1], [dy, dz] = turn(-y * .52, 1, .8), d = norm([x * .52, dy, dz]); const hgt = (a: number, c: number): number => { const r = hypot(a - 1.15, (c - .3) * 1.1), w = r * 3.1 + .5 * fine(a * .8 + 4, c * .8); return w; };
    let t = 1.6, n = 0; for (; n < 200 && t < 9; n++) { const a = o[0] + d[0] * t, b = o[1] + d[1] * t, c = o[2] + d[2] * t, h = floor(min(hgt(a, c), 11)) * .17 - .6; if (b < h) break; t += max(.01, (b - h) * .32); } if (t >= 9) return { l: 0, r: 0 };
    const a = o[0] + d[0] * t, c = o[2] + d[2] * t, w = min(hgt(a, c), 11), k = floor(w), fr = w - k, b = o[1] + d[1] * t, riser = (k * .17 - .6) - b > .02, away = exp(-((hypot(a - 1.15, (c - .3) * 1.1)) ** 2) * .32), side = .5 + .5 * (a - 1.15 + (c - .3) * .4) / (hypot(a - 1.15, c - .3) + .01);
    return { l: riser ? (.2 + .95 * side) * (.16 + away) : (.16 + .4 * (1 - fr)) * (.12 + away) + (fr < .07 ? .6 * away : 0), r: riser ? .6 * (1 - side) * away : 0 };
  },
  sessions: (x, y) => {
    // Fourteen days behind each other, the newest in front.
    for (let i = 0; i < 14; i++) { const z = 1 + i * .23, X = x * z * .8 + i * .16, base = .98 - i * .125, amp = .62 / z ** .35 * (.35 + .65 * ss(-1.5, .9, x)), top = base - amp * (path(i, X) + .42) - .1 * ss(-.6, 1.6, x), u = y - top; if (u < 0) continue; const s = path(i, X + .012) - path(i, X - .012), lit = exp(-u * (4.6 + i * .2)), fade = (1 - i / 17) * (.3 + .7 * ss(-1.7, .7, x)); return { l: ((u < .012 ? .95 : 0) + (.6 + .9 * sat(s * 9)) * lit * .8) * fade + .02, r: .55 * sat(-s * 12) * lit * fade }; }
    const g = exp(-(((x - .9) / .9) ** 2) - (((y + .75) / .5) ** 2)); return { l: .12 * g, r: .3 * g };
  },
  bell: (x, y) => {
    // The bell that opens the market.
    const f = (a: number, b: number, c: number): number => { const [p, q] = turn(a - 1, b - .02, -.22), r = hypot(p, c), v = sat((q + .8) / 1.36) * 8, n = min(7, floor(v)), w = v - n, P0 = BELL[max(0, n - 1)]!, P1 = BELL[n]!, P2 = BELL[n + 1]!, P3 = BELL[min(8, n + 2)]!, R = P1 + .5 * w * (P2 - P0 + w * (2 * P0 - 5 * P1 + 4 * P2 - P3 + w * (3 * (P1 - P2) + P3 - P0))), body = max(abs(r - R + .04) - .05, q - .62, -.8 - q), cap = max(hypot(r, (q - .5) * 1.5) - .27, .5 - q), lip = hypot(r - .86, q + .79) - .055, one = hypot(r - .545, q + .3) - .026, two = hypot(r - .475, q - .22) - .022, clap = hypot(p, q + .84, c) - .16, ear = hypot(hypot(p, q - .84) - .17, c) - .055; return min(body * .6, cap * .7, lip, one, two, clap, ear); };
    const s = solid([0, -.75, -4], norm([x * .3, -y * .3 + .16, 1]), f, 7), g = exp(-(hypot((x - 1.05) * .8, y + .02) ** 2) * 1.2); return s ?? { l: .3 * g, r: 0 };
  },
};
export const RELIEF_NAMES: [string, string][] = [['valley', 'Candle valley'], ['monolith', 'One candle'], ['terraces', 'Order book'], ['sessions', 'Fourteen days'], ['bell', 'Opening bell']];
/** Ground, deep, main, light, and the colour of the light from behind. */
export const INKS: Record<string, string> = {
  mog: '080B16 15276E 4F7BFF F1F0EA E8895A', midnight: '060916 1B2A55 6F8FE0 F0F4FF 7C6BD6', forest: '07110C 14462D 5FA04A F6EDC0 E0A23E', plum: '110916 4C1B55 E0688E FFE6DC 8A62E0', ember: '110906 5E1A10 F0702E FFEBCB D43F68', terminal: '010302 07402A 3CC67C E9FFDC 2A9FB0', harbour: '061118 0E4354 2F9FB0 FFEFD0 F0A04A', brass: '0D0C08 4A3A12 C49A3C FFF3D2 A5552A', observatory: '0A0818 34237A 9A7BF0 FFEAE0 F0925A', verdigris: '0A1010 14443F 4FB5A2 F6F0E2 D68450',
  graphite: '0B0C0E 2B2F36 8D96A3 FAFBFC E0A46A', overnight: '040C14 0C3350 38A3D6 EAFBFF E0607E', opening: '0B0A1A 2E2560 F0875A FFF0D8 6F6BE8', field: '0B0D07 2F3A16 98A845 FBF7DC D9793A', sand: 'F1EBE0 E2CDB0 C98F5C FFFDF8 3E5FC0',
  ledger: 'F1EEE4 E6C9B4 BE5C5E FFFCF4 7A3350', drafting: 'EEF0F8 BFC8F4 6C7CE2 FFFFFF F0936C', sky: 'EDF4FB B4D8F6 4F9AE6 FFFFFF F6B25E', mint: 'EAF5F1 AEE0CE 35AC8E FFFFFA E3B64E', rose: 'FAEFF1 F4BCC8 DE6288 FFFCFA F2A15A', light: 'EDF0F8 BCCBF8 5C7CE8 FFFFFF EE9468',
};
const B8 = Array.from({ length: 64 }, (_, i) => { let v = 0, x = i & 7, y = i >> 3; for (let b = 0; b < 3; b++) v |= ((x >> b ^ y >> b) & 1) << (5 - 2 * b) | (y >> b & 1) << (4 - 2 * b); return (v + .5) / 64; });
export type Relief = { cw: number; ch: number; c: number; L: Float32Array; R: Float32Array };
export const reliefOf = (w: number, h: number): Relief => { const c = h < 200 ? 1 : max(2, Math.round(h / 300)), cw = Math.ceil(w / c), ch = Math.ceil(h / c); return { cw, ch, c, L: new Float32Array(cw * ch), R: new Float32Array(cw * ch) }; };
/** Left, right, top and bottom of the forms that stand alone. */
const BOX: Record<string, [number, number, number, number]> = { bell: [.23, 1.83, -.98, .74], monolith: [.1, 1.49, -1.23, 1.26] };
/** Where a point of the window, -1 to 1 both ways, lies in the scene. A form that stands alone is always whole: on the right of a wide window, in the middle of a tall one. */
export function placeIn(k: string, a: number): (u: number, v: number) => [number, number] {
  const b = BOX[k]; if (!b) return (u, v) => [a < 1 ? u * .85 + .55 : u * a, v]; const w = b[1] - b[0], h = b[3] - b[2], s = max(h / 1.76, w / (a < 1 ? 1.76 * a : 1.1 * a)), cx = a < 1 ? 0 : a - .16 - w / s / 2; return (u, v) => [(u * a - cx) * s + (b[0] + b[1]) / 2, v * s + (b[2] + b[3]) / 2];
}
/** Lights the rows y0 to y1 of the small picture. */
export function light(o: Relief, k: string, w: number, h: number, y0: number, y1: number): void { const f = RELIEFS[k] ?? RELIEFS['valley']!, at = placeIn(k, w / h); for (let y = y0; y < y1; y++) for (let x = 0; x < o.cw; x++) { const s = f(...at((x + .5) * o.c / w * 2 - 1, (y + .5) * o.c / h * 2 - 1)), i = y * o.cw + x; o.L[i] = s.l; o.R[i] = s.r; } }
const soft = (s: Float32Array, w: number, h: number, r: number): Float32Array => { let a = s; for (let p = 0; p < 2; p++) for (const across of [true, false]) { const o = new Float32Array(w * h), n = across ? w : h, m = across ? h : w, st = across ? 1 : w, ln = across ? w : 1; for (let j = 0; j < m; j++) { let q = 0; const at = (i: number): number => a[j * ln + max(0, min(n - 1, i)) * st]!; for (let i = -r; i <= r; i++) q += at(i); for (let i = 0; i < n; i++) { o[j * ln + i * st] = q / (2 * r + 1); q += at(i + r + 1) - at(i - r); } } a = o; } return a; };
/** Turns light into four inks and a glow. */
export function ink(o: Uint8ClampedArray, z: Relief, w: number, h: number, id: string, twist: (c: C3) => C3, day: boolean): void {
  const P = (INKS[id] ?? INKS['mog']!).split(' ').map(x => twist(hex(x))), { cw, ch, c, L, R } = z, H = new Float32Array(cw * ch); for (let i = 0; i < H.length; i++) H[i] = max(0, L[i]! - .35) + .6 * R[i]!; const G = soft(H, cw, ch, max(2, Math.round(ch / 26)));
  const pick = (v: number, b: number): C3 => { const t = v < .34 ? v / .34 : v < .62 ? 1 + (v - .34) / .28 : 2 + sat((v - .62) / .3), i = min(2, floor(t)); return P[t - i > b ? i + 1 : i]!; };
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) { const i = y * cw + x, b = B8[(y & 7) * 8 + (x & 7)]!, side = R[i]! - .12 > b * .75, p = side ? P[4]! : pick(sat(L[i]! * 1.12 - .12), b), g = day ? 0 : min(.5, G[i]! * .75), m = P[2]!; for (let yy = y * c; yy < min(h, y * c + c); yy++) for (let xx = x * c; xx < min(w, x * c + c); xx++) { const q = (yy * w + xx) * 4; for (let k = 0; k < 3; k++) o[q + k] = 255 - (255 - p[k]!) * (1 - m[k]! / 255 * g); o[q + 3] = 255; } }
}
