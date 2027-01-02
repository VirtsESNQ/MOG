import { type C3, blend, fine, near, ss } from './colour.ts';
/** Glowing edges for the background, drawn by the app itself. A shape says how far a point is from its edge: below 0 is the lit side, above 0 the quiet one, where the menu and the titles stand. The theme brings six colours along that way. */
const { hypot, sin, atan2, sqrt } = Math;
export const SHAPES: Record<string, (x: number, y: number) => number> = {
  crest: (x, y) => (hypot(x - 2, y - 1.25) - 1.95) / (.72 + .3 * y),
  tide: (x, y) => (.3 + .42 * sin(y * 1.8 + .5) - .22 * y - x) / (.85 + .3 * sin(y * 1.3 - .6)),
  horizon: (x, y) => (hypot(x - .75, y - 3) - 2.68) / (.62 + .16 * x),
  ribbon: (x, y) => { const u = x * .92 + y * .38 - .62 - .16 * sin(y * 2.1), h = .46 + .2 * y; return (sqrt(u * u + .02) - h) / .62; },
  drape: (x, y) => { const u = x * .8 + y * .34, v = y * .8 - x * .3; return .16 + .62 * sin(u * 2.5 + 1.15 * sin(v * 1.5 + .4) + 2.5) + .9 * ss(-.3, -1.6, x); },
  fan: (x, y) => (-.98 - atan2(y - 1.7, x + .75)) * -1.5 * (hypot(x + .75, y - 1.7) * .22 + .55),
};
export const GLOWS: [string, string][] = [['crest', 'Crest'], ['tide', 'Tide'], ['horizon', 'Horizon'], ['ribbon', 'Ribbon'], ['drape', 'Drape'], ['fan', 'Fan']];
/** Far, middle and hot on the lit side, the light of the edge, the second colour behind it, the quiet ground. */
export const LIGHTS: Record<string, string> = {
  mog: '0A1236 2340C8 6F9BFF F3E9DA E07A4B 080A14', midnight: '0A0E1E 2A3350 8794B8 F2F5FF 5B6FB0 05070E', forest: '0A2A1C 1E7A4C B5C94A FFF3C4 D98A2B 07130D', plum: '2A0E3A 8E2F7C FF7F8E FFE3D2 7A4BD8 110814', ember: '3A0D0A B8321A FF8A3C FFF0CF C22E5E 120806', terminal: '03160E 0C7A48 5BE08E EEFFD6 1B8F9A 020604', harbour: '06242E 14788A F0A94A FFF1D6 D2553A 06121A', brass: '2A2008 8C6A1E E2B54C FFF6D8 8A4A1C 0D0B07', observatory: '150F3E 5A3BC4 D77BD6 FFE9DC F08A4E 0A0818', verdigris: '0B2B2A 1E8A78 8FD9BE FFF2E0 C8743F 08110F',
  graphite: '14171C 3C424C A3ABB8 FFFFFF C98A55 08090B', overnight: '06202F 14688F 7CCBEE F4FCFF D9506E 040A10', opening: '1E1648 6A48B8 FF9A6A FFF0DC E0507A 0A0817', field: '1A2208 5E6E1E C3D062 FFFCE0 CF7034 090B05', sand: 'F0DCC0 E0B07E C67F45 FFFDF6 3E5FC0 F2ECE1',
  ledger: 'F2D9C8 E39B7C C2505A FFF8EC 7A3350 F3EFE4', drafting: 'C9D2F7 8A9AF0 5563D6 FFFFFF F0936C EEF0F8', sky: 'BFE0FA 74B6F2 3F86E0 FFFDF4 F6B25E EFF5FB', mint: 'BDEBDA 62CDA8 1FA184 FFFFF2 E3B64E EDF6F2', rose: 'FAD0D8 F08FA6 DB4F7E FFF8F2 F2A15A FBF1F2', light: 'C6D3FA 7F9CF5 4A6BE0 FFFFFF EE9468 EEF1F8',
};
const AT = [-1.25, -.55, -.16, 0, .09, .34], LO = -1.4, HI = .5, N = 1024;
/** The way across the edge as a row of finished colours. */
export const glowTones = (id: string, turn = 0): C3[] => blend(LIGHTS[id] ?? LIGHTS['mog']!, turn, AT, LO, HI, N);
export function glowRows(o: Uint8ClampedArray, k: string, w: number, h: number, y0: number, y1: number, T: C3[], full = false): void {
  const f = SHAPES[k] ?? SHAPES['crest']!, a = w / h, tall = a < 1;
  for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) { const X = tall ? ((x + .5) / w * 2 - 1) * .95 + .35 : near((x + .5) / w * 2 - 1, full, k === 'tide' ? .36 : k === 'ribbon' ? .56 : .5) * a, Y = (y + .5) / h * 2 - 1, d = f(X, Y) + .14 * (fine(X * .9 + 5, Y * .9 + 2) - .5), i = Math.round((d - LO) / (HI - LO) * N), c = T[i < 0 ? 0 : i > N ? N : i]!, q = (y * w + x) * 4; o[q] = c[0]; o[q + 1] = c[1]; o[q + 2] = c[2]; o[q + 3] = 255; }
}
