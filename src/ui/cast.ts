/** Puts the candle characters on the page. Every loop is drawn once in the background and then shared by all places that show it. */
import type { Look } from './moods.tsx';
import { AREA, FRAMES, even, figure, paint, palette, stillOf, tones, type Mode } from './figure.ts';
const { min } = Math, FPS = FRAMES / 4;
export const nameOf = (l: Look): string => [l.c, l.eyes, l.mouth, l.x, l.tilt, l.fat].join();
type Loop = { l: Look; N: number; light: boolean; t: (Uint8Array | undefined)[]; have: number; at: number; users: Set<Spot> };
type Spot = { draw: () => void; on: boolean };
const loops = new Map<string, Loop>(), stills = new Map<string, HTMLCanvasElement>(), late = new Set<() => void>(), day = (): boolean => document.documentElement.dataset.theme === 'light';
const canvas = (n: number, h = n): [HTMLCanvasElement, CanvasRenderingContext2D] => { const c = document.createElement('canvas'); c.width = n; c.height = h; return [c, c.getContext('2d')!]; };
const loopOf = (l: Look, N: number, light: boolean): Loop => { const k = nameOf(l) + N + light; let o = loops.get(k); if (o) loops.delete(k); else o = { l, N, light, t: [], have: 0, at: stillOf(l), users: new Set() }; loops.set(k, o); if (loops.size > 40) for (const [q, x] of loops) if (!x.users.size && x !== o) { loops.delete(q); break; } return o; };
const cells = (o: Loop, i: number): Uint8Array => { let t = o.t[i]; if (!t) { t = o.t[i] = tones(figure(o.l, o.N, i, false, o.light), o.N); o.have++; } return t; };
/** One frame on a canvas of whole pixels, with a soft glow of its own colours around it on dark ground. */
function stage(g: CanvasRenderingContext2D, N: number, px: number, pal: number[][], glow: boolean): (t: Uint8Array) => void {
  const [a, ga] = canvas(N), [b, gb] = canvas(26), [c, gc] = canvas(9), im = new ImageData(N, N), S = N * px;
  return t => { paint(im.data, t, pal); ga.putImageData(im, 0, 0); g.clearRect(0, 0, S, S); if (glow) { gb.clearRect(0, 0, 26, 26); gb.imageSmoothingQuality = 'high'; gb.drawImage(a, 0, 0, 26, 26); gc.clearRect(0, 0, 9, 9); gc.drawImage(b, 0, 0, 9, 9); g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.globalAlpha = .5; g.drawImage(b, 0, 0, S, S); g.globalAlpha = .3; g.drawImage(c, 0, 0, S, S); g.globalAlpha = 1; } g.imageSmoothingEnabled = false; g.drawImage(a, 0, 0, S, S); };
}
let spent = 0, clear = false; // what this moment has already used for drawing, so a page full of faces opens at once
const soon = (f: () => void): void => { if (!clear) { clear = true; setTimeout(() => { clear = false; spent = 0; }); } if (spent > 14) { late.add(f); wake(); return; } const t = performance.now(); f(); spent += performance.now() - t; };
let busy = false, ticking = false, last = 0; const calm = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-reduced-motion:reduce)'), live = (o: Loop): boolean => [...o.users].some(u => u.on);
/** Draws missing pictures in short slices. */
function wake(): void { if (busy) return; busy = true; const go = (): void => { const end = performance.now() + 6; for (;;) { const f = late.values().next().value; if (f) { late.delete(f); f(); } else { const o = calm?.matches || document.hidden ? undefined : [...loops.values()].find(x => x.have < FRAMES && live(x)); if (!o) { busy = false; return; } let i = o.at; while (o.t[i]) i = (i + 1) % FRAMES; cells(o, i); } if (performance.now() > end) break; } setTimeout(go, 10); }; setTimeout(go, 10); }
function tick(now: number): void { if (now - last >= 1000 / FPS - 2) { last = now; let any = false; for (const o of loops.values()) { if (calm?.matches || !live(o)) continue; any = true; if (o.have < FRAMES) continue; o.at = (o.at + 1) % FRAMES; for (const u of o.users) if (u.on) u.draw(); } if (!any) { ticking = false; return; } } requestAnimationFrame(tick); }
const start = (): void => { wake(); if (!ticking) { ticking = true; requestAnimationFrame(tick); } };
calm?.addEventListener('change', start);
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden) start(); });
const spots = new Map<Element, (on: boolean) => void>(), views = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(es => { for (const e of es) spots.get(e.target)?.(e.isIntersecting); }, { rootMargin: '40px' });
const again = new Set<() => void>(); if (typeof MutationObserver !== 'undefined') new MutationObserver(() => { for (const f of [...again]) f(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
/** Shows one candle on a canvas and returns how to stop. The canvas is larger than the candle's place, flames and glow need the room. */
export function show(cv: HTMLCanvasElement, l: Look, h: number, moves: boolean): () => void {
  const dpr = min(3, window.devicePixelRatio || 1), g = cv.getContext('2d')!, unit = h / 100, box = AREA.s * unit * dpr; let end = (): void => { }, alive = true;
  const place = (S: number): void => { cv.width = S; cv.height = S; cv.style.width = cv.style.height = S / dpr + 'px'; cv.style.left = Math.round((AREA.x + 6) * unit * dpr) / dpr + 'px'; cv.style.top = Math.round(AREA.y * unit * dpr) / dpr + 'px'; };
  const set = (): void => {
    end(); const light = day(), pal = palette(l, light ? 'light' : 'dark');
    if (!moves) { const S = Math.round(box), N = min(150, S * 2), k = [nameOf(l), S, light].join(); place(S); soon(() => { if (!alive) return; let c = stills.get(k); if (!c) { const [a, ga] = canvas(N), im = new ImageData(N, N); even(im.data, figure(l, N, stillOf(l), true, light), pal); ga.putImageData(im, 0, 0); const [b, gb] = canvas(S); gb.imageSmoothingQuality = 'high'; gb.drawImage(a, 0, 0, S, S); c = b; if (stills.size > 200) stills.delete(stills.keys().next().value!); stills.set(k, c); } g.clearRect(0, 0, S, S); g.drawImage(c, 0, 0); }); return; }
    const px = Math.max(1, Math.round(h * dpr / 111)), N = Math.round(box / px), o = loopOf(l, N, light), put = stage(g, N, px, pal, !light), me: Spot = { on: false, draw: () => put(cells(o, o.at)) };
    place(N * px); o.users.add(me); soon(() => { if (alive) me.draw(); }); const see = (on: boolean): void => { me.on = on; if (on) start(); }; if (views) { spots.set(cv, see); views.observe(cv); } else see(true);
    end = () => { o.users.delete(me); spots.delete(cv); views?.unobserve(cv); };
  };
  set(); again.add(set); return () => { alive = false; again.delete(set); end(); };
}

export type FilmFace = (seconds?: number) => HTMLCanvasElement;
/** The same candle for the film and the share picture: the bare place of the old drawing, 92 by 100, without a glow. The still one has even colours, it is shown small. */
export function filmFace(l: Look, mode: Mode = 'film'): FilmFace {
  const N = 134, px = 4, o = loopOf(l, N, false), pal = palette(l, mode), [a, ga] = canvas(N), im = new ImageData(N, N), u = N / AREA.s, size = [Math.round(92 * u) * px, Math.round(100 * u) * px] as const, [out, g] = canvas(...size); let was = -1, still: HTMLCanvasElement | null = null;
  const put = (q: CanvasRenderingContext2D): void => { ga.putImageData(im, 0, 0); q.clearRect(0, 0, ...size); q.drawImage(a, -Math.round((-6 - AREA.x) * u) * px, -Math.round((-3 - AREA.y) * u) * px, N * px, N * px); };
  return s => { if (s == null) { if (!still) { const [c, q] = canvas(...size); even(im.data, figure(l, N, stillOf(l), true), pal); q.imageSmoothingQuality = 'high'; put(q); still = c; } return still; } const i = (stillOf(l) + Math.floor(s * FPS)) % FRAMES; if (i !== was) { was = i; paint(im.data, cells(o, i), pal); g.imageSmoothingEnabled = false; put(g); } return out; };
}
