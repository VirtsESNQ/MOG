import { clamp, type G, type Ink } from './draw.ts';
import { calm, type Fx } from './lens.ts';
import type { Props } from './props.ts';
import type { Recap, Run } from './recap.ts';
import type { Fact } from './news.ts';
import type { FilmFace } from '../ui/cast.ts';
/** What every look of the film shares: whole beats, a cut list for the music, and scenes one after the other. */
export const BPM = 126, B = 60 / BPM;
export type Style = 'mog' | 'bits' | 'piter';
export type Ev = { t: number; k: 'key' | 'hit' | 'in' | 'win' | 'loss' | 'rise' | 'pop' | 'tick' | 'shot' | 'slash'; v?: number };
export type Film = { dur: number; w: number; h: number; /** Seconds of one beat. */ beat: number; ev: Ev[]; full: [number, number][]; draw: (g: G, t: number) => Fx; win: boolean };
export type Make = { x: Recap; runs: Run[]; props: Props; faces: Map<string, FilmFace>; ink: Ink; w: number; h: number; money: boolean; style?: Style; /** The landscapes of the app, by name. */ plates?: Map<string, HTMLImageElement>; /** Seconds of one beat, from the music. */ beat?: number; /** What else happened that day. */ extra?: Fact[] };
export type Scene = { b: number; draw: (g: G, t: number, u: number, fx: Fx) => void; ev?: (at: number) => Ev[]; full?: boolean };
export const keys = (s: string, at: number, dur: number): Ev[] => [...s].map((c, i) => ({ t: at + i / s.length * dur, k: 'key' as const, v: c === ' ' ? 0 : 1 }));
export function assemble(S: Scene[], W: number, H: number, win: boolean, B: number): Film {
  const at: number[] = []; let t0 = 0; for (const s of S) { at.push(t0); t0 += s.b * B; } const dur = t0, ev = S.flatMap((s, i) => s.ev?.(at[i]!) ?? []).filter(e => e.t < dur).sort((a, b) => a.t - b.t), full: [number, number][] = [];
  S.forEach((s, i) => { if (!s.full) return; const a = at[i]!, b = a + s.b * B, l = full.at(-1); if (l && Math.abs(l[1] - a) < .001) l[1] = b; else full.push([a, b]); });
  return { dur, w: W, h: H, beat: B, ev, full, win, draw(g, t) { let i = S.length - 1; while (i && at[i]! > t + 1e-6) i--; const s = S[i]!, lt = Math.max(0, t - at[i]!), fx = calm(); g.save(); g.globalAlpha = 1; g.setLineDash([]); g.lineCap = 'butt'; g.lineJoin = 'miter'; s.draw(g, lt, clamp(lt / (s.b * B)), fx); g.restore(); return fx; } };
}
