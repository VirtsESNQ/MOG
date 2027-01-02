/** Colour compositions for the background: large fields of colour, no picture of anything. Every theme has five hand-picked colours.
 *  A composition says for every point which tone of the ramp it has (0 to 1). The theme brings the ramp. */
export type C3 = [number, number, number];
type Field = (x: number, y: number) => number;
const { floor, sin, cos, hypot, abs, min, max, atan2, PI, sqrt } = Math, sat = (x: number): number => x < 0 ? 0 : x > 1 ? 1 : x, fr = (x: number): number => x - floor(x), mix = (a: number, b: number, t: number): number => a + (b - a) * t, ss = (a: number, b: number, x: number): number => { const t = sat((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export { ss, noise as fine };
const hash = (x: number, y = 0): number => fr(sin(x * 127.1 + y * 311.7) * 43758.5453), noise = (x: number, y: number): number => { const i = floor(x), j = floor(y), u = ss(0, 1, x - i), v = ss(0, 1, y - j); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v); };
/** x runs over the width of the window, y from -1 at the top to 1. The upper left stays quiet, titles and the menu are there. */
export const FIELDS: Record<string, Field> = {
  folds: (x, y) => { const w = noise(x * .7 + 3, y * .6 + 1) + .5 * noise(x * 1.3 + 9, y * 1.1), p = x * .62 + y * .5 + w * .95 + .35, i = floor(p), f = p - i; return sat(.04 + .2 * hash(i + 4) + (.42 + .4 * hash(i + 11)) * f ** 2.2 * ss(-1.9, .9, x + y * .4)); },
  slant: (x, y) => { const q = x + y * .2126, e = [-1.18, -.62, -.22, .3, .52, 1.12], n = e.findIndex(k => q < k), i = n < 0 ? 6 : n, a = i ? e[i - 1]! : -1.8, b = e[i] ?? 1.9, u = (q - a) / (b - a), v = (y + 1) / 2, T: [number, number][] = [[.05, .2], [.3, .06], [.12, .46], [.62, .16], [.34, .96], [.22, .5], [.5, .1]], [c, d] = T[i]!; return sat(mix(c, d, ss(0, 1, v)) + .07 * (u - .5)); },
  arcs: (x, y) => { const r1 = hypot(x + .5, y - 1.25), r2 = hypot(x - 1.75, y + 1.15), two = r2 < 1.72, r = two ? r2 : r1, w = two ? .43 : .4, i = floor(r / w), f = r / w - i, a = two ? atan2(y + 1.15, 1.75 - x) / (PI / 2) : atan2(1.25 - y, x + .5) / PI, T = two ? [.98, .6, .34, .16] : [.86, .5, .2, .38, .12, .06, .04, .04, .04]; return sat((T[i] ?? .04) * mix(1.1, .55, two ? sat(a) : abs(a - .4) * 1.5) + .05 * f); },
  disc: (x, y) => { const cx = .32, cy = .06, r = hypot(x - cx, y - cy) / .84, d = ((x - cx) * .55 + (y - cy) * .83) / .84; if (r < 1) return sat(.52 + .5 * d - .12 * sqrt(max(0, 1 - r * r))); return sat(.2 - .15 * ((x - cx) * .5 + (y - cy) * .7) + .05 * (noise(x * .8, y * .8) - .5)); },
  pleats: (x, y) => { const w = .15, i = floor(x / w), f = x / w - i, X = x + (f - .5) * .85, d = hypot((X - .45) * .8, (y - .35) * .95 + .25 * sin(X * 1.6)), v = .9 * (1 - ss(0, 1.35, d)) + .1 * noise(X, y + 3); return sat(.05 + v * mix(1, .72, f) - .02 * (i & 1)); },
};
export const NAMES: [string, string][] = [['folds', 'Folds'], ['slant', 'Slant'], ['disc', 'Disc'], ['arcs', 'Arcs'], ['pleats', 'Pleats']];
export const hex = (h: string): C3 => { const x = h.trim().replace('#', ''), f = x.length === 3 ? [...x].map(c => c + c).join('') : x.padEnd(6, '0'); return [0, 2, 4].map(i => parseInt(f.slice(i, i + 2), 16)) as C3; };
const lin = (v: number): number => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, gam = (v: number): number => 255 * sat(v <= .0031308 ? v * 12.92 : 1.055 * max(v, 0) ** (1 / 2.4) - .055);
const lab = (c: C3): C3 => { const [r, g, b] = c.map(lin) as C3, l = Math.cbrt(.4122214708 * r + .5363325363 * g + .0514459929 * b), m = Math.cbrt(.2119034982 * r + .6806995451 * g + .1073969566 * b), s = Math.cbrt(.0883024619 * r + .2817188376 * g + .6299787005 * b); return [.2104542553 * l + .793617785 * m - .0040720468 * s, 1.9779984951 * l - 2.428592205 * m + .4505937099 * s, .0259040371 * l + .7827717662 * m - .808675766 * s]; };
const unlab = ([L, a, b]: C3): C3 => { const l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3; return [gam(4.0767416621 * l - 3.3077115913 * m + .2309699292 * s), gam(-1.2684380046 * l + 2.6097574011 * m - .3413193965 * s), gam(-.0041960863 * l - .7034186147 * m + 1.707614701 * s)]; };
/** The five colours of each theme, from the quiet ground to the one warm or bright accent. */
export const RAMPS: Record<string, string> = {
  mog: '0C1122 16275A 2B4FA8 7F7FA6 D98B6C', midnight: '070B1C 10235C 1F4E96 3E93A8 C9D7A8', forest: '08140F 12392B 2B6448 8A8B45 E0B45A', plum: '170B1C 3F1A48 7A2F5E C2606A F0AE86', ember: '160C09 4A1B14 97371F D47433 EBC07A', terminal: '020504 08291D 0E5B3E 3E9A62 C3E08A', harbour: '07141C 0F3A4C 1F6E7D 8FA08A F0B25C', brass: '11110C 34301C 6B5B2C A98A45 DCCB9A', observatory: '0C0A1E 2A1F5E 5A3E96 B0629A F2B48C', verdigris: '0C1213 163C3C 2C7468 86A98C D9A77A',
  graphite: '0C0D0F 23262C 4A505A 8D949F E0B083', overnight: '050E16 0D3049 1F6C92 6FA9C0 E58A98', opening: '0E0C1E 2E2560 6A4590 D9785F FFC79A', field: '0C0E08 2A3315 5C6B2B A3AC55 E0A063', sand: 'EFE8DC E2D2BA D3B48E B4B4CC DE9A72',
  ledger: 'E9EBDF D5DBC4 C9CDA8 DDB79A C98078', drafting: 'E6E8F2 CDD3EC A9B6E4 B9A9D0 EBA891', sky: 'E6EFF8 C8DEF2 9CC4EA B5CBD6 F4CE9E', mint: 'E4F1EC C5E2D7 98CDB9 C3CF9E F0CB8E', rose: 'F7E9EC F1CFD6 E6A5B4 E3A58F F3D0A0', light: 'E8EBF3 CFD8EE A6B8E6 BBB4D0 EDB49A',
};
/** An own accent colour turns the whole ramp by the same angle, so the harmony stays. */
export function ramp(id: string, turn = 0): C3[] { const c = cos(turn), s = sin(turn); return (RAMPS[id] ?? RAMPS['mog']!).split(' ').map(h => { const [L, a, b] = lab(hex(h)); return [L, a * c - b * s, a * s + b * c] as C3; }); }
/** Colours at given places along a way, blended evenly for the eye, as n + 1 finished tones. */
export function blend(list: string, turn: number, at: number[], lo: number, hi: number, n: number): C3[] { const c = cos(turn), s = sin(turn), r = list.split(' ').map(h => { const [L, a, b] = lab(hex(h)); return [L, a * c - b * s, a * s + b * c] as C3; }); return Array.from({ length: n + 1 }, (_, i) => { const d = lo + (hi - lo) * i / n; let j = 0; while (j < at.length - 2 && d > at[j + 1]!) j++; const t = ss(at[j]!, at[j + 1]!, d), u = mix(sat((d - at[j]!) / (at[j + 1]! - at[j]!)), t, .6); return unlab(r[j]!.map((v, k) => mix(v, r[j + 1]![k]!, u)) as C3); }); }
export const angle = (a: string, b: string): number => { const p = lab(hex(a)), q = lab(hex(b)); return hypot(p[1], p[2]) < .02 || hypot(q[1], q[2]) < .02 ? 0 : atan2(q[2], q[1]) - atan2(p[2], p[1]); };
/** One colour turned by an angle, as bright as before. */
export const spin = (h: C3, t: number): C3 => { if (!t) return h; const [L, a, b] = lab(h); return unlab([L, a * cos(t) - b * sin(t), a * sin(t) + b * cos(t)]); };
export const STEPS = 64;
/** The ramp as a row of whole tones, drawn back towards the ground so that text stays in front. */
export function tones(full: C3[], quiet = 0): C3[] { const r = full.map((c, i) => c.map((v, j) => mix(v, full[0]![j]!, i ? quiet : 0)) as C3); return Array.from({ length: STEPS + 1 }, (_, i) => { const k = i / STEPS * (r.length - 1), n = min(floor(k), r.length - 2), t = k - n; return unlab(r[n]!.map((v, j) => mix(v, r[n + 1]![j]!, t)) as C3); }); }
const LIN = Float32Array.from({ length: 256 }, (_, i) => lin(i)); let SEED = 1;
const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16);
/** Rows y0 to y1 of one composition. Two neighbouring tones meet in a fixed 4 by 4 pattern, which hides the steps. The top stays quiet, the title and the filters stand there without a box. */
/** Behind a whole wide window the picture starts further in, so the menu on the left stands on it as well and not on its empty edge. -1 is the left side, 1 the right. */
export const near = (u: number, full: boolean, k = .7): number => full ? 1 - (1 - u) * k : u;
export function rows(o: Uint8ClampedArray, k: string, w: number, h: number, y0: number, y1: number, T: C3[], full = false): void {
  const f = FIELDS[k] ?? FIELDS['folds']!, a = w / h, z = a < 1 ? 1.25 : 1;
  for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) { const v = f(near((x + .5) / w * 2 - 1, full && k !== 'disc') * a * z + (a < 1 ? .2 : 0), ((y + .5) / h * 2 - 1) * (a < 1 ? 1.1 : 1)), t = v * mix(.35, 1, ss(.03, .24, (y + .5) / h)) * STEPS, i = floor(t), c = T[min(STEPS, i + (t - i > B[(y & 3) * 4 + (x & 3)]! ? 1 : 0))]!, q = (y * w + x) * 4; o[q] = c[0]; o[q + 1] = c[1]; o[q + 2] = c[2]; o[q + 3] = 255; }
}
/** Limits how bright (dark themes) or how dark (light themes) a gradient may get, so that text on it stays readable. Colours that are quiet enough stay exactly as they are, and light that is held back gains colour, so it does not turn grey. The top is held back further, titles stand there without a box. A little grain is drawn at full sharpness. */
export function grade(o: Uint8ClampedArray, w: number, h: number, y0: number, y1: number, light: boolean, grain = 7): void {
  const tab = (knee: number, end: number): Float32Array => Float32Array.from({ length: 1025 }, (_, i) => { const Y = i / 1024; if (light) { if (Y >= knee) return 0; const want = end + (knee - end) * Y / knee; return sat((gam(want) - gam(Y)) / (255 - gam(Y))); } return Y <= knee ? 1 : gam(knee + (end - knee) * ((Y - knee) / (1 - knee)) ** .85) / gam(Y); });
  const all = light ? tab(.6, .3) : tab(.05, .28), top = light ? tab(.8, .6) : tab(.02, .075);
  for (let y = y0; y < y1; y++) { const t = ss(.1, .5, (y + .5) / h); for (let x = 0; x < w; x++) { const q = (y * w + x) * 4, r = o[q]!, g = o[q + 1]!, b = o[q + 2]!, i = Math.round((.2126 * LIN[r]! + .7152 * LIN[g]! + .0722 * LIN[b]!) * 1024), m = mix(top[i]!, all[i]!, t); SEED = (Math.imul(SEED, 1103515245) + 12345) & 0x7fffffff; const n = ((SEED >> 16 & 255) / 255 - .5) * grain * (light ? .8 : .35 + min(1, i / 120)); const l = (.3 * r + .59 * g + .11 * b) * m, c = 1 + 1.1 * (1 - m); for (let k = 0; k < 3; k++) { const v = o[q + k]!; o[q + k] = (light ? v + (255 - v) * m : l + (v * m - l) * c) + n; } } }
}
