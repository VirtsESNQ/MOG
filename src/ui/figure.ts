/** The candle characters as small solid figures, drawn point by point: a surface becomes a grid of cells with a brightness, the brightness becomes three tones through a fixed 4 by 4 pattern.
 *  No picture files. A loop has 60 frames in four seconds. Positions follow the old drawing: x -6 to 86, y 0 to 100, the body from 20/24 to 60/80. */
import type { Look } from './moods.tsx';
const { sin, cos, abs, sign, PI, max, min, floor, hypot } = Math, TAU = PI * 2;
type P2 = [number, number]; type P3 = [number, number, number]; type Tr = (p: P3) => P3; type At = { u: number; v: number; diff: number; rim: number }; type Shade = number | ((a: At) => number);
const clamp = (x: number): number => x < 0 ? 0 : x > 1 ? 1 : x, mix = (a: number, b: number, t: number): number => a + (b - a) * t, smooth = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (a: number, b = 0): number => { let h = Math.imul(a, 374761393) ^ Math.imul(b, 668265263) ^ 0x5bd1e995; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; h = Math.imul(h, 2246822519); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => (v + .5) / 16), sp = (v: number, e: number): number => sign(v) * abs(v) ** e, INK = 1, WHITE = 2, EX = 3, PINK = 4, GREEN = 5;
const quad = (a: P2, c: P2, b: P2, n = 9): P2[] => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, s = 1 - t; return [s * s * a[0] + 2 * s * t * c[0] + t * t * b[0], s * s * a[1] + 2 * s * t * c[1] + t * t * b[1]]; });
export const FRAMES = 60;
/** The square that is drawn around the candle, in units of the old drawing. Room for flames, sparks and glow. */
export const AREA = { x: -16, y: -10, s: 112 };
export type Mode = 'dark' | 'light' | 'film';
const BODY: Record<string, string> = { '#2FCB9A': '02251b 0fb584 dcfff1', '#F2707D': '2e0510 ee3452 ffe4e4', '#F0B954': '2e1800 f29a12 fff3d2', '#7FA3FF': '061238 4673ff e4ecff', '#A3AEBD': '10141c 76859c f2f6ff', '#B892F5': '1c0838 8d50f2 f1e6ff' };
const EXTRA: Record<string, string> = { gold: '3a2000 ffb51a fff6d0', water: '04203a 2fa4ff e6f7ff', flame: '4a0d00 ff6410 fff0b0', smoke: '141922 8a97ab f2f6ff', red: '2e0510 ff3b52 ffe4e4' }, OF: Record<string, string> = { crown: 'gold', halo: 'gold', sweat: 'water', tear: 'water', flame: 'flame', arrow: 'red' };
const rgb = (h: string): number[] => [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16));
/** Six materials with three tones each: body, ink, white, extra, pink, green. */
export function palette(l: Look, m: Mode): number[][] {
  const day = m === 'light', dim = l.c.startsWith('var('), k = OF[l.x ?? ''] ?? 'smoke', body = dim ? day ? '7d8796 b9c2ce f4f6f9' : '12161d 465162 98a4b4' : BODY[l.c] ?? BODY['#A3AEBD']!;
  return [day && !dim ? body.replace(/^\w+/, x => rgb(x).map(v => Math.round(v * .7 + 26).toString(16).padStart(2, '0')).join('')) : body, '05060a 05060a 05060a', '2a3140 c4d0e4 ffffff', k === 'smoke' ? day && l.x !== 'clock' ? '2c3542 566275 6d7a8e' : m === 'film' ? '3a4454 8a97ab a3afc0' : EXTRA['smoke']! : day && k === 'gold' ? '6b4300 e09a00 ffe28a' : EXTRA[k]!, '4a0a20 ff5f86 ffe0ea', '013a28 067a55 d6ffee'].flatMap(s => s.split(' ').map(rgb));
}
type Clock = { p: number; sin: (n: number, ph?: number) => number };
/** One frame as brightness and material per cell. `plain` is the picture for small sizes: thicker lines, no sparks. */
export function figure(l: Look, N: number, frame: number, plain = false, light = false): { lum: Float32Array; mat: Uint8Array } {
  const lum = new Float32Array(N * N), dep = new Float32Array(N * N).fill(-1e9), mat = new Uint8Array(N * N), T: Clock = { p: frame / FRAMES, sin: (n, ph = 0) => sin(TAU * (n * frame / FRAMES + ph)) }, K = N / AREA.s, E = 5 * PI / 180, ce = cos(E), se = sin(E);
  const motion = l.x === 'lines' ? 'hop' : l.x === 'flame' || l.mouth === 'wavy' && (l.eyes === 'worry' || l.eyes === 'wide') ? 'shake' : l.x === 'zzz' || l.eyes === 'dizzy' ? 'nod' : '';
  const put = (i: number, z: number, v: number, m: number): void => { if (z > dep[i]!) { dep[i] = z; lum[i] = max(v, .001); mat[i] = m; } };
  const tri = (P: Float64Array, a: number, b: number, c: number, la: number, lb: number, lc: number, m: number): void => {
    const ax = P[a]!, ay = P[a + 1]!, az = P[a + 2]!, bx = P[b]!, by = P[b + 1]!, bz = P[b + 2]!, cx = P[c]!, cy = P[c + 1]!, cz = P[c + 2]!, area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax); if (abs(area) < 1e-6) return;
    const x0 = max(0, floor(min(ax, bx, cx))), x1 = min(N - 1, Math.ceil(max(ax, bx, cx))), y0 = max(0, floor(min(ay, by, cy))), y1 = min(N - 1, Math.ceil(max(ay, by, cy)));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const px = x + .5, py = y + .5, w0 = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area, w1 = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area, w2 = 1 - w0 - w1; if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue; put(y * N + x, w0 * az + w1 * bz + w2 * cz, w0 * la + w1 * lb + w2 * lc, m); }
  };
  const L = ((x: number, y: number, z: number): P3 => { const n = hypot(x, y, z); return [x / n, y / n, z / n]; })(-.55 + .35 * T.sin(1, .1), .62, .62);
  const grid = (nu: number, nv: number, fn: (u: number, v: number) => P3, shade: Shade, m = 0): void => {
    const w = nv + 1, n = (nu + 1) * w, V = new Float64Array(n * 3), Q = new Float64Array(n * 3), B = new Float64Array(n);
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = fn(i / nu, j / nv), k = (i * w + j) * 3, x = p[0], y = ce * p[1] - se * p[2], z = se * p[1] + ce * p[2]; V[k] = x; V[k + 1] = y; V[k + 2] = z; Q[k] = (x * 50 + 40 - AREA.x) * K; Q[k + 1] = (50 - y * 50 - AREA.y) * K; Q[k + 2] = z; }
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const k = i * w + j; if (typeof shade === 'number') { B[k] = shade; continue; } const a = (min(nu, i + 1) * w + j) * 3, b = (max(0, i - 1) * w + j) * 3, c = (i * w + min(nv, j + 1)) * 3, d = (i * w + max(0, j - 1)) * 3, x1 = V[a]! - V[b]!, y1 = V[a + 1]! - V[b + 1]!, z1 = V[a + 2]! - V[b + 2]!, x2 = V[c]! - V[d]!, y2 = V[c + 1]! - V[d + 1]!, z2 = V[c + 2]! - V[d + 2]!; let nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2; const h = (hypot(nx, ny, nz) || 1) * (nz < 0 ? -1 : 1); nx /= h; ny /= h; nz /= h; B[k] = shade({ u: i / nu, v: j / nv, diff: max(0, nx * L[0] + ny * L[1] + nz * L[2]), rim: 1 - nz }); }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * w + j, b = a + w, c = b + 1, d = a + 1; tri(Q, a * 3, b * 3, c * 3, B[a]!, B[b]!, B[c]!, m); tri(Q, a * 3, c * 3, d * 3, B[a]!, B[c]!, B[d]!, m); }
  };
  const fat = l.fat ?? 1, hop = motion === 'hop' ? plain ? .5 : abs(T.sin(4)) : 0, wob = motion === 'shake' ? .012 * T.sin(20) : 0, br = 1 + .018 * T.sin(2) - (motion === 'hop' ? .05 * (1 - hop) ** 4 : 0), yaw = .3 * T.sin(1, .05) + (l.eyes === 'side' ? -.14 : 0), tilt = -((l.tilt ?? 0) + (motion === 'nod' ? 4 * T.sin(1) : 1.6 * T.sin(1, .2))) * PI / 180, cw = cos(yaw), sw = sin(yaw), ca = cos(tilt), sa = sin(tilt), F = .3;
  // Everything on the candle goes through one transform: breath, turn, tilt.
  const M: Tr = ([x, y, z]) => { const px = (x - 40) / 50 / br ** .5, py = (90 - y) / 50 * br, X = cw * px + sw * z; return [ca * X - sa * py + wob, sa * X + ca * py - .8 + .13 * hop, -sw * px + cw * z]; };
  const thick = plain ? 1.3 : 1, bl = .16 + .3 * hash(l.c.charCodeAt(2), (l.mouth ?? '').length * 7 + (l.x ?? '').length * 3), near = (a: number): number => smooth(.035, .012, abs(T.p - a));
    const disc = (cx: number, cy: number, rx: number, ry: number, s: Shade, m: number, d = 0, tr: Tr = M): void => grid(typeof s === 'number' ? 1 : 10, rx < 3 ? 12 : 24, (u, v) => tr([cx + cos(v * TAU) * rx * u, cy + sin(v * TAU) * ry * u, F + .008 * d]), s, m);
    const stroke = (pts: P2[], w0: number, s: number, m: number, d = 0, tr: Tr = M): void => { const w = w0 * thick; pts.forEach((p, i) => { disc(p[0], p[1], w / 2, w / 2, s, m, d, tr); if (!i) return; const q = pts[i - 1]!, dx = p[0] - q[0], dy = p[1] - q[1], n = hypot(dx, dy) || 1, nx = -dy / n * w / 2, ny = dx / n * w / 2; grid(1, 1, (u, v) => { const k = v * 2 - 1; return tr([mix(q[0], p[0], u) + nx * k, mix(q[1], p[1], u) + ny * k, F + .008 * d]); }, s, m); }); };
    const ink = (pts: P2[], w = 3.2, d = 4): void => stroke(pts, w, .3, INK, d);
    // wick
    for (const [a, b] of [[8, 26], [78, 96]] as const) grid(6, 14, (u, v) => { const e = sin(min(1, min(u, 1 - u) * 5 + .25) * PI / 2); return M([40 + cos(v * TAU) * 3.1 * e, mix(a, b, u), sin(v * TAU) * .062 * e]); }, ({ diff }) => .22 + .55 * diff);
    // body
    const hw = 20.5 * fat, hh = 28.5, hd = F - .005;
    grid(44, 72, (u, v) => { const p = (u - .5) * PI, a = v * TAU, r = sp(cos(p), .3); return M([40 + hw * r * sp(cos(a), .42), 52 + hh * sp(sin(p), .3), hd * r * sp(sin(a), .55)]); }, ({ u, v, diff, rim }) => {
      const y = sp(sin((u - .5) * PI), .3), x = sp(cos(v * TAU), .42), glint = smooth(.13, .05, abs(x + .7)) * smooth(-.82, -.66, y) * smooth(-.02, -.14, y);
      return .1 + .5 * diff ** 1.4 + .16 * (1 - y) / 2 + .22 * rim - .12 * smooth(.2, 1, y) + .7 * glint + .1 * smooth(.25, 0, abs(x * .5 + y - 1.6 * T.sin(1, .3))); });
    // face
    const blink = plain || l.eyes === 'closed' || l.eyes === 'shades' ? 1 : 1 - .92 * max(near(bl), near(bl + .47)), look = T.sin(1, .1) * 1.1, sq = motion === 'shake' ? .3 * T.sin(16) : 0;
    const ball = (x: number, r: number, px = 0, py = 0, p0 = 2.8): void => { const p = p0 * thick; disc(x, 44, r, r * blink, 1.02, WHITE, 2); disc(x + px + sq, 44 + py * blink, p, p * blink, .3, INK, 3); if (blink > .6) disc(x + px + sq - p * .3, 44 + py - p * .35, 1.1, 1.1, 1.02, WHITE, 4); };
    for (const [x, s] of [[30.5, 1], [49.5, -1]] as const) switch (l.eyes) {
      case 'closed': ink(quad([x - 5.5, 43], [x, 50 + T.sin(2) * .5], [x + 5.5, 43])); break;
      case 'wide': ball(x, 8.6, look, 0, 2.7); break;
      case 'side': ball(x, 7.4, 3.5 * smooth(-.4, .4, T.sin(1, .1)) + 1 * T.sin(1), -1, 3); break;
      case 'half': ball(x, 7.2, look * .6, 1.6); ink([[x - 7.5, 41.5 + blink * -.5], [x + 7.5, 41.5 + blink * -.5]], 4, 5); break;
      case 'angry': ball(x, 6.8, s * 1.4, 1); ink([[x - s * 8, 34.5], [x + s * 7, 40.5]], 4, 5); break;
      case 'worry': ball(x, 6.8, look * .5, 1); ink([[x - s * 7, 37.5], [x + s * 5.5, 32]], 3.2, 5); break;
      case 'money': { const k = 1 + .08 * T.sin(4); disc(x, 44, 8.6 * k, 8.6 * k, 1.02, WHITE, 2); const S: P2[] = [...quad([x + 3.6, 40.6], [x - .5, 37.4], [x - 3, 40.8], 5), ...quad([x - 3, 40.8], [x - 3, 43.4], [x, 44], 4), ...quad([x, 44], [x + 3.6, 44.8], [x + 3.4, 47.4], 4), ...quad([x + 3.4, 47.4], [x, 51], [x - 3.8, 47.6], 5)]; stroke(S, 2.3, .5, GREEN, 4); stroke([[x, 37.4], [x, 50.6]], 1.9, .5, GREEN, 4); break; }
      case 'dizzy': disc(x, 44, 8.2, 8.2, 1.02, WHITE, 2); ink(Array.from({ length: 22 }, (_, i): P2 => { const a = i * .5 + T.p * TAU * 2 * s; return [x + cos(a) * (i * .3 + .4), 44 + sin(a) * (i * .3 + .4)]; }), 2, 3); break;
      case 'shades': break;
      default: disc(x + look, 44, 3.9, 3.9 * blink, .3, INK, 2); if (blink > .6) disc(x + look - 1.2, 42.7, 1.2, 1.2, 1.02, WHITE, 3);
    }
    if (l.eyes === 'shades') { const gl = T.p * 90 - 10; for (const x of [30, 50]) grid(12, 8, (u, v) => { const w = 9.6 * (1 - .42 * v ** 3); return M([x + (u * 2 - 1) * w, 38 + v * 13, F + .03]); }, .3, INK); ink([[21, 39], [59, 39]], 3.2, 5); for (const x of [30, 50]) for (const [d, w] of [[0, 2.6], [5, 1.4]] as const) { const c = gl - 20 + d; if (abs(c - x + 3) < 5.5) stroke([[c + 2.5, 40.5], [c - 1.5, 47.5]], w, 1.02, WHITE, 6); } }
    const sm = T.sin(2) * .5;
    switch (l.mouth) {
      case 'smile': ink(quad([31, 57], [40, 67 + sm], [49, 57])); break;
      case 'grin': grid(10, 20, (u, v) => { const x = v * 2 - 1; return M([40 + x * 12, 56 + u * (11.5 + sm) * Math.sqrt(max(0, 1 - x ** 4)), F + .02]); }, 1.02, WHITE); ink([...quad([28, 56], [29, 68 + sm], [40, 68 + sm]), ...quad([40, 68 + sm], [51, 68 + sm], [52, 56]), [28, 56]], 2.8, 4); break;
      case 'wavy': ink(Array.from({ length: 31 }, (_, i): P2 => [29 + i * 22 / 30, 61 + 2.3 * sin(i / 30 * TAU * 1.5 + T.p * TAU * 2)]), 2.9); break;
      case 'frown': ink(quad([31, 64], [40, 54 - sm], [49, 64])); break;
      case 'open': { const k = l.x === 'zzz' ? 1 + .22 * T.sin(2) : 1 + .1 * T.sin(6); disc(40, 63, 7 * k, 8 * k, .3, INK, 2); if (l.x !== 'zzz') disc(40, 67.5, 4.4 * k, 2.8 * k, .5, PINK, 3); break; }
      case 'smirk': ink(quad([32, 61], [43, 64], [49, 55])); break;
      case 'tongue': { const k = 3 + 2 * abs(T.sin(2)); grid(8, 10, (u, v) => { const x = v * 2 - 1; return M([45.5 + x * 5, 60 + u * (4 + k) * Math.sqrt(max(.02, 1 - (x * .96) ** 4)), F + .025]); }, ({ v }) => abs(v - .5) < .1 ? .3 : .55, PINK); ink(quad([29, 58], [40, 67], [51, 58]), 3.2, 5); break; }
      default: ink([[33, 60], [47, 60]]);
    }
    // extras
    const S0: Tr = ([x, y, z]) => [(x - 40) / 50 + wob * .5, (90 - y) / 50 - .8, z]; // stands still beside the candle
    const loop = (n: number, ph: number): number => ((T.p * n + ph) % 1 + 1) % 1;
    switch (l.x) {
      case 'halo': grid(48, 10, (u, v) => { const a = u * TAU, b = v * TAU, p = M([40 + cos(a) * 17, 5 + T.sin(2) * 1.5 + sin(a) * 4.4, sin(a) * .34]), r = .036 * thick; return [p[0] + cos(a) * cos(b) * r, p[1] + sin(b) * r, p[2] + sin(a) * cos(b) * r]; }, ({ u }) => .52 + .45 * smooth(.16, 0, abs(((u - T.p * 2) % 1 + 1) % 1 - .5)), EX); break;
      case 'crown': grid(8, 60, (u, v) => { const a = v * TAU, k = (v * 6 % 1), pk = 1 - abs(k * 2 - 1); return M([40 + cos(a) * (14 + 3 * u), 27 - T.sin(2) - u * (6 + 13 * pk), sin(a) * (.24 + .05 * u)]); }, ({ u, diff, v }) => .25 + .5 * diff + (u < .2 ? .25 : 0) + .5 * smooth(.07, 0, abs(((v - T.p) % 1 + 1) % 1 - .5)), EX); break;
      case 'zzz': for (let i = 0; i < 2; i++) { const t = loop(1, i / 2 + .12), k = 3.6 + 5.4 * t, x = 63 + 15 * t + 2 * sin(t * 7), y = 34 - 30 * t, f = smooth(0, .1, t) * smooth(1, .86, t); if (f > .15) stroke([[x - k * .55, y - k * .6], [x + k * .55, y - k * .6], [x - k * .55, y + k * .6], [x + k * .55, y + k * .6]], 1.7 + 1.5 * t, 1.02 * f, EX, 6, S0); } break;
      case 'sweat': case 'tear': { const t = loop(2, 0), [x, y, h] = l.x === 'sweat' ? [68, 22, 22] as const : [27, 52, 22] as const, f = min(1, t * 5) * smooth(1, .85, t), yy = y + h * t ** 2; grid(8, 14, (u, v) => M([x + cos(v * TAU) * 5 * f * sin(u * PI * .93) * (.35 + .65 * u), yy - 9 * f + u * 15 * f, F + .05 + sin(v * TAU) * .05 * f]), ({ diff }) => .3 + .65 * diff, EX); break; }
      case 'clock': { const D: Tr = p => S0([p[0] + .8 * T.sin(8), p[1], p[2] + .05]); disc(69, 21, 13, 13, ({ u }) => u > .8 ? .5 : 1.02, EX, 2, D); disc(69, 21, 10, 10, 1.02, WHITE, 3, D); const h = T.p * TAU, hand = (a: number, n: number, w: number): void => stroke([[69, 21], [69 + sin(a) * n, 21 - cos(a) * n]], w, .3, INK, 5, D); hand(h * 4, 8, 2.2); hand(h, 5, 2.6); break; }
      case 'lines': for (let i = 0; i < 5; i++) { const t = loop(3, i * .37), y = 34 + i * 10, x = 15 - 13 * t, n = 11 * sin(t * PI); if (n > 1) stroke([[x, y], [x - n, y]], 2.8, 1.02 * sin(t * PI), EX, 0, S0); } break;
      case 'arrow': { const d = 7 * smooth(0, .5, loop(2, 0)) * smooth(1, .9, loop(2, 0)); stroke([[73, 32 + d], [73, 60 + d]], 5, .55, EX, 2, S0); stroke([[65, 52 + d], [73, 61 + d], [81, 52 + d]], 5, .55, EX, 2, S0); break; }
      case 'bang': { const k = 3 * T.sin(2), x0 = 7 - k, x1 = 73 + k, y0 = 22 - k, y1 = 83 + k, n = 9; for (const [x, y, a, b] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]] as const) stroke([[x + a * n, y], [x, y], [x, y + b * n]], 3.4, .72, 0, 0, S0); break; }
      case 'fly': { const a = T.p * TAU, x = 40 + 34 * cos(a), y = 14 + 7 * sin(2 * a), z = .34 * sin(a); for (let i = 1; i < 9; i++) { const b = a - i * .11; disc(40 + 34 * cos(b), 14 + 7 * sin(2 * b), .9, .9, .55 - i * .05, EX, 0, p => S0([p[0], p[1], .34 * sin(b)])); } const P: Tr = p => S0([p[0], p[1], z + p[2] - F]); const fl = abs(T.sin(24)); for (const s of [-1, 1]) disc(x + s * 5, y - 3 - 2.4 * fl, 4.4, 2.4 + 1.2 * fl, 1.02, WHITE, 1, P); disc(x, y, 3.6, 5, .5, EX, 3, P); for (const s of [-1, 1]) disc(x + s * 2.2, y - 4.4, 1.9, 1.9, .45, PINK, 5, P); break; }
      case 'flame': for (let i = 0; i < 7; i++) { const x = 40 + (i - 3) * 5.4, h = (24 - abs(i - 3) * 4.4) * (1 + .22 * T.sin(6 + i % 3, i * .37)), sw = 3.4 * T.sin(4, i * .21); grid(14, 6, (u, v) => M([x + (v * 2 - 1) * 6.8 * sin(PI * (.32 + .68 * u) ** .9) + sw * u * u, 28 - u * h, .1 * cos(i * 2) + .1 * cos((v - .5) * PI)]), ({ u, v }) => .98 - .72 * u - .5 * abs(v - .5), EX); } break;
    }
  
    // sparks, steam and glitter: where one is depends only on the frame, so the loop closes
    if (plain) { if (l.x === 'steam') for (const s of [-1, 1]) for (const [a, h] of [[0, 0], [7, 5]] as const) stroke(quad([40 + s * (27 * fat + a), 32 - h], [40 + s * (31 * fat + a), 22 - h], [40 + s * (27 * fat + a), 13 - h], 6), 2.4, 1.02, EX, 0, S0); }
    else {
      const point = (x: number, y: number, z: number, v: number, m: number, star: boolean): void => { const X = floor((x * 50 + 40 - AREA.x) * K), Y = floor((50 - (ce * y - se * z) * 50 - AREA.y) * K); for (const [a, b] of star ? [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] : [[0, 0]]) { const cx = X + a!, cy = Y + b!; if (cx >= 0 && cy >= 0 && cx < N && cy < N) put(cy * N + cx, z, a || b ? v * .55 : v, m); } };
      const spray = (count: number, cycles: number, m: number, stars: number, swirl: number, f: (r: (k: number) => number, t: number) => P3): void => { for (let i = 0; i < count; i++) { const ph = T.p * cycles + hash(i, 1), t = ph % 1, gen = floor(ph) % cycles, r = (k: number): number => hash(i, k * 31 + gen * 977 + 5), q = f(r, t), v = smooth(0, .06, t) * (1 - t * t) * (.65 + .35 * sin(t * 18 + r(9) * TAU)); if (v > .08) point(q[0] + sin(t * 4 + r(20) * TAU) * swirl * t, q[1] + cos(t * 3.4 + r(21) * TAU) * swirl * t, q[2], v, m, r(24) < stars && t < .75); } };
      if (l.x === 'steam') spray(150, 4, EX, .3, .1, (r, t) => { const s = r(1) < .5 ? -1 : 1, k = (1 - Math.exp(-1.4 * t)) / 1.4; return [s * .44 * fat + (r(2) - .5) * .05 + s * (.35 + .35 * r(4)) * k, .33 + (r(3) - .5) * .06 + (.25 + .5 * r(5)) * k, .1]; });
      if (l.x === 'flame') spray(70, 3, EX, .25, .12, (r, t) => [(r(1) - .5) * .6 + (r(3) - .5) * .35 * t, .52 + .28 * r(2) + (.25 + .4 * r(4)) * t, .1]);
      if (l.x === 'crown' || l.x === 'halo' || l.eyes === 'money') spray(26, 2, l.eyes === 'money' ? 0 : EX, .7, .06, (r, t) => { const a = r(1) * TAU; return [cos(a) * (.55 + .3 * r(2)), .05 + sin(a) * .75 + .1 * r(3) * t, .2]; });
    }
  // The rim: lit on dark ground, drawn darker on light ground.
  const rim = light ? -.16 : .16, edge: number[] = []; for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) { const i = y * N + x; if (lum[i] && mat[i] !== INK && (!lum[i - 1] || !lum[i + 1] || !lum[i - N] || !lum[i + N])) edge.push(i); } for (const i of edge) lum[i] = max(.02, light ? min(.5, lum[i]! + rim) : lum[i]! + rim);
  return { lum, mat };
}
/** Whole tones, one byte per cell: 0 is empty, then material times three plus tone. */
export function tones(f: { lum: Float32Array; mat: Uint8Array }, N: number): Uint8Array { const o = new Uint8Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; if (!f.lum[i]) continue; const v = clamp(f.lum[i]!) * 2, b = floor(v); o[i] = 1 + f.mat[i]! * 3 + min(2, b + (v - b > BAYER[(y & 3) * 4 + (x & 3)]! ? 1 : 0)); } return o; }
export function paint(o: Uint8ClampedArray, t: Uint8Array, pal: number[][]): void { for (let i = 0; i < t.length; i++) { const k = t[i]!, q = i * 4; if (!k) { o[q + 3] = 0; continue; } const c = pal[k - 1]!; o[q] = c[0]!; o[q + 1] = c[1]!; o[q + 2] = c[2]!; o[q + 3] = 255; } }
/** Even colours without the pattern, for small sizes. */
export function even(o: Uint8ClampedArray, f: { lum: Float32Array; mat: Uint8Array }, pal: number[][]): void { for (let i = 0; i < f.lum.length; i++) { const q = i * 4; if (!f.lum[i]) { o[q + 3] = 0; continue; } const v = clamp(f.lum[i]!) * 2, b = min(1, floor(v)), a = pal[f.mat[i]! * 3 + b]!, c = pal[f.mat[i]! * 3 + b + 1]!, t = v - b; for (let k = 0; k < 3; k++) o[q + k] = a[k]! + (c[k]! - a[k]!) * t; o[q + 3] = 255; } }
/** The frame that says most when nothing moves. */
export const stillOf = (l: Look): number => l.x === 'zzz' ? 1 : l.x === 'lines' ? 20 : 22;
