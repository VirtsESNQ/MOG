import type { Trade } from '../core/types.ts';
import { loadBars } from '../lib/journal.ts';
import { get } from '../lib/store.ts';
import { lookOf } from '../ui/moods.tsx';
import { filmFace, type FilmFace } from '../ui/cast.ts';
import { MIN } from '../core/time.ts';
import { picture } from '../ui/picture.ts';
import type { Ink } from './draw.ts';
import { loadProps, type Props } from './props.ts';
import { runOf, stepOf, type Recap, type Run } from './recap.ts';
/** The film is always dark or paper white, whatever the app shows. Only green, red and the accent come from the settings. */
export const inkOf = (): Ink => { const s = get().s; return { up: s.profit, down: s.loss, accent: s.accent }; };
export const runsOf = (x: Recap, ts: Trade[]): Promise<Run[]> => Promise.all(ts.map(async t => { const s = stepOf(t), b = await loadBars(t.contract_id, t.entry_ts - 30 * s, (t.exit_ts ?? t.entry_ts) + MIN); return runOf(t, b, x.v.f(t) ?? 0, get().s.slPts, get().s.tpPts); }));
const faces = new Map<string, FilmFace>();
/** The candle characters for the film. Each one gives its picture for a moment in seconds, so they move in the film too. */
export async function facesOf(names: string[]): Promise<Map<string, FilmFace>> {
  const o = new Map<string, FilmFace>(); for (const n of names.slice(0, 16)) { let f = faces.get(n); if (!f) { f = filmFace(lookOf(n)); faces.set(n, f); await new Promise(r => setTimeout(r)); } o.set(n, f); } return o;
}
let kept: { k: string; p: Promise<Props> } | null = null;
export const props = (i: Ink): Promise<Props> => { const k = i.up + i.down; if (kept?.k !== k) kept = { k, p: loadProps(i.up, i.down) }; return kept.p; };
const LANDS = import.meta.glob(['../art/land-*.webp', '!../art/land-*-s.webp'], { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
let lands: Promise<Map<string, HTMLImageElement>> | null = null;
/** The landscapes of the app, as footage for the templates. */
export const plates = (): Promise<Map<string, HTMLImageElement>> => { lands ??= Promise.all(Object.entries(LANDS).map(async ([k, u]) => [k.replace(/^.*land-|\.webp$/g, ''), await picture(u)] as const)).then(a => new Map(a)); lands.catch(() => { lands = null; }); return lands; };
