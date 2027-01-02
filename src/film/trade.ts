import { clamp, lerp, out, price, spread, type G, type Ink } from './draw.ts';
import { MONO, rr, say, tint, width } from './kit.ts';
import { candlesAt, hitOf, priceAt, type Run } from './recap.ts';
/** The chart of 32BITS and Piter. It comes close to the trade, keeps its prices in a column of their own, so nothing ever covers the exit, and fills the way from the entry to the price. */
export type Look = { /** Lines and words. */ ink: string; paper: string; /** How strong the candles before the entry are. */ before: number; /** Squares on paper, or light on glass. */ fill: 'light' | 'pixels'; round: number };
export const PIXEL_LOOK: Look = { ink: '#ffffff', paper: '#0c1015', before: .5, fill: 'pixels', round: .25 }, GLASS_LOOK: Look = { ink: '#ffffff', paper: '#0a0e15', before: .38, fill: 'light', round: .5 };
/** A trade shorter than this many candles is shown from closer, so its few candles are large. */
const QUICK = 7;
/** Little squares, dense at one end and thin at the other, like the candles at the start of the film. */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
function dither(g: G, x: number, y: number, w: number, h: number, s: number, col: string, top: boolean, much: number): void { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = col; g.beginPath(); for (let j = 0; j * s < h; j++) { const v = (1 - (j + .5) * s / Math.max(h, s)) * much; for (let i = 0; i * s < w; i++) if (v > (BAYER[j % 4 * 4 + i % 4]! + .5) / 16) g.rect(x + i * s, top ? y + j * s : y + h - (j + 1) * s, s + .3, s + .3); } g.fill(); g.restore(); }
type Tag = { s: string; p: number; col: string; on: boolean };
/** The prices beside the chart. Once the trade is over, the one that ended it is filled. */
export function tags(r: Run, over: boolean, c: Ink, ink: string): Tag[] {
  const hit = over ? hitOf(r) : null, L: Tag[] = [{ s: `${r.t.direction === 1 ? 'Buy' : 'Sell'} ${price(r.entry)}`, p: r.entry, col: ink, on: false }]; if (r.tp != null) L.push({ s: `TP ${hit === 'tp' ? 'hit ' : ''}${price(hit === 'tp' ? r.exit : r.tp)}`, p: r.tp, col: c.up, on: hit === 'tp' }); if (r.sl != null) L.push({ s: `SL ${hit === 'sl' ? 'hit ' : ''}${price(hit === 'sl' ? r.exit : r.sl)}`, p: r.sl, col: c.down, on: hit === 'sl' }); if (over && !hit) L.push({ s: `Exit ${price(r.exit)}`, p: r.exit, col: r.val >= 0 ? c.up : c.down, on: true });
  return L.sort((a, b) => b.p - a.p);
}
/** ts: the moment in the market. z: the size of the picture. lag: how far the scale looks back, so it glides. done: 0 to 1 once the trade is over. Gives back where the price stands. */
export function play(g: G, r: Run, ts: number, b: { x: number; y: number; w: number; h: number }, c: Ink, k: Look, o: { z: number; lag: number; done: number }): [number, number] {
  const { z } = o, q = z * .03, over = o.done > 0, full = (r.out - r.in) / r.step, held = Math.max(0, (ts - r.in) / r.step), wide = b.w > b.h * 1.3, L = tags(r, over, c, k.ink), col = z * .012 + Math.max(...['SL hit ', r.t.direction === 1 ? 'Buy ' : 'Sell '].map(s => width(g, s + price(r.entry), q, { f: MONO, w: 600, track: 0 }))) + q * 1.1, pw = b.w - col - z * .035, before = full < QUICK ? (wide ? 6 : 4) : wide ? 9 : 5, least = Math.min(wide ? 19 : 12, full + before + (full < QUICK ? 0 : wide ? 3 : 2)), show = Math.max(least, held + before), bw = pw / (show + .9), // the newest candle reaches past the price, and never under the labels
     X = (t: number): number => b.x + pw - ((ts - t) / r.step + .9) * bw, from = ts - (show + 1) * r.step;
  let lo = 0, hi = 0; for (let i = 0; i < 8; i++) { const at = Math.max(r.first + r.step, ts - i * o.lag), cs = candlesAt(r, at).filter(a => a.t >= from), P = at >= r.in - 1 ? [r.entry, r.sl ?? r.entry, r.tp ?? r.entry] : []; lo += Math.min(...cs.map(a => a.l), priceAt(r, at), ...P) / 8; hi += Math.max(...cs.map(a => a.h), priceAt(r, at), ...P) / 8; }
  lo = Math.min(lo, priceAt(r, ts)); hi = Math.max(hi, priceAt(r, ts)); const pad = Math.max((hi - lo) * .09, r.entry * 1e-5), Y = (p: number): number => b.y + b.h - (p - lo + pad) / (hi - lo + 2 * pad) * b.h, now = priceAt(r, ts), nx = X(ts), ny = Y(now), res = r.val >= 0 ? c.up : c.down, x0 = X(r.in), y0 = Y(r.entry), inn = ts >= r.in;
  g.save(); g.beginPath(); g.rect(b.x, b.y, b.w, b.h); g.clip();
  // Only a few quiet lines for the eye.
  g.fillStyle = tint(k.ink, k.paper, .9); for (let i = 1; i < 5; i++) g.fillRect(b.x, Math.round(b.y + b.h * i / 5), b.w, 2);
  if (inn) { const way = (now - r.entry) * r.t.direction, f = over ? res : way >= 0 ? c.up : c.down, y1 = Math.min(y0, ny), h = Math.abs(ny - y0), w = Math.max(0, nx - x0);
    if (k.fill === 'pixels') dither(g, x0, y1, w, h, z * .0085, tint(f, k.paper, .25), now > r.entry, .42);
    else { const l = g.createLinearGradient(0, ny, 0, y0); l.addColorStop(0, tint(f, k.paper, 0, .42)); l.addColorStop(1, tint(f, k.paper, 0, .03)); g.fillStyle = l; g.fillRect(x0, y1, w, h); }
    const e = out((ts - r.in) / Math.max(1, o.lag * 8)); for (const l of L) { const main = l.p === r.entry; g.strokeStyle = l.col; g.lineWidth = z * (main || l.on ? .0045 : .0035); g.setLineDash(main || l.on ? [] : [z * .016, z * .011]); g.beginPath(); g.moveTo(x0, Y(l.p)); g.lineTo(lerp(x0, b.x + b.w - col, e), Y(l.p)); g.stroke(); } g.setLineDash([]); }
  for (const a of candlesAt(r, ts)) { if (a.t < from) continue; const x = X(a.t + r.step / 2), up = a.c >= a.o, w = Math.max(2, bw * .7), y1 = Y(Math.max(a.o, a.c)), h = Math.max(3, Y(Math.min(a.o, a.c)) - y1), old = a.t + r.step <= r.in, f = tint(up ? c.up : c.down, k.paper, old ? 1 - k.before : 0), t = Math.max(2, w * .1); g.fillStyle = f; g.fillRect(x - t / 2, Y(a.h), t, Y(a.l) - Y(a.h)); if (k.fill === 'pixels') { g.fillStyle = tint(f, k.paper, .62); g.fillRect(x - w / 2, y1, w, h); dither(g, x - w / 2, y1, w, h, Math.max(2, Math.min(z * .006, w / 5)), f, true, 1.5); g.fillStyle = tint(f, '#ffffff', .45); g.fillRect(x - w / 2, y1, w, Math.min(h, z * .0035)); continue; } rr(g, x - w / 2, y1, w, h, Math.min(h / 2, w * .16) * k.round); g.fill(); if (w > 12 && !old) { g.fillStyle = 'rgba(255,255,255,.28)'; g.fillRect(x - w / 2 + w * .1, y1 + Math.min(h * .2, w * .12), w * .1, h - Math.min(h * .4, w * .24)); } }
  if (inn) {
    const to: [number, number] = over ? [lerp(x0, nx, out(o.done)), lerp(y0, Y(r.exit), out(o.done))] : [x0, y0]; if (over) for (const [w, a] of k.fill === 'light' ? [[.026, .22], [.008, 1]] : [[.018, 0], [.009, 1]]) { g.strokeStyle = a ? tint(res, k.paper, 0, a) : k.paper; g.lineWidth = z * w!; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(...to); g.stroke(); }
    const dot = (x: number, y: number, s: number, f: string): void => { g.fillStyle = k.paper; g.beginPath(); g.arc(x, y, s * 1.55, 0, 7); g.fill(); g.fillStyle = f; g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); }; dot(x0, y0, z * .011, over ? res : k.ink); dot(nx, ny, z * .013, over ? res : k.ink);
    const ys = spread(L.map(l => Y(l.p)), q * 1.85, b.y + q, b.y + b.h - q), a = clamp((ts - r.in) / Math.max(1, o.lag * 4)); g.globalAlpha = a; L.forEach((l, i) => { const x = b.x + b.w - col, h = q * 1.65, y = ys[i]! - h / 2; g.fillStyle = l.on ? l.col : k.paper; rr(g, x, y, col - z * .012, h, h * .5 * k.round); g.fill(); g.strokeStyle = l.col; g.lineWidth = z * .0035; g.stroke(); say(g, l.s, x + (col - z * .012) / 2, ys[i]!, q, { f: MONO, w: 600, track: 0, col: l.on ? '#0a0e14' : l.col }); }); g.globalAlpha = 1;
  } else { g.fillStyle = k.ink; g.beginPath(); g.arc(nx, ny, z * .011, 0, 7); g.fill(); }
  g.restore(); return [nx, ny];
}
