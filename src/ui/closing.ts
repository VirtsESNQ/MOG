/** Answers of the quick check and the day close, shared by the Mac app and the phone. */
import type { Json } from '../core/types.ts';
import { FOCUS } from '../core/close.ts';
import { lookOf, type Look } from './moods.tsx';
const G = '#2FCB9A', B = '#7FA3FF', A = '#F0B954', V = '#B892F5';
export const YES: Look = { c: '#2FCB9A', eyes: 'shades', mouth: 'grin', x: 'crown' }, NO: Look = { c: '#F2707D', eyes: 'dizzy', mouth: 'tongue', tilt: -10 };
export const WELL: [string, Look][] = [['Waited for my setup', { c: B, eyes: 'dot', mouth: 'smile', x: 'clock' }], ['Took the stop without a fight', { c: G, eyes: 'closed', mouth: 'smile' }], ['Let the winner run', { c: G, eyes: 'wide', mouth: 'grin', x: 'lines', tilt: 6 }], ['Stopped on time', { c: B, eyes: 'shades', mouth: 'smile' }], ['Kept the size', { c: A, eyes: 'dot', mouth: 'smirk' }], ['Stayed calm', lookOf('Calm')]];
export const OUT: [string, Look][] = [['Sat out, no setup', { c: B, eyes: 'shades', mouth: 'smile' }], ['Studied the chart', lookOf('Focused')], ['Took the day off', lookOf('Tired')], ['Stayed calm', lookOf('Calm')]];
export const AIM: Record<string, Look> = { [FOCUS[0]]: { c: B, eyes: 'dot', mouth: 'smile', x: 'clock' }, [FOCUS[1]]: { c: G, eyes: 'closed', mouth: 'flat' }, [FOCUS[2]]: { c: G, eyes: 'wide', mouth: 'grin', x: 'lines', tilt: 6 }, [FOCUS[3]]: { c: V, eyes: 'side', mouth: 'smile' }, [FOCUS[4]]: { c: A, eyes: 'half', mouth: 'flat', x: 'clock' }, [FOCUS[5]]: { c: V, eyes: 'dizzy', mouth: 'wavy' }, [FOCUS[6]]: { c: A, eyes: 'dot', mouth: 'smirk', fat: .7 }, [FOCUS[7]]: lookOf('Calm') };
export const aim = (x: string): Look => AIM[x] ?? { c: B, eyes: 'angry', mouth: 'flat', x: 'bang' };
const TOP = ['FOMO', 'Revenge trading', 'Overtrading', 'Entering too early', 'Exiting too early', 'Chasing price', 'Moving stop loss', 'Oversizing', 'Trading during chop', 'Greed'];
/** The usual suspects first, then the user's own mistakes. */
export const topMistakes = (labels: Json[]): Json[] => { const mis = labels.filter(x => x.kind === 'mistake' && !x.archived); return [...TOP.flatMap(n => mis.find(m => m.name === n) ?? []), ...mis.filter(m => !m.builtin && !TOP.includes(m.name) && !/^m\d+$/.test(m.id))].slice(0, 12); };
