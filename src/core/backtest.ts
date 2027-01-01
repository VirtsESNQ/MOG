/** Manual backtests: one row per test trade, measured in R. Nothing in here ever mixes with real trades. */
export type Side = 'long' | 'short' | '';
export type Row = { day: string; time: string; side: Side; r: number | null; tag: string; note: string; /** Columns the user added. */ x?: Record<string, string> };
export const KEYS = ['day', 'time', 'side', 'r', 'tag', 'note'] as const;
export type Stats = { n: number; wins: number; losses: number; even: number; win: number | null; avg: number | null; total: number; pf: number | null; avgWin: number | null; avgLoss: number | null; /** Deepest fall from a high, in R. */ dd: number; streak: number; curve: number[]; /** Where the true average most likely is (95%). */ lo: number | null; hi: number | null };
const mean = (a: number[]): number | null => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
/** Two-sided 95% values of Student's t. Above 30 the change is small. */
const T = [12.71, 4.3, 3.18, 2.78, 2.57, 2.45, 2.36, 2.31, 2.26, 2.23, 2.2, 2.18, 2.16, 2.14, 2.13, 2.12, 2.11, 2.1, 2.09, 2.09, 2.08, 2.07, 2.07, 2.06, 2.06, 2.06, 2.05, 2.05, 2.05, 2.04];
export function stats(rows: { r: number | null }[]): Stats {
  const v = rows.flatMap(x => x.r == null ? [] : [x.r]), w = v.filter(x => x > 0), l = v.filter(x => x < 0), n = v.length, avg = mean(v), curve = [0]; let top = 0, dd = 0, run = 0, streak = 0;
  for (const x of v) { const e = curve.at(-1)! + x; curve.push(e); top = Math.max(top, e); dd = Math.max(dd, top - e); run = x < 0 ? run + 1 : 0; streak = Math.max(streak, run); }
  const loss = -l.reduce((a, b) => a + b, 0), won = w.reduce((a, b) => a + b, 0), se = n > 4 ? Math.sqrt(v.reduce((a, x) => a + (x - avg!) ** 2, 0) / (n - 1) / n) * (T[n - 2] ?? 1.96) : null;
  return { n, wins: w.length, losses: l.length, even: n - w.length - l.length, win: w.length + l.length ? w.length / (w.length + l.length) : null, avg, total: curve.at(-1)!, pf: loss ? won / loss : null, avgWin: mean(w), avgLoss: mean(l), dd, streak, curve, lo: se == null ? null : avg! - se, hi: se == null ? null : avg! + se };
}
/** One sentence on how far the numbers can be trusted. */
export const trust = (s: Stats): string => s.n < 5 ? 'Write down at least 30 trades before you trust this.' : s.n < 30 ? `${s.n} trades are few. Luck can still make this look better or worse.` : s.lo! > 0 ? 'The average stays above zero even in the careful case.' : s.hi! < 0 ? 'This loses, even in the kind case.' : 'The average could still be zero. Test more trades.';
export function groups(rows: Row[], of: (r: Row) => string): { k: string; s: Stats }[] { const m = new Map<string, Row[]>(); for (const r of rows) { const k = of(r); if (k && r.r != null) (m.get(k) ?? m.set(k, []).get(k)!).push(r); } return [...m].map(([k, l]) => ({ k, s: stats(l) })).sort((a, b) => a.k < b.k ? -1 : 1); }

const two = (x: string | number): string => String(x).padStart(2, '0');
/** Dates as people write them. With dots the day comes first, with slashes the month, unless that is impossible. */
export function readDay(s: string): string | null {
  const t = s.trim(); let m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/), y = '', mo = 0, d = 0;
  if (m) [y, mo, d] = [m[1]!, +m[2]!, +m[3]!]; else { m = t.match(/^(\d{1,2})([-/.])(\d{1,2})\2(\d{2,4})/); if (!m) return null; y = m[4]!.length === 2 ? '20' + m[4] : m[4]!; const a = +m[1]!, b = +m[3]!; [d, mo] = m[2] === '/' && a <= 12 ? [b, a] : b > 12 ? [b, a] : [a, b]; }
  if (y.length !== 4 || mo < 1 || mo > 12 || d < 1 || d > new Date(Date.UTC(+y, mo, 0)).getUTCDate()) return null; return `${y}-${two(mo)}-${two(d)}`;
}
export function readTime(s: string): string | null { const m = s.trim().match(/^(?:.*\s)?(\d{1,2}):(\d{2})(?::\d{2})?\s*([ap]m)?$/i); if (!m) return null; let h = +m[1]!; if (m[3]) h = h % 12 + (/p/i.test(m[3]) ? 12 : 0); return h < 24 && +m[2]! < 60 ? `${two(h)}:${m[2]}` : null; }
export const readSide = (s: string): Side | null => /^(l|long|buy|b|up|kauf)$/i.test(s.trim()) ? 'long' : /^(s|short|sell|down|verkauf)$/i.test(s.trim()) ? 'short' : null;
/** 2, 2R, +1.5, 1,5 or −1. */
export function readR(s: string): number | null { const t = s.trim().replace(/−/g, '-').replace(/\s*r$/i, '').replace(/^\+/, ''); if (!/^-?\d{1,5}([.,]\d+)?$/.test(t)) return null; return +t.replace(',', '.'); }
/** Win, loss and break even in words. `rr` is what a winner of this test usually brings. */
export const readResult = (s: string, rr: number): number | null => { const t = s.trim(); return /^(w|win|won|tp|gewinn|✅|yes)$/i.test(t) ? rr : /^(l|loss|lost|sl|verlust|❌|no)$/i.test(t) ? -1 : /^(b|be|even|break ?even)$/i.test(t) ? 0 : readR(t); };

