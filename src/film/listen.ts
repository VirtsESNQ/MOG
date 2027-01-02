import { B, type Film } from './cut.ts';
/** Listens to a song the way a tapping foot does, with plain arithmetic: how loud each moment is, where something new sets in, which even spacing fits those moments best, and where the song is at its fullest. Nothing here is learned and nothing leaves the device. */
export type Heard = { /** Beats of the whole song in seconds. */ beats: number[]; /** Which of every four beats starts a bar. */ down: number; /** How full each beat sounds, 0 to 1. */ full: number[]; /** Beats at which the best parts begin, the best one first. */ peaks: number[]; bpm: number; dur: number };
const HOP = 128, WIN = 512, BANDS = 24, SLOW = 84, FAST = 168;
const mean = (a: ArrayLike<number>, i = 0, j = a.length): number => { let s = 0; const x = Math.max(0, i), y = Math.min(a.length, j); for (let k = x; k < y; k++) s += a[k]!; return y > x ? s / (y - x) : 0; };
const even = (a: number[]): number[] => { const m = mean(a), d = Math.sqrt(mean(a.map(x => (x - m) ** 2))) || 1; return a.map(x => (x - m) / d); };
/** Strength of a short stretch in 24 bands of pitch. */
function bands(sr: number): (x: Float32Array, at: number, to: Float32Array) => void {
  const n = WIN, cs = new Float32Array(n / 2), sn = new Float32Array(n / 2), win = new Float32Array(n), re = new Float32Array(n), im = new Float32Array(n), rev = new Uint16Array(n), of = new Int8Array(n / 2); for (let i = 0; i < n / 2; i++) { cs[i] = Math.cos(2 * Math.PI * i / n); sn[i] = -Math.sin(2 * Math.PI * i / n); } for (let i = 0; i < n; i++) { win[i] = .5 - .5 * Math.cos(2 * Math.PI * i / n); let r = 0; for (let b = 1, v = i; b < n; b <<= 1, v >>= 1) r = r << 1 | v & 1; rev[i] = r; }
  const lo = Math.log(50), hi = Math.log(sr / 2); for (let i = 0; i < n / 2; i++) { const f = i * sr / n; of[i] = i < 1 ? -1 : Math.min(BANDS - 1, Math.max(0, Math.floor((Math.log(f) - lo) / (hi - lo) * BANDS))); }
  return (x, at, to) => { for (let i = 0; i < n; i++) { re[rev[i]!] = (x[at + i] ?? 0) * win[i]!; im[i] = 0; } for (let s = 2; s <= n; s <<= 1) { const h = s >> 1, q = n / s; for (let i = 0; i < n; i += s) for (let j = 0; j < h; j++) { const a = i + j, b = a + h, c = cs[j * q]!, d = sn[j * q]!, r = re[b]! * c - im[b]! * d, m = re[b]! * d + im[b]! * c; re[b] = re[a]! - r; im[b] = im[a]! - m; re[a]! += r; im[a]! += m; } } to.fill(0); for (let i = 1; i < n / 2; i++) to[of[i]!]! += re[i]! ** 2 + im[i]! ** 2; };
}
/** Where in a stretch a sound has to begin to be noticed most. Measured with clicks. */
const LAG = .7;
export async function listen(ch: Float32Array[], rate: number, pause: () => Promise<void> = async () => {}): Promise<Heard | null> {
  // One channel at about 12 000 values a second is enough to hear a beat.
  const D = Math.max(1, Math.round(rate / 12000)), sr = rate / D, len = Math.floor((ch[0]?.length ?? 0) / D), x = new Float32Array(len), dur = len / sr, N = Math.floor((len - WIN) / HOP); if (dur < 8) return null;
  for (let i = 0; i < len; i++) { let s = 0; for (const c of ch) for (let k = 0; k < D; k++) s += c[i * D + k]!; x[i] = s / D / ch.length; } let top = 0; for (const v of x) top = Math.max(top, Math.abs(v)); if (top < 1e-4) return null; for (let i = 0; i < len; i++) x[i]! /= top; await pause();
  const at = bands(sr), now = new Float32Array(BANDS), was = new Float32Array(BANDS), on = new Float32Array(N), low = new Float32Array(N), loud = new Float32Array(N), bass = new Float32Array(N), fps = sr / HOP;
  for (let i = 0; i < N; i++) { at(x, i * HOP, now); let e = 0, up = 0, lu = 0; for (let b = 0; b < BANDS; b++) { e += now[b]!; const v = Math.log1p(now[b]! * 20), d = Math.max(0, v - was[b]!); up += d; if (b < 6) lu += d; was[b] = v; } if (i) { on[i] = up; low[i] = lu; } loud[i] = Math.log(1e-3 + e); bass[i] = Math.log(1e-3 + now[0]! + now[1]! + now[2]! + now[3]!); if (i % 2500 === 0) await pause(); }
  // Only what stands out from its surroundings counts as an onset.
  const w = Math.round(fps * .4), O = new Float32Array(N), sums = new Float64Array(N + 1); for (let i = 0; i < N; i++) sums[i + 1] = sums[i]! + on[i]!; for (let i = 0; i < N; i++) { const a = Math.max(0, i - w), b = Math.min(N, i + w); O[i] = Math.max(0, on[i]! - (sums[b]! - sums[a]!) / (b - a)); } const O2 = O.map((v, i) => .25 * (O[i - 1] ?? 0) + .5 * v + .25 * (O[i + 1] ?? 0)), get = (t: number): number => { const i = Math.floor(t), f = t - i; return (O2[i] ?? 0) * (1 - f) + (O2[i + 1] ?? 0) * f; };
  // Tempo: the spacing at which the song resembles itself, also two and four beats later.
  const L = Math.ceil(fps * 4) + 3, ac = new Float32Array(L); for (let l = 1; l < L; l++) { let s = 0; for (let i = l; i < N; i++) s += O2[i]! * O2[i - l]!; ac[l] = s / (N - l); if (l % 60 === 0) await pause(); } const A = (l: number): number => { const i = Math.floor(l), f = l - i; return ac[i]! * (1 - f) + (ac[i + 1] ?? 0) * f; };
  let tau = 0, best = -1; for (let bpm = 60; bpm < 220; bpm += .1) { const l = fps * 60 / bpm, s = (A(l) + .6 * A(2 * l) + .6 * A(4 * l)) * Math.exp(-.5 * (Math.log2(bpm / 120) / 1.4) ** 2); if (s > best) { best = s; tau = l; } } if (!(best > 0)) return null;
  // An even grid first. Most produced songs keep it from the first to the last beat.
  const fit = (t0: number, t1: number, dt: number, dp: number, p0 = 0, p1 = 1): [number, number, number] => { let r: [number, number, number] = [t0, 0, -1]; for (let t = t0; t <= t1; t += dt) for (let p = p0 * t; p < p1 * t; p += dp) { let s = 0, n = 0; for (let y = p; y < N; y += t) { s += get(y); n++; } if (s / n > r[2]) r = [t, p, s / n]; } return r; };
  const cycles = N / tau, step = .5 / cycles; let g: [number, number, number] = [tau, 0, -1]; for (let k = -40; k <= 40; k++) { const t = tau * (1 + k * .0005); for (let c = -1; c <= 1; c++) { const r = fit(t + c * step, t + c * step, 1, 1.5); if (r[2] > g[2]) g = r; } if (k % 4 === 0) await pause(); } for (let z = step, k = 0; k < 4; k++, z /= 3) { const p = g[1] / g[0], r = fit(g[0] - z, g[0] + z, z / 3, .2, p - 2 / g[0], p + 2 / g[0]); if (r[2] >= g[2]) g = r; }
  // Then beat after beat, for songs that were played by hand and breathe.
  const sc = new Float32Array(N), from = new Int32Array(N).fill(-1), t2 = g[0], norm = mean(O2) || 1; for (let i = 0; i < N; i++) { let b = 0, q = -1; for (let j = Math.round(i - t2 * 1.6); j <= i - t2 * .6; j++) { if (j < 0) continue; const v = sc[j]! - 60 * Math.log((i - j) / t2) ** 2; if (v > b) { b = v; q = j; } } sc[i] = b + O2[i]! / norm; from[i] = q; }
  let e = N - 1; for (let i = Math.max(0, Math.floor(N - t2 * 1.5)); i < N; i++) if (sc[i]! > sc[e]!) e = i; const hand: number[] = []; for (let i = e; i >= 0; i = from[i]!) hand.unshift(i);
  let raw: number[]; if (g[2] >= .8 * mean(hand.map(get))) { raw = []; for (let y = ((g[1] % g[0]) + g[0]) % g[0]; y < N; y += g[0]) raw.push(y); } else raw = hand.map((_, i) => { const a = Math.max(0, i - 6), b = Math.min(hand.length - 1, i + 6), n = b - a + 1, mx = (a + b) / 2, my = mean(hand, a, b + 1); let u = 0, v = 0; for (let k = a; k <= b; k++) { u += (k - mx) * (hand[k]! - my); v += (k - mx) ** 2; } return n > 2 ? my + u / v * (i - mx) : hand[i]!; });
  const near = (a: Float32Array, y: number): number => Math.max(a[Math.round(y) - 1] ?? 0, a[Math.round(y)] ?? 0, a[Math.round(y) + 1] ?? 0);
  // Bars: the one has the heaviest bass, and new sections begin on it.
  const bars = (): { sum: number[]; jump: number[]; down: number } => {
    const span = (a: Float32Array): number[] => raw.map((y, i) => mean(a, Math.round(y), Math.max(Math.round(y) + 1, Math.round(raw[i + 1] ?? y + t2)))), l1 = even(span(loud)), b1 = even(span(bass)), o1 = even(span(on)), sum = l1.map((v, i) => Math.max(-3, v) + .7 * Math.max(-3, b1[i]!) + .5 * o1[i]!), jump = sum.map((_, i) => i < 4 ? 0 : mean(sum, i, i + 8) - mean(sum, i - 8, i)), lows = even(raw.map(y => near(low, y))), leap = even(jump.map(Math.abs));
    let down = 0, dv = -1e9; for (let p = 0; p < 4; p++) { let s = 0, n = 0; for (let i = p; i < raw.length; i += 4) { s += lows[i]! + 1.5 * (Math.max(0, leap[i]! - 1) ** 2); n++; } if (s / n > dv) { dv = s / n; down = p; } } return { sum, jump, down };
  };
  // Too slow or too fast to cut to: every half beat counts, or only every second one, starting with the bar.
  // A slow count can sit on the clap instead of the kick, so it is checked against the half beats as well.
  if (raw.length < 16) return null; const pace = 60 * fps / (raw.at(-1)! - raw[0]!) * (raw.length - 1), half = (): void => { raw = raw.flatMap((y, i) => i + 1 < raw.length ? [y, (y + raw[i + 1]!) / 2] : [y]); }, thin = (): void => { const { down } = bars(); raw = raw.filter((_, i) => (i - down) % 2 === 0); }; if (pace >= FAST) thin(); else if (pace < SLOW) half(); else if (pace < 105) { half(); thin(); }
  if (raw.length < 16) return null; const { sum, jump, down } = bars(), M = raw.length;
  // The best part: full for a long while, and it comes in with a step up.
  const cand: [number, number][] = []; for (let i = down; i < M - 8; i += 4) cand.push([i, mean(sum, i, i + 32) + .55 * jump[i]! - (i < 12 ? .8 : 0) - Math.max(0, 72 - (M - i)) * .02]); cand.sort((a, b) => b[1] - a[1]); const peaks: number[] = []; for (const [i] of cand) if (peaks.length < 5 && peaks.every(p => Math.abs(p - i) >= 24)) peaks.push(i);
  const mn = Math.min(...sum), mxx = Math.max(...sum), lag = (WIN * LAG) / sr; return { beats: raw.map(y => Math.max(0, y / fps + lag)), down, full: sum.map(v => (v - mn) / (mxx - mn || 1)), peaks, bpm: 60 * fps / (raw.at(-1)! - raw[0]!) * (M - 1), dur };
}
/** What the film needs to follow a song: when each of its beats falls, and which piece of the song is played. */
export type Cue = { /** Song second at which the film begins. Below zero the song comes in later. */ from: number; loop: [number, number] | null; /** Film second of every beat. */ at: number[]; peak: number };
/** Lays the film over the song so that its first loud scene, `lead` beats in, meets the beat `peak`. A song that is too short goes round in whole bars. */
export function cue(h: Heard, lead: number, total: number, peak = h.peaks[0] ?? h.down): Cue {
  const b = h.beats, M = b.length, mid = (b[M - 1]! - b[0]!) / (M - 1), time = (i: number): number => i < 0 ? b[0]! + i * mid : i >= M ? b[M - 1]! + (i - M + 1) * mid : b[i]!, first = peak - lead, last = M - 1 - (((M - 1 - h.down) % 4) + 4) % 4, back = Math.min(peak, last - 4 * Math.max(1, Math.floor((last - peak) / 4))), round = first + total > last && last > 4, start = round ? Math.max(h.down, back) : 0;
  const at = [0]; let i = first; for (let k = 0; k < total; k++) { at.push(at[k]! + time(i + 1) - time(i)); i++; if (round && i >= last) i = start; } return { from: time(first), loop: round ? [time(start), time(last)] : null, at, peak };
}
/** The same film, played to the beats of the song instead of its own. */
export function follow(f: Film, c: Cue): Film {
  const B = f.beat, n = c.at.length - 1, out = (t: number): number => { const k = Math.max(0, Math.min(n - 1, Math.floor(t / B + 1e-9))), a = c.at[k]!; return a + (c.at[k + 1]! - a) * (t / B - k); }, inn = (t: number): number => { let a = 0, z = n; while (z - a > 1) { const m = (a + z) >> 1; if (c.at[m]! <= t) a = m; else z = m; } return (a + (t - c.at[a]!) / (c.at[a + 1]! - c.at[a]!)) * B; };
  return { ...f, dur: out(f.dur), ev: f.ev.map(e => ({ ...e, t: out(e.t), v: e.k === 'rise' && e.v ? out(e.t + e.v) - out(e.t) : e.v })), full: f.full.map(([a, b]) => [out(a), out(b)]), draw: (g, t) => f.draw(g, inn(t)) };
}
/** Every second beat, for a film with a slow pulse over a fast song. */
export const calmer = (h: Heard): Heard => { const on = (_: unknown, i: number): boolean => i >= h.down && (i - h.down) % 2 === 0; return { ...h, beats: h.beats.filter(on), full: h.full.filter(on), down: 0, peaks: h.peaks.map(p => Math.max(0, Math.round((p - h.down) / 2))), bpm: h.bpm / 2 }; };
