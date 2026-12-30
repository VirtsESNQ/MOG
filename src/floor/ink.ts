import { cut } from '../core/text.ts';
/** The few strokes every screen on the floor is drawn with. */
export type Zone = { x: number; y: number; w: number; h: number; l: string; run: () => void };
export type Ink = { up: string; down: string; accent: string; font: string };
export type G = CanvasRenderingContext2D;
export const BG = '#070a12', TEXT = '#eef2fa', SOFT = '#9aa6bd', LINE = '#1d2536';
const { max, min, abs, floor } = Math;
export const say = (g: G, C: Ink, s: string, x: number, y: number, px: number, c = TEXT, w = 500, al: CanvasTextAlign = 'left', most?: number): number => { g.font = `${w} ${px}px ${C.font}`; g.textAlign = al; g.textBaseline = 'alphabetic'; g.fillStyle = c; const t = most ? cut(s, z => g.measureText(z).width <= most) : s; g.fillText(t, x, y); return g.measureText(t).width; };
export const fill = (g: G, x: number, y: number, w: number, h: number, c: string, r = 0): void => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
export const base = (g: G, w: number, h: number): void => { const k = g.createLinearGradient(0, 0, 0, h); k.addColorStop(0, '#0b1020'); k.addColorStop(1, BG); g.fillStyle = k; g.fillRect(0, 0, w, h); };
export const col = (C: Ink, v: number): string => v < 0 ? C.down : v > 0 ? C.up : SOFT;
