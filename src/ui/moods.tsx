import { useLayoutEffect, useRef } from 'react';
import { nameOf, show } from './cast.ts';
/** Candle characters. Each feeling, level and mistake is the same candle with another face, so they read as one family. */
export type Look = { c: string; eyes?: 'dot' | 'wide' | 'closed' | 'angry' | 'money' | 'dizzy' | 'half' | 'side' | 'shades' | 'worry'; mouth?: 'smile' | 'grin' | 'flat' | 'wavy' | 'frown' | 'open' | 'tongue' | 'smirk'; x?: 'sweat' | 'steam' | 'zzz' | 'crown' | 'lines' | 'clock' | 'arrow' | 'tear' | 'flame' | 'halo' | 'bang' | 'fly'; tilt?: number; fat?: number };
const G = '#2FCB9A', R = '#F2707D', A = '#F0B954', B = '#7FA3FF', N = '#A3AEBD', V = '#B892F5';
export const MOODS: Record<string, Look> = {
  Calm: { c: G, eyes: 'closed', mouth: 'smile', x: 'halo' }, Focused: { c: B, eyes: 'dot', mouth: 'flat', x: 'bang' }, Confident: { c: G, eyes: 'shades', mouth: 'smirk' }, Neutral: { c: N, eyes: 'dot', mouth: 'flat' }, Anxious: { c: A, eyes: 'worry', mouth: 'wavy', x: 'sweat' }, Frustrated: { c: R, eyes: 'half', mouth: 'frown', x: 'steam' }, Angry: { c: R, eyes: 'angry', mouth: 'open', x: 'flame' }, Excited: { c: G, eyes: 'wide', mouth: 'grin', x: 'lines', tilt: 6 }, Greedy: { c: A, eyes: 'money', mouth: 'tongue' }, Fearful: { c: V, eyes: 'wide', mouth: 'wavy', x: 'tear' }, Impatient: { c: A, eyes: 'half', mouth: 'frown', x: 'clock' }, Tired: { c: N, eyes: 'closed', mouth: 'open', x: 'zzz', tilt: -9 }, Distracted: { c: V, eyes: 'side', mouth: 'smile', x: 'fly' }, Overconfident: { c: A, eyes: 'shades', mouth: 'grin', x: 'crown' }, Stressed: { c: R, eyes: 'worry', mouth: 'wavy', x: 'steam' }, Hesitant: { c: B, eyes: 'side', mouth: 'wavy', x: 'sweat' },
  FOMO: { c: A, eyes: 'wide', mouth: 'open', x: 'lines', tilt: 12 }, 'Revenge trading': { c: R, eyes: 'angry', mouth: 'open', x: 'flame', tilt: 6 }, Overtrading: { c: V, eyes: 'dizzy', mouth: 'tongue' }, 'Entering too early': { c: A, eyes: 'half', mouth: 'grin', x: 'clock' }, 'Entering too late': { c: N, eyes: 'closed', mouth: 'flat', x: 'clock' }, 'Exiting too early': { c: B, eyes: 'worry', mouth: 'wavy', x: 'lines', tilt: 12 }, 'Exiting too late': { c: R, eyes: 'half', mouth: 'frown', x: 'clock' }, 'Chasing price': { c: G, eyes: 'wide', mouth: 'tongue', x: 'lines', tilt: 14 }, 'Moving stop loss': { c: R, eyes: 'side', mouth: 'smirk', x: 'arrow' }, Oversizing: { c: A, eyes: 'dot', mouth: 'grin', fat: 1.6 }, 'Trading during chop': { c: N, eyes: 'dizzy', mouth: 'wavy' }, Greed: { c: A, eyes: 'money', mouth: 'grin' }, Hesitation: { c: B, eyes: 'side', mouth: 'wavy', x: 'sweat' },
};
export const lookOf = (name: string): Look => MOODS[name] ?? { c: N, eyes: 'dot', mouth: 'smile' };
/** One to five for each level, from worst to best state of that quality. */
export const LEVELS: Record<string, { ask: string; ends: [string, string]; looks: Look[] }> = {
  focus: { ask: 'Focus', ends: ['Off with the birds', 'Laser'], looks: [{ c: N, eyes: 'dizzy', mouth: 'tongue' }, { c: V, eyes: 'side', mouth: 'smile', x: 'fly' }, { c: N, eyes: 'dot', mouth: 'flat' }, { c: B, eyes: 'dot', mouth: 'smile' }, { c: B, eyes: 'angry', mouth: 'flat', x: 'bang' }] },
  patience: { ask: 'Patience', ends: ['Click click click', 'Zen'], looks: [{ c: R, eyes: 'wide', mouth: 'open', x: 'lines', tilt: 12 }, { c: A, eyes: 'half', mouth: 'frown', x: 'clock' }, { c: N, eyes: 'dot', mouth: 'flat' }, { c: G, eyes: 'dot', mouth: 'smile' }, { c: G, eyes: 'closed', mouth: 'smile', x: 'halo' }] },
  stress: { ask: 'Stress', ends: ['On the beach', 'On fire'], looks: [{ c: G, eyes: 'shades', mouth: 'smile' }, { c: G, eyes: 'dot', mouth: 'smile' }, { c: N, eyes: 'dot', mouth: 'flat' }, { c: A, eyes: 'worry', mouth: 'wavy', x: 'sweat' }, { c: R, eyes: 'angry', mouth: 'open', x: 'flame' }] },
  confidence: { ask: 'Confidence', ends: ['Please don’t look', 'King'], looks: [{ c: V, eyes: 'wide', mouth: 'wavy', x: 'tear', fat: .8 }, { c: B, eyes: 'worry', mouth: 'wavy' }, { c: N, eyes: 'dot', mouth: 'flat' }, { c: G, eyes: 'dot', mouth: 'smirk' }, { c: G, eyes: 'shades', mouth: 'smirk', x: 'crown' }] },
};
/** From this height on a candle moves. Smaller ones stand still and are drawn plainer. */
export const MOVES = 56;
export function Candle({ look, h = 88 }: { look: Look; h?: number }) {
  const cv = useRef<HTMLCanvasElement>(null), k = nameOf(look);
  useLayoutEffect(() => cv.current ? show(cv.current, look, h, h >= MOVES) : undefined, [k, h]);
  return <span className="candle relative block" aria-hidden="true" style={{ width: h * .92, height: h }}><canvas ref={cv} className="absolute max-w-none pointer-events-none" /></span>;
}
