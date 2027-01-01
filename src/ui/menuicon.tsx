import { useEffect, useRef } from 'react';
import { useStore } from '../lib/store.ts';
import { picture } from './picture.ts';
/** Drawn menu icons, 36 px. The files hold tones, never colours. Red is the tone (1 to 7), green the ramp: body or accent. */
const FILES = import.meta.glob('../art/icons/*.png', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const OF: Record<string, string> = { home: 'house', more: 'blocks', dashboard: 'ticker', calendar: 'sphere', log: 'abacus', review: 'loupe', replay: 'reel', journal: 'book', edge: 'lighthouse', wrapped: 'gramophone', time: 'hourglass', pixels: 'tiles', records: 'bell', floor: 'ticker', analytics: 'compass', lab: 'flask', strategies: 'knight', playbook: 'key', mistakes: 'vase', psychology: 'candle', risk: 'anchor', accounts: 'safe', learn: 'bulb', money: 'coins', backtest: 'tubes', reports: 'letter', data: 'cabinet', settings: 'gears' };
type Sheet = { w: number; h: number; tone: Uint8Array; ramp: Uint8Array };
const got = new Map<string, Promise<Sheet>>();
const sheet = (k: string): Promise<Sheet> => { let p = got.get(k); if (!p) got.set(k, p = (async () => { const i = await picture(FILES[`../art/icons/${k}.png`]!); const c = document.createElement('canvas'), w = c.width = i.naturalWidth, h = c.height = i.naturalHeight, g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(i, 0, 0); const d = g.getImageData(0, 0, w, h).data, tone = new Uint8Array(w * h), ramp = new Uint8Array(w * h); for (let n = 0; n < w * h; n++) { if (d[n * 4 + 3]! > 127) { tone[n] = Math.round(d[n * 4]! / 32); ramp[n] = d[n * 4 + 1]! > 127 ? 1 : 0; } } return { w, h, tone, ramp }; })()); return p; };
type C3 = [number, number, number];
const rgb = (h: string): C3 => { const x = h.trim().replace('#', ''), f = x.length === 3 ? [...x].map(c => c + c).join('') : x.padEnd(6, '0'); return [0, 2, 4].map(i => parseInt(f.slice(i, i + 2), 16)) as C3; }, mix = (a: C3, b: C3, t: number): C3 => a.map((v, i) => Math.round(v + (b[i]! - v) * t)) as C3, WHITE: C3 = [255, 255, 255];
/** Seven steps from dark to light for each ramp, mixed from the colours of the theme that is on. */
const ramps = (): [C3[], C3[]] => {
  const r = document.documentElement, s = getComputedStyle(r), v = (k: string): C3 => rgb(s.getPropertyValue(k)), b = v('--bg'), t = v('--text'), a = v('--accent'), p = v('--panel'), tint = mix(t, a, .22);
  return r.dataset.theme === 'light' ? [[.1, .3, .46, .6, .74, .87, 1].map(k => mix(tint, p, k)), [mix(a, t, .72), mix(a, t, .42), mix(a, t, .16), a, mix(a, p, .3), mix(a, p, .56), mix(a, p, .8)]]
    : [[.02, .1, .21, .34, .5, .72, .94].map(k => mix(b, k > .4 ? t : mix(t, a, .3), k)), [mix(b, a, .12), mix(b, a, .3), mix(b, a, .52), mix(b, a, .76), a, mix(a, WHITE, .4), mix(a, WHITE, .8)]];
};
/** One icon, coloured from the theme and drawn again the moment the theme or accent changes. */
export function MenuIcon({ id, h = 18 }: { id: string; h?: number }) {
  const el = useRef<HTMLCanvasElement>(null), rev = useStore(s => s.rev), k = OF[id] ?? 'ticker';
  useEffect(() => { let on = true; void sheet(k).then(s => { const c = el.current; if (!on || !c) return; const g = c.getContext('2d')!, im = g.createImageData(s.w, s.h), R = ramps(); for (let n = 0; n < s.tone.length; n++) { const t = s.tone[n]!; if (t) { im.data.set(R[s.ramp[n]!]![t - 1]!, n * 4); im.data[n * 4 + 3] = 255; } } g.putImageData(im, 0, 0); }).catch(() => 0); return () => { on = false; }; }, [k, rev]);
  return <canvas ref={el} width={36} height={36} aria-hidden="true" className="shrink-0 menu-art" style={{ imageRendering: 'pixelated', width: h, height: h }} />;
}
