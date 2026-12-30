import type { Bar } from './types.ts';
import { lower } from './bars.ts';
import { MIN, NY, addDays, isoWeek, prevTradingDay, rthClose, zoned } from './time.ts';
export type HL = { h: number; l: number; o: number; c: number; ht: number; lt: number; n: number; from: number; to: number };
export function hl(b: Bar[], from: number, to: number): HL | null { const i = lower(b, from), j = lower(b, to); if (j <= i) return null; const a = b[i]!, r: HL = { h: a.h, l: a.l, o: a.o, c: b[j - 1]!.c, ht: a.t, lt: a.t, n: j - i, from, to }; for (let k = i; k < j; k++) { const x = b[k]!; if (x.h > r.h) { r.h = x.h; r.ht = x.t; } if (x.l < r.l) { r.l = x.l; r.lt = x.t; } } return r; }
/** The overnight session runs from 18:00 on the calendar day before. Monday therefore opens on Sunday evening. */
export const overnight = (b: Bar[], day: string, s = '18:00', e = '09:30'): HL | null => hl(b, zoned(s > e ? addDays(day, -1) : day, s, NY), zoned(day, e, NY));
export const rth = (b: Bar[], day: string): HL | null => hl(b, zoned(day, '09:30', NY), zoned(day, rthClose(day), NY));
export const eth = (b: Bar[], day: string): HL | null => hl(b, zoned(addDays(day, -1), '18:00', NY), zoned(day, '17:00', NY));
/** The previous valid regular session. Null when its data is absent: an older session is never substituted. */
export const previous = (b: Bar[], day: string, mode = 'rth'): (HL & { day: string }) | null => { const p = prevTradingDay(day), x = mode === 'eth' ? eth(b, p) : rth(b, p); return x && { ...x, day: p }; };
export const openingRange = (b: Bar[], day: string, mins = 5): (HL & { complete: boolean }) | null => { const f = zoned(day, '09:30', NY), x = hl(b, f, f + mins * MIN); return x && { ...x, complete: x.n >= mins || (b.at(-1)?.t ?? 0) >= f + mins * MIN }; };
export function week(b: Bar[], day: string): HL | null { const w = isoWeek(day); return hl(b, zoned(addDays(w, -8), '18:00', NY), zoned(addDays(w, -3), '17:00', NY)); }
export function month(b: Bar[], day: string): HL | null { const f = day.slice(0, 7) + '-01', p = addDays(f, -1).slice(0, 7) + '-01'; const x = hl(b, zoned(addDays(p, -1), '18:00', NY), zoned(addDays(f, -1), '18:00', NY)); return x && b[0]!.t <= zoned(addDays(p, 3), '18:00', NY) ? x : null; }
export type PivotType = 'traditional' | 'classic' | 'fibonacci' | 'camarilla' | 'woodie' | 'demark';
export function pivots(o: number, h: number, l: number, c: number, type: PivotType = 'traditional', open = c): Record<string, number> {
  const p = (h + l + c) / 3, d = h - l;
  switch (type) {
    case 'traditional': return { P: p, R1: 2 * p - l, S1: 2 * p - h, R2: p + d, S2: p - d, R3: 2 * p + h - 2 * l, S3: 2 * p - 2 * h + l, R4: 3 * p + h - 3 * l, S4: 3 * p - 3 * h + l, R5: 4 * p + h - 4 * l, S5: 4 * p - 4 * h + l };
    case 'classic': return { P: p, R1: 2 * p - l, S1: 2 * p - h, R2: p + d, S2: p - d, R3: p + 2 * d, S3: p - 2 * d, R4: p + 3 * d, S4: p - 3 * d };
    case 'fibonacci': return { P: p, R1: p + .382 * d, S1: p - .382 * d, R2: p + .618 * d, S2: p - .618 * d, R3: p + d, S3: p - d };
    case 'camarilla': return { P: p, R1: c + 1.1 * d / 12, S1: c - 1.1 * d / 12, R2: c + 1.1 * d / 6, S2: c - 1.1 * d / 6, R3: c + 1.1 * d / 4, S3: c - 1.1 * d / 4, R4: c + 1.1 * d / 2, S4: c - 1.1 * d / 2, R5: h / l * c, S5: c - (h / l * c - c) };
    case 'woodie': { const w = (h + l + 2 * open) / 4, r3 = h + 2 * (w - l), s3 = l - 2 * (h - w); return { P: w, R1: 2 * w - l, S1: 2 * w - h, R2: w + d, S2: w - d, R3: r3, S3: s3, R4: r3 + d, S4: s3 - d }; }
    case 'demark': { const x = o === c ? h + l + 2 * c : c > o ? 2 * h + l + c : 2 * l + h + c; return { P: x / 4, R1: x / 2 - l, S1: x / 2 - h }; }
  }
}
