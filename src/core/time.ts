export const NY = 'America/New_York';
export const DAY = 86_400_000, MIN = 60_000;
const fmts = new Map<string, Intl.DateTimeFormat>(), offs = new Map<string, number>();
/** Zone offset in ms at an instant. Cached per 15 minutes: every IANA transition lands on such a boundary. */
export function offset(ts: number, tz: string): number {
  const q = Math.floor(ts / 900_000), k = tz + q; let o = offs.get(k); if (o !== undefined) return o;
  let f = fmts.get(tz); if (!f) fmts.set(tz, f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }));
  const at = q * 900_000, p: Record<string, number> = {}; for (const x of f.formatToParts(at)) p[x.type] = +x.value;
  o = Date.UTC(p.year!, p.month! - 1, p.day, p.hour, p.minute, p.second) - at; if (offs.size > 200_000) offs.clear(); offs.set(k, o); return o;
}
export const local = (ts: number, tz: string): number => ts + offset(ts, tz);
export const dayOf = (ts: number, tz: string): string => new Date(local(ts, tz)).toISOString().slice(0, 10);
export const minuteOf = (ts: number, tz = NY): number => Math.floor((((local(ts, tz) % DAY) + DAY) % DAY) / MIN);
export const hhmm = (ts: number, tz: string, sec = false): string => new Date(local(ts, tz)).toISOString().slice(11, sec ? 19 : 16);
export const stamp = (ts: number, tz: string): string => dayOf(ts, tz) + ' ' + hhmm(ts, tz, true);
export const toMin = (s: string): number => +s.slice(0, 2) * 60 + +s.slice(3, 5);
/** Wall clock in a zone to UTC. Repeated autumn times resolve to the first occurrence, skipped spring times move forward. */
export function zoned(day: string, time: string, tz: string): number {
  const [h = '0', m = '0', s = '0'] = time.split(':'); const w = Date.parse(day + 'T00:00:00Z') + (+h * 3600 + +m * 60) * 1000 + Math.round(+s * 1000);
  const a = w - offset(w - 12 * 3_600_000, tz), b = w - offset(w + 12 * 3_600_000, tz);
  if (local(a, tz) === w) return a; if (local(b, tz) === w) return b; return a;
}
export const addDays = (d: string, n: number): string => new Date(Date.parse(d + 'T00:00:00Z') + n * DAY).toISOString().slice(0, 10);
export const dow = (d: string): number => new Date(d + 'T00:00:00Z').getUTCDay();
/** Futures trading date: the session opening 18:00 New York belongs to the next day. */
export const tradingDate = (ts: number, asset = 'future'): string => { const d = asset === 'future' ? dayOf(ts + 6 * 3_600_000, NY) : dayOf(ts, asset === 'crypto' ? 'UTC' : NY); const w = dow(d); return asset === 'future' && w === 6 ? addDays(d, 2) : asset === 'future' && w === 0 ? addDays(d, 1) : d; };
const nth = (y: number, m: number, wd: number, n: number): string => { const f = new Date(Date.UTC(y, m, 1)).getUTCDay(); return new Date(Date.UTC(y, m, 1 + ((wd - f + 7) % 7) + (n - 1) * 7)).toISOString().slice(0, 10); };
const lastMon = (y: number, m: number): string => { const l = new Date(Date.UTC(y, m + 1, 0)); return new Date(l.getTime() - ((l.getUTCDay() + 6) % 7) * DAY).toISOString().slice(0, 10); };
const easter = (y: number): string => { const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114; return new Date(Date.UTC(y, Math.floor(n / 31) - 1, (n % 31) + 1)).toISOString().slice(0, 10); };
const obs = (d: string): string => dow(d) === 6 ? addDays(d, -1) : dow(d) === 0 ? addDays(d, 1) : d;
const hol = new Map<number, Map<string, string>>();
/** US cash equity holidays by rule. Special closures can be added in Data Center. */
export function holidays(y: number): Map<string, string> {
  let m = hol.get(y); if (m) return m; m = new Map();
  if (dow(`${y}-01-01`) !== 6) m.set(obs(`${y}-01-01`), "New Year's Day");
  m.set(nth(y, 0, 1, 3), 'Martin Luther King Jr. Day').set(nth(y, 1, 1, 3), "Presidents' Day").set(addDays(easter(y), -2), 'Good Friday').set(lastMon(y, 4), 'Memorial Day');
  if (y >= 2022) m.set(obs(`${y}-06-19`), 'Juneteenth');
  m.set(obs(`${y}-07-04`), 'Independence Day').set(nth(y, 8, 1, 1), 'Labor Day').set(nth(y, 10, 4, 4), 'Thanksgiving').set(obs(`${y}-12-25`), 'Christmas Day');
  hol.set(y, m); return m;
}
export const extraHolidays = new Map<string, string>();
export const holiday = (d: string): string | undefined => extraHolidays.get(d) ?? holidays(+d.slice(0, 4)).get(d);
export const isTradingDay = (d: string): boolean => dow(d) % 6 !== 0 && !holiday(d);
/** Regular-session close in New York, including the usual early closes. */
export function rthClose(d: string): string { const y = +d.slice(0, 4); const early = [addDays(nth(y, 10, 4, 4), 1), `${y}-12-24`, `${y}-07-03`]; return early.includes(d) && isTradingDay(d) ? '13:00' : '16:00'; }
export function prevTradingDay(d: string): string { let x = addDays(d, -1); while (!isTradingDay(x)) x = addDays(x, -1); return x; }
export const isoWeek = (d: string): string => addDays(d, -((dow(d) + 6) % 7));
export function range(kind: string, today: string): [string, string] | null {
  const y = +today.slice(0, 4), m = +today.slice(5, 7), p = (n: number): string => String(n).padStart(2, '0'), end = (yy: number, mm: number): string => new Date(Date.UTC(yy, mm, 0)).toISOString().slice(0, 10), w = isoWeek(today);
  switch (kind) {
    case 'today': return [today, today]; case 'yesterday': return [addDays(today, -1), addDays(today, -1)];
    case 'week': return [w, addDays(w, 6)]; case 'pweek': return [addDays(w, -7), addDays(w, -1)];
    case 'month': return [`${y}-${p(m)}-01`, end(y, m)]; case 'pmonth': { const yy = m === 1 ? y - 1 : y, mm = m === 1 ? 12 : m - 1; return [`${yy}-${p(mm)}-01`, end(yy, mm)]; }
    case 'quarter': { const q = Math.floor((m - 1) / 3) * 3; return [`${y}-${p(q + 1)}-01`, end(y, q + 3)]; }
    case 'year': return [`${y}-01-01`, `${y}-12-31`]; case 'pyear': return [`${y - 1}-01-01`, `${y - 1}-12-31`];
    case '7d': return [addDays(today, -6), today]; case '30d': return [addDays(today, -29), today]; case '90d': return [addDays(today, -89), today]; case '365d': return [addDays(today, -364), today];
  } return null;
}
