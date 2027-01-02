import type { Recap } from './recap.ts';
import { B, BPM, type Style } from './cut.ts';
/** Songs made in FL Studio, see assets/songs. One file holds four parts one after the other: the full song, the calm version, the ending after a win and the one after a loss. */
export type Song = 'baller' | 'red' | 'steady';
/** The music of the two templates. One file each, from the first beat to the end. */
export type Reel = 'bits' | 'piter';
export type Track = 'auto' | Song | Reel | 'pulse' | 'night' | 'off';
export const TRACKS: { v: Track; l: string }[] = [{ v: 'auto', l: 'Automatic' }, { v: 'baller', l: 'Big baller' }, { v: 'red', l: 'Red day' }, { v: 'steady', l: 'Steady' }, { v: 'bits', l: '32BITS' }, { v: 'piter', l: 'Piter' }, { v: 'pulse', l: 'Pulse' }, { v: 'night', l: 'Night drive' }, { v: 'off', l: 'No sound' }];
const FILES = import.meta.glob('../art/songs/*.m4a', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const BAR = B * 4, LOOP = BAR * 16, TAIL = 5, GAP = .25;
export type Parts = { full: AudioBuffer; calm: AudioBuffer; win: AudioBuffer; loss: AudioBuffer };
/** Green gets the big one, red the sad one. A result within a quarter R of zero is neither. */
export const pick = (t: Track, x: Pick<Recap, 'r'>, result: number): Exclude<Track, 'auto'> => t !== 'auto' ? t : Math.abs(x.r) < .25 ? 'steady' : result > 0 ? 'baller' : 'red';
/** Tempo and length of each piece in beats. A longer film goes back by whole bars at `seam`. */
export const REELS: Record<Reel, { bpm: number; beats: number; seam: number; back: number }> = {
  bits: { bpm: 84.7, beats: 41, seam: 32, back: 16 }, piter: { bpm: 105.9, beats: 70, seam: 40, back: 16 } };
export const isReel = (t: string): t is Reel => t in REELS;
/** Every look brings its own piece. The original picks by the result, and so does a look whose piece is not on this device. */
export const trackOf = (t: Track, style: Style, x: Pick<Recap, 'r'>, result: number): Exclude<Track, 'auto'> => t === 'auto' && style !== 'mog' && hasSong(style) ? style : pick(t, x, result);
const own = (t: Track): number => 60 / (isReel(t) ? REELS[t].bpm : BPM);
/** Seconds of one beat. The cut follows the music, not the other way round: a template takes the multiple of the beat that is closest to its own pace. */
export const beatOf = (t: Track, style: Style = 'mog'): number => { const b = own(t); if (style === 'mog') return isReel(t) ? [b, b / 2].reduce((p, q) => Math.abs(Math.log(q / B)) < Math.abs(Math.log(p / B)) ? q : p) : b; const w = 60 / REELS[style].bpm; return t === 'off' ? w : [b / 2, b, b * 2].reduce((p, q) => Math.abs(Math.log(q / w)) < Math.abs(Math.log(p / w)) ? q : p); };
export const isSong = (t: Track): t is Song => t === 'baller' || t === 'red' || t === 'steady';
/** Whether the file of this song is in `src/art/songs`. Without it the drawn-in music plays. */
export const hasSong = (s: Song | Reel): boolean => `../art/songs/${s}.m4a` in FILES;
/** Where the parts lie in the file, in seconds. */
export const partsAt = (): Record<keyof Parts, [number, number]> => { let t = GAP; const next = (d: number): [number, number] => { const a = t; t += d + GAP; return [a, d]; }; return { full: next(LOOP), calm: next(LOOP), win: next(TAIL), loss: next(TAIL) }; };
/** The song starts over exactly where the first loud scene begins, whatever comes before it. */
export const offsetAt = (first: number): number => ((-first % LOOP) + LOOP) % LOOP;
const kept = new Map<Song, Promise<Parts>>();
export function songOf(s: Song): Promise<Parts> {
  const had = kept.get(s); if (had) return had;
  const p = (async (): Promise<Parts> => { const u = Object.entries(FILES).find(([k]) => k.endsWith(`/${s}.m4a`))?.[1]; if (!u) throw new Error('This song is missing'); const c = new OfflineAudioContext(2, 1, 48000), all = await c.decodeAudioData(await (await fetch(u)).arrayBuffer()), cut = ([at, d]: [number, number]): AudioBuffer => { const n = Math.round(d * 48000), o = Math.round(at * 48000), b = c.createBuffer(2, n, 48000); for (let k = 0; k < 2; k++) b.copyToChannel(all.getChannelData(Math.min(k, all.numberOfChannels - 1)).subarray(o, o + n), k); return b; }, a = partsAt(); return { full: cut(a.full), calm: cut(a.calm), win: cut(a.win), loss: cut(a.loss) }; })();
  kept.set(s, p); p.catch(() => kept.delete(s)); return p;
}
const reels = new Map<Reel, Promise<AudioBuffer>>();
export function reelOf(s: Reel): Promise<AudioBuffer> { const had = reels.get(s); if (had) return had; const p = (async (): Promise<AudioBuffer> => { const u = FILES[`../art/songs/${s}.m4a`]; if (!u) throw new Error('This song is missing'); return new OfflineAudioContext(2, 1, 48000).decodeAudioData(await (await fetch(u)).arrayBuffer()); })(); reels.set(s, p); p.catch(() => reels.delete(s)); return p; }
