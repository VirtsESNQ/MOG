/** Invented days for the test version. The same numbers on every start, nothing from a real journal. */
export type Bar = { m: number; o: number; h: number; l: number; c: number };
export type Phase = 'before' | 'during' | 'after';
export type Trade = { id: string; day: string; acc: string; side: 1 | -1; ct: number; in: number; out: number; entry: number; exit: number; sl: number; tp: number; how: 'Target hit' | 'Stopped out' | 'Closed by hand'; pts: number; r: number; net: number; mae: number; mfe: number; felt: Partial<Record<Phase, string>>; mistake?: string; note: string };
export type Day = { day: string; bars: Bar[]; trades: Trade[]; news: { m: number; t: string }[] };
export const OPEN = 540, END = 960, SL = 20, TP = 40, ACCS = ['Evaluation 50K', 'Personal'];
const rng = (s: number) => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const q = (x: number): number => Math.round(x * 4) / 4;
const NEWS: Record<string, { m: number; t: string }[]> = { '2026-12-01': [{ m: 600, t: 'ISM manufacturing' }], '2026-12-04': [{ m: 600, t: 'Consumer sentiment' }], '2026-12-09': [{ m: 840, t: 'Fed decision' }], '2026-12-16': [{ m: 600, t: 'Housing' }], '2026-12-23': [{ m: 600, t: 'New home sales' }] };
const pick = <T,>(r: () => number, l: T[]): T => l[Math.floor(r() * l.length)]!;
function make(day: string, i: number, start: number): Day {
  const r = rng(i * 7919 + 61), bars: Bar[] = []; let p = start, drift = 0;
  for (let m = OPEN; m < END; m++) { if ((m - OPEN) % 28 === 0) drift = (r() - .5) * 2.1; const vol = m < 570 ? 2 : 2.2 + 4.2 * Math.exp(-(m - 570) / 70) + (m > 930 ? 1.4 : 0), o = p; let h = p, l = p; for (let k = 0; k < 5; k++) { p += ((r() + r() + r()) / 1.5 - 1) * vol * 1.25 + drift / 5; h = Math.max(h, p); l = Math.min(l, p); } bars.push({ m, o: q(o), h: q(h), l: q(l), c: q(p) }); p = q(p); }
  const at = (m: number): Bar => bars[m - OPEN]!, trades: Trade[] = [], n = [3, 2, 1, 4, 2, 3, 0, 2, 3][i % 9]!; let m = 573 + Math.floor(r() * 16), prev: Trade | null = null;
  for (let k = 0; k < n && m < 900; k++) {
    const quick: boolean = !!prev && prev.net < 0 && m - prev.out < 14, side = (r() < .7 ? Math.sign(at(m).c - at(Math.max(OPEN, m - 12)).c) || 1 : r() < .5 ? 1 : -1) as 1 | -1, ct = quick ? 3 : 1 + Math.floor(r() * 2), entry = at(m).c, sl = entry - side * SL, tp = entry + side * TP; let e = m + 1, exit = 0, how: Trade['how'] = 'Closed by hand', mae = 0, mfe = 0;
    for (; e < END - 1; e++) { const b = at(e), bad = side > 0 ? entry - b.l : b.h - entry, good = side > 0 ? b.h - entry : entry - b.l; if (bad >= SL) { exit = sl; how = 'Stopped out'; mae = SL; break; } mae = Math.max(mae, bad); if (good >= TP) { exit = tp; how = 'Target hit'; mfe = TP; break; } mfe = Math.max(mfe, good); if (e - m > 55) { exit = b.c; break; } }
    exit ||= at(e).c; const pts = (exit - entry) * side, won = pts > 0, net = Math.round((pts * 2 * ct - 1.24 * ct) * 100) / 100;
    const t: Trade = { id: `${day}-${k}`, day, acc: ACCS[r() < .7 ? 0 : 1]!, side, ct, in: m, out: e, entry, exit, sl, tp, how, pts, r: pts / SL, net, mae, mfe, note: '', felt: { before: quick ? 'Angry' : pick(r, ['Calm', 'Focused', 'Confident', 'Impatient', 'Calm']), during: won ? pick(r, ['Focused', 'Calm', 'Greedy', 'Excited']) : pick(r, ['Anxious', 'Fearful', 'Stressed']), after: won ? pick(r, ['Confident', 'Excited', 'Calm']) : pick(r, ['Frustrated', 'Angry', 'Tired']) } };
    if (quick) t.mistake = 'Revenge trading'; else if (!won && r() < .5) t.mistake = pick(r, ['FOMO', 'Entering too early', 'Chasing price', 'Trading during chop']); else if (won && how === 'Closed by hand' && r() < .5) t.mistake = 'Exiting too early';
    trades.push(t); prev = t; m = e + (r() < .4 ? 6 : 18) + Math.floor(r() * 26);
  }
  return { day, bars, trades, news: NEWS[day] ?? [] };
}
export const DAYS: Day[] = (() => { const o: Day[] = []; let p = 23480; for (let d = 1, i = 0; d <= 23; d++) { const w = new Date(Date.UTC(2026, 11, d)).getUTCDay(); if (w === 0 || w === 6) continue; const x = make(`2026-12-${String(d).padStart(2, '0')}`, ++i, p); o.push(x); p = x.bars.at(-1)!.c + 12; } const l = o.at(-1)!.trades.at(-1); if (l) { l.felt = {}; delete l.mistake; } return o; })();
