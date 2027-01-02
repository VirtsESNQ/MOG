import { soft, type G } from './draw.ts';
import { fill, rr, say, shelf, tint, width, type Cv, type M } from './kit.ts';
import type { Fact } from './news.ts';
/** The locked screen of Piter, where the news of the day arrives. */
export function lock(m: M) {
  const { w: W, h: H, ink } = m, z = Math.min(W, H), wide = W > H, A = ink.accent, keep = shelf(), SOFT = '#9fb0cc';
  const glow = (g: G, x: number, y: number, r: number, col: string, a: number): void => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, tint(col, '#000000', 0, a)); q.addColorStop(1, tint(col, '#000000', 0, 0)); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); };
  const room = (): Cv => keep('room', W / 4, H / 4, g => { g.scale(.25, .25); const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, '#04060c'); q.addColorStop(.55, tint(A, '#05070d', .86)); q.addColorStop(1, '#03050a'); fill(g, W, H, q); glow(g, W * .95, H * .12, z * .9, A, .22); glow(g, W * .1, H * .78, z * .8, A, .14); });
  return {
    /** What else happened, as messages that arrive on a locked screen. at: when each one comes. */
    tell(g: G, list: Fact[], at: number[], t: number, clock: string, date: string): void {
      g.imageSmoothingEnabled = true; g.drawImage(room(), 0, 0, W, H); const e = soft(t / .5); g.globalAlpha = e; if (wide) { say(g, clock, W * .2, H * .44, z * .2, { w: 600, track: -.05 }); say(g, date, W * .2, H * .6, z * .038, { w: 500, col: SOFT, max: W * .3 }); } else { say(g, date, W / 2, H * .1, z * .042, { w: 500, col: SOFT, max: W * .86 }); say(g, clock, W / 2, H * .175, z * .22, { w: 600, track: -.05 }); } g.globalAlpha = 1;
      const cw = wide ? W * .54 : W * .9, x = wide ? W * .41 : W * .05, q = z * (wide ? .046 : .05), made = list.map(f => { const o: string[] = []; let l = ''; for (const s of f.text.split(' ')) { const n = l ? `${l} ${s}` : s; if (l && width(g, n, q, { w: 600 }) > cw - q * 2.2) { o.push(l); l = s; } else l = n; } o.push(l); return { f, ls: o, h: q * 3.3 + o.length * q * 1.22 }; });
      let y = wide ? H * .5 : H * .31; const come = made.map((_, i) => soft((t - at[i]!) / .5)), gap = z * .025; if (wide) y -= made.reduce((s, c, i) => s + (c.h + gap) * come[i]!, -gap) / 2;
      // The newest one is on top and pushes the others down.
      for (let i = made.length - 1; i >= 0; i--) { const c = made[i]!, k = come[i]!; if (k <= 0) continue; const old = come.slice(i + 1).reduce((a, b) => Math.max(a, b), 0); g.save(); g.globalAlpha = soft(k * 2 - 1) * (1 - old * .45); g.translate(x + cw / 2, y + c.h / 2 - (1 - k) * z * .12); g.scale(.92 + .08 * k - old * .03, .92 + .08 * k - old * .03); g.translate(-cw / 2, -c.h / 2); g.fillStyle = 'rgba(28,37,56,.94)'; rr(g, 0, 0, cw, c.h, z * .035); g.fill(); g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 2; g.stroke(); const s = q * .74, by = q * 1.3; g.fillStyle = A; rr(g, q * .95, by - q * .5, q, q, q * .28); g.fill(); g.fillStyle = '#fff'; if (c.f.kind === 'market' || c.f.kind === 'gamma') for (const [a, b] of [[.22, .3], [.44, .5], [.66, .7]] as const) g.fillRect(q * (.95 + a), by + q * (.3 - b * .8), q * .13, q * b * .8); else if (c.f.kind === 'you') { g.beginPath(); g.arc(q * 1.45, by, q * .2, 0, 7); g.fill(); } else for (const a of [-.22, 0, .22]) g.fillRect(q * 1.2, by + q * a - q * .05, q * (a > 0 ? .32 : .5), q * .1);
        say(g, c.f.head, q * 2.3, by, s, { al: 'left', w: 600, col: '#dfe7f7' }); say(g, c.f.src, cw - q, by, s, { al: 'right', w: 500, col: SOFT }); c.ls.forEach((l, j) => say(g, l, q, q * 2.75 + j * q * 1.22, q, { al: 'left', w: 600 })); g.restore(); y += (c.h + gap) * k; }
    },
  };
}
/** Whole beats for each fact: two at least, the rest goes to the longest texts. */
export function beatsFor(list: Fact[], beats: number): number[] { const o = list.map(() => 2); for (let n = beats - o.length * 2; n > 0; n--) { const i = list.reduce((b, f, j) => f.text.length / o[j]! > list[b]!.text.length / o[b]! ? j : b, 0); o[i]!++; } return o; }
