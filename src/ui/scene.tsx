import { useEffect, useRef, useState } from 'react';
import { url } from '../lib/files.ts';
import { useStore } from '../lib/store.ts';
import { picture } from './picture.ts';
import { lookDef, type LookDef } from './looks.tsx';
import { FIELDS, NAMES, angle, grade, ramp, rows, spin, tones } from './colour.ts';
import { GLOWS, SHAPES, glowRows, glowTones } from './glow.ts';
import { RELIEFS, RELIEF_NAMES, ink, light as lit, reliefOf } from './relief.ts';
/** Landscapes hold light, never colours: three grey pictures below each other for night, accent light and day. The theme on screen gives the colours. Made in art/ with node tools/land.mjs. */
const FILES = import.meta.glob('../art/land-*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const LANDS: [string, string][] = [['road', 'Road to the top'], ['ridges', 'Mountains in fog'], ['torii', 'Torii in the lake'], ['bridge', 'Bridge to the city'], ['candles', 'Candles in fog'], ['pines', 'Pines in fog'], ['summits', 'Above the fog']];
/** The background that belongs to each theme. */
const OF: Record<string, string> = { mog: 'crest', midnight: 'drape', forest: 'tide', plum: 'ribbon', ember: 'fan', terminal: 'horizon', harbour: 'horizon', brass: 'crest', observatory: 'fan', verdigris: 'drape', graphite: 'monolith', overnight: 'sessions', opening: 'bell', field: 'terraces', sand: 'valley', ledger: 'ribbon', drafting: 'fan', sky: 'horizon', mint: 'tide', rose: 'drape' };
const OLD: Record<string, string> = { hills: 'ridges', skyline: 'bridge', harbour: 'torii', forest: 'pines', dunes: 'road', clouds: 'summits', orbits: 'summits', contour: 'road', rain: 'candles' };
export const landOf = (art: string, look: string): string => art === 'auto' ? OF[look] ?? 'crest' : OLD[art] ?? art;
type C3 = [number, number, number]; type Grey = { w: number; h: number; d: Uint8Array };
const rgb = (h: string): C3 => { const x = h.trim().replace('#', ''), f = x.length === 3 ? [...x].map(c => c + c).join('') : x.padEnd(6, '0'); return [0, 2, 4].map(i => parseInt(f.slice(i, i + 2), 16)) as C3; }, mix = (a: C3, b: C3, t: number): C3 => a.map((v, i) => v + (b[i]! - v) * t) as C3, WHITE: C3 = [255, 255, 255];
const small = new Map<string, Promise<Grey>>(); let big: { k: string; p: Promise<Grey> } | null = null;
const read = async (k: string): Promise<Grey> => { const i = await picture(FILES[`../art/land-${k}.webp`]!); const w = i.naturalWidth, h = i.naturalHeight, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(i, 0, 0); const s = g.getImageData(0, 0, w, h).data, d = new Uint8Array(w * h); for (let n = 0; n < d.length; n++) d[n] = s[n * 4]!; return { w, h: h / 3, d }; };
const load = (k: string, s: boolean): Promise<Grey> => { if (s) { let p = small.get(k); if (!p) small.set(k, p = read(k + '-s')); return p; } if (big?.k !== k) big = { k, p: read(k) }; return big.p; };
/** Colours one landscape. Two tables hold every brightness, a little noise keeps dark skies free of bands. */
export function paint(cv: HTMLCanvasElement, s: Grey, bg: C3, text: C3, accent: C3, light: boolean): void {
  const { w, h, d } = s, n = w * h, base = new Float32Array(768), lit = new Float32Array(768), dark = mix(bg, [0, 0, 0], .5), haze = mix(text, accent, .42), shade = mix(bg, mix(accent, text, .42), .55), hi = (u: number): number => .62 * u, sun = mix(accent, WHITE, .88);
  for (let i = 0; i < 256; i++) { const v = (i / 255) ** 2, e = v, c = light ? mix(shade, bg, v) : e < .2 ? mix(dark, bg, e / .2) : mix(bg, haze, hi((e - .2) / .8)); for (let k = 0; k < 3; k++) { base[i * 3 + k] = c[k]!; lit[i * 3 + k] = light ? v * .8 : accent[k]! / 255 * (.75 * v + .2 * v ** 4); } }
  cv.width = w; cv.height = h; const g = cv.getContext('2d')!, im = g.createImageData(w, h), o = im.data, at = light ? n * 2 : 0; let r = 1;
  for (let i = 0; i < n; i++) { const a = d[at + i]! * 3, b = d[n + i]! * 3; r = (r * 1103515245 + 12345) & 0x7fffffff; const z = (r >> 16 & 255) / 255, q = i * 4; for (let k = 0; k < 3; k++) { const x = base[a + k]!; o[q + k] = x + ((light ? sun[k]! : 255) - x) * lit[b + k]! + z; } o[q + 3] = 255; }
  g.putImageData(im, 0, 0);
}
/** A landscape in the colours of the theme that is on, or of the theme passed in. */
export function Land({ k, look, thumb, className }: { k: string; look?: LookDef; thumb?: boolean; className?: string }) {
  const el = useRef<HTMLCanvasElement>(null), rev = useStore(s => look ? 0 : s.rev);
  useEffect(() => { let on = true; void load(k, !!thumb).then(s => { if (!on || !el.current) return; const c = getComputedStyle(document.documentElement), v = (n: string, d: string): C3 => rgb(look ? look.v[n] ?? d : c.getPropertyValue(n)); paint(el.current, s, v('--bg', '#0B0D10'), v('--text', '#F0F3F7'), rgb(look ? look.accent : c.getPropertyValue('--accent')), look ? look.base === 'light' : document.documentElement.dataset.theme === 'light'); el.current.style.opacity = '1'; }).catch(() => 0); return () => { on = false; }; }, [k, rev, look, thumb]);
  return <canvas ref={el} aria-hidden="true" className={className} style={{ opacity: 0, transition: 'opacity 400ms' }} />;
}
/** A glowing edge or a colour composition, drawn at the size of its place. A large one is drawn in slices, so nothing on screen waits for it. */
export function Colour({ k, look, thumb, className }: { k: string; look?: LookDef; thumb?: boolean; className?: string }) {
  const el = useRef<HTMLCanvasElement>(null), rev = useStore(s => look ? 0 : s.rev), id = useStore(s => look ? look.id : s.s.look), accent = useStore(s => look ? look.accent : s.s.accent);
  useEffect(() => {
    const cv = el.current; if (!cv) return; let run = 0, wait: ReturnType<typeof setTimeout> | undefined, size = '';
    const draw = (): void => {
      const w = cv.clientWidth, h = cv.clientHeight; if (!w || !h || size === w + 'x' + h) return; size = w + 'x' + h;
      const me = ++run, light = look ? look.base === 'light' : document.documentElement.dataset.theme === 'light', own = id === 'mog' && light ? 'light' : id, turn = angle(lookDef(id).accent, accent), glow = !!SHAPES[k], T = glow ? glowTones(own, turn) : tones(ramp(own, turn), light ? .2 : .34), im = new ImageData(w, h), step = Math.max(16, Math.ceil(9e4 / w)); let y = 0;
      if (RELIEFS[k]) {
        // First the light, a few rows at a time, then the inks in one go.
        const z = reliefOf(w, h), t0 = angle(lookDef(id).accent, accent); let r = 0;
        const go = (): void => { if (me !== run) return; const until = performance.now() + 9; do { const e = Math.min(z.ch, r + 4); lit(z, k, w, h, r, e, !thumb); r = e; } while (r < z.ch && performance.now() < until); if (r < z.ch) return void setTimeout(go); ink(im.data, z, w, h, own, c => spin(c, t0), light); grade(im.data, w, h, 0, h, light, 0); cv.width = w; cv.height = h; cv.getContext('2d')!.putImageData(im, 0, 0); cv.style.opacity = '1'; };
        return go();
      }
      const on = (): void => { if (me !== run) return; const e = Math.min(h, y + step); if (glow) { glowRows(im.data, k, w, h, y, e, T, !thumb); grade(im.data, w, h, y, e, light, thumb ? 0 : 9); } else rows(im.data, k, w, h, y, e, T, !thumb); y = e; if (y < h) return void setTimeout(on); cv.width = w; cv.height = h; cv.getContext('2d')!.putImageData(im, 0, 0); cv.style.opacity = '1'; };
      on();
    };
    draw(); const ro = new ResizeObserver(() => { clearTimeout(wait); wait = setTimeout(draw, 120); }); ro.observe(cv);
    return () => { run = -1; clearTimeout(wait); ro.disconnect(); };
  }, [k, rev, look, id, accent]);
  return <canvas ref={el} aria-hidden="true" className={className} style={{ opacity: 0, transition: thumb ? undefined : 'opacity 400ms' }} />;
}
/** A gradient, a composition or a landscape. */
export const Art = (p: { k: string; look?: LookDef; thumb?: boolean; className?: string }) => SHAPES[p.k] || FIELDS[p.k] || RELIEFS[p.k] ? <Colour {...p} /> : FILES[`../art/land-${p.k}.webp`] ? <Land {...p} /> : null;
/** One picture under the whole window, menu and top bar included. It stands still when the page changes. */
export function Backdrop() {
  const art = useStore(s => s.s.art), look = useStore(s => s.s.look), dim = useStore(s => s.s.artDim), blur = useStore(s => s.s.artBlur), [src, ss] = useState(''), pic = art.startsWith('img:') ? art.slice(4) : '', k = pic ? '' : landOf(art, look);
  useEffect(() => { let on = true; ss(''); if (pic) void url(pic, /\.jpe?g$/.test(pic) ? 'image/jpeg' : /\.webp$/.test(pic) ? 'image/webp' : 'image/png').then(u => on && ss(u)).catch(() => 0); return () => { on = false; }; }, [pic]);
  useEffect(() => { const r = document.documentElement; if (art) r.dataset.scene = RELIEFS[k] ? 'form' : '1'; else delete r.dataset.scene; }, [art, k]);
  if (!art) return null;
  return <div className="scene" aria-hidden="true"><div className="scene-view">{pic ? src && <img src={src} alt="" style={{ filter: blur ? `blur(${blur}px)` : undefined }} /> : <Art key={k} k={k} />}</div><div className="absolute inset-0 bg-bg" style={{ opacity: dim / 100 }} /></div>;
}
/** The name of the chosen background, for the settings. */
export const artName = (art: string): string => !art ? 'None' : art === 'auto' ? 'From the theme' : art.startsWith('img:') ? 'Your picture' : [...RELIEF_NAMES, ...GLOWS, ...NAMES, ...LANDS].find(x => x[0] === (OLD[art] ?? art))?.[1] ?? 'From the theme';
export const themeLand = (id: string): string => landOf('auto', lookDef(id).id);
