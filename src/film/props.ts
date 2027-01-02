import { picture } from '../ui/picture.ts';
/** The forged things of the film: 48 pictures each, tone and ramp only, coloured here. Made in art/src/props. */
const FILES = import.meta.glob('../art/props/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export type Prop = { sheet: HTMLCanvasElement; w: number; h: number; loop: boolean; /** The row where the flame ends and the candle begins. */ cut: number };
export type Props = { bull: Prop; bear: Prop; mark: Prop };
type C3 = [number, number, number];
export const rgb = (h: string): C3 => { const x = h.trim().replace('#', ''), f = x.length === 3 ? [...x].map(c => c + c).join('') : x.padEnd(6, '0'); return [0, 2, 4].map(i => parseInt(f.slice(i, i + 2), 16)) as C3; };
const mix = (a: C3, b: C3, t: number): C3 => a.map((v, i) => Math.round(v + (b[i]! - v) * t)) as C3, K: C3 = [6, 8, 11], W: C3 = [255, 255, 255], ramp = (c: C3): C3[] => [mix(K, c, .12), mix(K, c, .3), mix(K, c, .5), mix(K, c, .76), c, mix(c, W, .42), mix(c, W, .84)];
const STEEL = ['0b0d12', '1b2029', '323a47', '566274', '8a97a9', 'c3ccd8', 'f6f9fc'].map(rgb), FLAME = ['6b1d0a', 'a8380d', 'e2661a', 'f99a2e', 'ffc75a', 'ffe79a', 'fffbe6'].map(rgb);
export async function loadProps(up: string, down: string): Promise<Props> {
  const one = async (n: string, w: number, body: string, loop = true): Promise<Prop> => { const i = await picture(FILES[`../art/props/${n}.png`]!), c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(i, 0, 0); const im = g.getImageData(0, 0, c.width, c.height), d = im.data, h = c.height / 6; let cut = 0; for (let p = 0; p < c.width * h * 2 * 4; p += 4) if (d[p + 3]! > 127 && Math.round(d[p + 1]! / 80) === 2) cut = Math.max(cut, Math.floor(p / 4 / c.width) % h); const R = [STEEL, ramp(rgb(body)), FLAME]; for (let p = 0; p < d.length; p += 4) if (d[p + 3]! > 127) { const q = R[Math.round(d[p + 1]! / 80)]![Math.max(0, Math.round(d[p]! / 32) - 1)]!; d[p] = q[0]; d[p + 1] = q[1]; d[p + 2] = q[2]; } g.putImageData(im, 0, 0); return { sheet: c, w, h, loop, cut: cut + 1 }; };
  const [bull, bear, mark] = await Promise.all([one('bull', 220, up), one('bear', 300, down, false), one('mark', 260, up)]); return { bull, bear, mark };
}
/** u runs from 0 to 1 over the 48 pictures. scale is whole, so every art pixel stays a clean square. */
export function put(g: CanvasRenderingContext2D, p: Prop, u: number, x: number, y: number, scale: number): void { const f = p.loop ? ((Math.floor(u * 48) % 48) + 48) % 48 : Math.max(0, Math.min(47, Math.floor(u * 48))); g.imageSmoothingEnabled = false; g.drawImage(p.sheet, f % 8 * p.w, Math.floor(f / 8) * p.h, p.w, p.h, Math.round(x - p.w * scale / 2), Math.round(y - p.h * scale / 2), p.w * scale, p.h * scale); g.imageSmoothingEnabled = true; }
/** The candle stands still and only its flame lives. The pictures turn the whole candle, which looks nervous in a short scene, so the body is one picture and the flame runs above it. The red one has 16 whole pictures, they run there and back. */
export function still(g: CanvasRenderingContext2D, p: Prop, pose: number, t: number, x: number, y: number, scale: number): void {
  const n = Math.floor(t * 15), f = p.loop ? n % 48 : 15 - Math.abs(n % 30 - 15), X = Math.round(x - p.w * scale / 2), Y = Math.round(y - p.h * scale / 2), part = (i: number, a: number, b: number): void => { g.drawImage(p.sheet, i % 8 * p.w, Math.floor(i / 8) * p.h + a, p.w, b - a, X, Y + a * scale, p.w * scale, (b - a) * scale); };
  g.imageSmoothingEnabled = false; part(f, 0, p.cut); part(pose, p.cut, p.h); g.imageSmoothingEnabled = true;
}
