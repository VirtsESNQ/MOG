/** Quiet interface sounds, synthesised locally. Short damped modes and filtered ticks, no samples, no looping audio. */
let ctx: AudioContext | null = null, out: GainNode, on = true, vol = .35, last = 0, unlocked = false;
export const soundConfig = (e: boolean, v: number): void => { on = e; vol = v; if (ctx) out.gain.setTargetAtTime(e ? v * .5 : 0, ctx.currentTime, .02); };
function init(): AudioContext { if (!ctx) { ctx = new AudioContext(); const l = ctx.createDynamicsCompressor(); l.threshold.value = -14; l.ratio.value = 8; out = ctx.createGain(); out.gain.value = vol * .5; out.connect(l).connect(ctx.destination); } return ctx; }
addEventListener('pointerdown', () => { unlocked = true; if (ctx?.state === 'suspended') void ctx.resume(); }, { passive: true }); addEventListener('keydown', () => { unlocked = true; });
document.addEventListener('visibilitychange', () => { if (document.hidden) void ctx?.suspend(); });
const vary = (x: number, p: number): number => x * (1 + (Math.random() * 2 - 1) * p);
function mode(c: AudioContext, t: number, f: number, g: number, d: number): void { const o = c.createOscillator(), a = c.createGain(); o.frequency.value = f; a.gain.setValueAtTime(0, t); a.gain.linearRampToValueAtTime(g, t + .002); a.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(a).connect(out); o.start(t); o.stop(t + d + .02); }
function tick(c: AudioContext, t: number, f: number, g: number, d: number): void { const n = Math.ceil(c.sampleRate * d), b = c.createBuffer(1, n, c.sampleRate), x = b.getChannelData(0); for (let i = 0; i < n; i++) x[i] = (Math.random() * 2 - 1) * Math.exp(-6 * i / n); const s = c.createBufferSource(), q = c.createBiquadFilter(), a = c.createGain(); s.buffer = b; q.type = 'bandpass'; q.frequency.value = f; q.Q.value = 1.4; a.gain.value = g; s.connect(q).connect(a).connect(out); s.start(t); }
/** The shared output for longer sounds, as those of the 3D mode. Null while sound is off or nothing has been pressed yet. */
export const audio = (): { ctx: AudioContext; out: AudioNode } | null => { if (!on || !unlocked || vol <= 0) return null; const c = init(); if (c.state === 'suspended' && !document.hidden) void c.resume(); return { ctx: c, out }; };
export type Sound = 'tap' | 'toggle' | 'confirm' | 'error' | 'open' | 'step';
export function play(k: Sound): void {
  if (!on || !unlocked || vol <= 0) return; const now = performance.now(); if (now - last < (k === 'step' ? 70 : 40)) return; last = now; const c = init(); if (c.state === 'suspended') void c.resume(); const t = c.currentTime + .004;
  if (k === 'tap') { tick(c, t, vary(2600, .06), .22, .018); mode(c, t, vary(310, .03), .1, .05); } else if (k === 'step') tick(c, t, vary(3400, .05), .1, .01); else if (k === 'toggle') { tick(c, t, vary(2100, .04), .2, .014); tick(c, t + .034, vary(3000, .04), .14, .012); } else if (k === 'open') { tick(c, t, 1300, .1, .05); mode(c, t, vary(220, .02), .1, .12); }
  else if (k === 'confirm') { mode(c, t, 392, .13, .2); mode(c, t, 1082, .025, .09); mode(c, t + .07, 587, .12, .3); mode(c, t + .07, 1620, .02, .1); } else { mode(c, t, 174, .22, .22); mode(c, t, 262, .07, .14); tick(c, t, 700, .12, .03); }
}