function cells(text: string): string[][] {
  const head = text.split('\n', 1)[0] ?? '', sep = head.includes('\t') ? '\t' : head.split(';').length > head.split(',').length ? ';' : ',', out: string[][] = []; let row: string[] = [], c = '', q = false;
  for (let i = 0; i < text.length; i++) { const x = text[i]!; if (q) { if (x === '"') { if (text[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += x; } else if (x === '"' && !c) q = true; else if (x === sep) { row.push(c); c = ''; } else if (x === '\n' || x === '\r') { if (x === '\r' && text[i + 1] === '\n') i++; row.push(c); out.push(row); row = []; c = ''; } else c += x; }
  row.push(c); out.push(row); return out.map(r => r.map(x => x.trim())).filter(r => r.some(Boolean));
}
type Col = (typeof KEYS)[number] | 'result' | `x:${string}` | null;
const NAMES: [RegExp, Col][] = [[/^(date|day|datum|tag)$/i, 'day'], [/^(time|zeit|uhrzeit|entry time)$/i, 'time'], [/^(side|direction|richtung|long\/short|l\/s|type|bias)$/i, 'side'], [/^(r|rr|r[- ]?multiple|pnl ?\(?r\)?|result ?\(?r\)?|profit ?\(?r\)?)$/i, 'r'], [/^(result|outcome|win\/loss|w\/l|ergebnis)$/i, 'result'], [/^(tag|tags|setup|model|strategy|pattern)$/i, 'tag'], [/^(note|notes|comment|comments|notiz|notizen|kommentar)$/i, 'note'], [/^(#|no|nr|trade|id)\.?$/i, null]];
/** Reads rows copied from Google Sheets, Excel or a CSV file. Columns it does not know become columns of this test. */
export function readTable(text: string, rr: number): { rows: Row[]; cols: string[]; /** Lines without a readable result. */ open: number } {
  const t = cells(text.replace(/^\uFEFF/, '')); if (!t.length) return { rows: [], cols: [], open: 0 };
  const name = (s: string): Col | undefined => NAMES.find(n => n[0].test(s))?.[1], known = t[0]!.filter(s => s && name(s) !== undefined).length, has = known > 0 && !t[0]!.some(s => readDay(s) || readR(s) != null), body = has ? t.slice(1) : t, wide = Math.max(...t.map(r => r.length)); let map: Col[];
  if (has) { map = Array.from({ length: wide }, (_, i) => { const h = t[0]![i] ?? ''; const k = name(h); return k === undefined ? h ? `x:${h.slice(0, 30)}` as Col : null : k; }); }
  else { const used = new Set<Col>(); map = Array.from({ length: wide }, (_, i) => { const v = body.map(r => r[i] ?? '').filter(Boolean), all = (f: (s: string) => unknown): boolean => v.length > 0 && v.every(s => f(s) != null); const k: Col = !v.length ? null : all(readDay) ? 'day' : all(readTime) ? 'time' : all(readSide) && v.some(s => !/^[bl]$/i.test(s)) ? 'side' : all(s => readResult(s, rr)) ? v.every(s => readR(s) != null) ? 'r' : 'result' : 'note'; if (used.has(k)) { const e: Col = k === 'note' && !used.has('tag') ? 'tag' : null; if (e) used.add(e); return e; } used.add(k); return k; }); }
  let open = 0, last = ''; const rows = body.map(c => { const o: Row = { day: '', time: '', side: '', r: null, tag: '', note: '' }; let res: number | null = null;
    map.forEach((k, i) => { const s = c[i] ?? ''; if (!k || !s) return; if (k === 'day') { o.day = readDay(s) ?? ''; o.time ||= /\d:\d\d/.test(s) ? readTime(s) ?? '' : ''; } else if (k === 'time') o.time = readTime(s) ?? ''; else if (k === 'side') o.side = readSide(s) ?? ''; else if (k === 'r') o.r = readR(s) ?? readResult(s, rr); else if (k === 'result') res = readResult(s, rr); else if (k === 'tag' || k === 'note') o[k] = s; else (o.x ??= {})[k.slice(2)] = s; });
    o.r ??= res; /* Some write the size of the loss without a minus. */ if (o.r != null && res != null && res < 0 && o.r > 0) o.r = -o.r; if (o.r == null) open++; if (!o.day && has) o.day = last; last = o.day; return o; });
  return { rows, cols: [...new Set(map.flatMap(k => k?.startsWith('x:') ? [k.slice(2)] : []))], open };
}
