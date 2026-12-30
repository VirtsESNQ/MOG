import type { Json } from './types.ts';
import { NY, addDays, zoned } from './time.ts';
export type Ev = { id: string; ts: number; name: string; importance: number; currency: string; forecast: string | null; previous: string | null; actual: string | null; source: string };
/** symbol: NDX is the Nasdaq-100, SPX the S&P 500. */
export type Gamma = { symbol: 'NDX' | 'SPX'; day: string; gex: number; dix: number | null; price: number | null };
export const OFFICIAL = 'Official schedule', FEED = 'biquote', GAMMA = 'SqueezeMetrics', CHAIN = 'OCC';
/** Release days by month. Source: OMB, "Schedule of release dates for principal federal economic indicators" 2026 and 2027. o = Oct to Dec 2026, y = Jan to Dec 2027. */
const PLAN: [string, string, number, number[], number[]][] = [
  ['Jobs report (NFP)', '08:30', 3, [2, 6, 4], [8, 5, 5, 2, 7, 4, 2, 6, 3, 8, 5, 3]],
  ['Consumer prices (CPI)', '08:30', 3, [14, 10, 10], [13, 11, 10, 13, 12, 10, 14, 11, 14, 14, 10, 10]],
  ['Producer prices (PPI)', '08:30', 3, [15, 13, 15], [14, 12, 12, 14, 13, 11, 15, 10, 10, 15, 12, 15]],
  ['Retail sales', '08:30', 3, [15, 17, 16], [15, 17, 16, 16, 14, 16, 16, 16, 16, 15, 16, 15]],
  ['PCE prices, personal income and spending', '08:30', 3, [29, 25, 23], [28, 25, 31, 29, 27, 25, 29, 25, 30, 28, 24, 22]],
  ['GDP', '08:30', 3, [29, 25, 23], [28, 25, 31, 29, 27, 25, 29, 25, 30, 28, 24, 22]],
  ['Employment cost index', '08:30', 3, [30, 0, 0], [29, 0, 0, 30, 0, 0, 30, 0, 0, 29, 0, 0]],
  ['Durable goods orders', '08:30', 2, [27, 25, 23], [27, 25, 25, 27, 27, 25, 28, 25, 27, 27, 24, 22]],
  ['Housing starts and building permits', '08:30', 2, [20, 18, 17], [20, 18, 17, 20, 18, 17, 20, 17, 21, 19, 17, 16]],
  ['New home sales', '10:00', 2, [27, 25, 23], [27, 24, 23, 23, 25, 24, 26, 24, 24, 26, 24, 22]],
  ['Industrial production', '09:15', 1, [16, 17, 16], [15, 17, 15, 15, 17, 16, 16, 17, 16, 18, 17, 16]],
  ['Trade balance', '08:30', 1, [6, 4, 8], [7, 4, 9, 6, 5, 9, 7, 5, 8, 6, 4, 7]],
  ['Factory orders', '10:00', 1, [2, 3, 3], [7, 3, 4, 2, 4, 3, 2, 3, 2, 4, 3, 2]],
  ['Import and export prices', '08:30', 1, [16, 17, 17], [15, 17, 17, 16, 14, 16, 16, 13, 17, 19, 16, 16]],
];
/** Last day of each Fed meeting. Source: federalreserve.gov. Minutes follow three weeks later. */
const FOMC = ['2026-10-28', '2026-12-09', '2027-01-27', '2027-03-17', '2027-04-28', '2027-06-09', '2027-07-28', '2027-09-15', '2027-10-27', '2027-11-17'];
const ev = (day: string, time: string, name: string, importance: number): Ev => ({ id: `official:${day}:${name}`, ts: zoned(day, time, NY), name, importance, currency: 'USD', forecast: null, previous: null, actual: null, source: OFFICIAL });
export function official(): Ev[] {
  const out: Ev[] = [], at = (y: number, m: number, d: number): string => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  for (const [n, t, i, o, y] of PLAN) { o.forEach((d, k) => d && out.push(ev(at(2026, 10 + k, d), t, n, i))); y.forEach((d, k) => d && out.push(ev(at(2027, k + 1, d), t, n, i))); }
  for (const d of FOMC) out.push(ev(d, '14:00', 'Fed rate decision (FOMC)', 3), ev(d, '14:30', 'Fed press conference', 3), ev(addDays(d, 21), '14:00', 'Fed meeting minutes', 3));
  return out.sort((a, b) => a.ts - b.ts);
}
const KIN: [string, RegExp][] = [['nfp', /non-?farm|NFP|jobs report|^unemployment rate|average hourly earnings/i], ['cpi', /\bCPI\b/i], ['ppi', /\bPPI\b/i], ['retail', /retail sales/i], ['pce', /\bPCE\b|personal (income|spending)/i], ['gdp', /\bGDP\b/i], ['eci', /employment cost/i], ['durable', /durable goods/i], ['starts', /housing starts|building permits/i], ['newhome', /new home sales/i], ['ip', /industrial production|capacity utilization/i], ['trade', /^(goods )?trade balance/i], ['factory', /factory orders/i], ['import', /(import|export) (and export )?price/i], ['minutes', /(FOMC|Fed) (meeting )?minutes/i], ['press', /(FOMC|Fed) press conference/i], ['fomc', /federal funds rate|FOMC (statement|economic projections)|Fed (interest )?rate decision/i]];
export const kin = (name: string): string | null => /ADP|productivity/i.test(name) ? null : KIN.find(k => k[1].test(name))?.[0] ?? null;
/** Reports that barely move index futures count as low impact, whatever the source says. The Fed always counts as high. */
const rank = (name: string, imp: number): number => /CFTC|Baker Hughes|WASDE|EIA |Speech$/.test(name) && !/Chair/.test(name) ? 1 : ['fomc', 'press', 'minutes'].includes(kin(name) ?? '') ? 3 : /Auction$/.test(name) ? Math.min(imp, 2) : imp;
const show = (v: unknown, x: Json): string | null => { if (typeof v !== 'number' || !Number.isFinite(v)) return null; const a = Math.abs(v), s = v < 0 ? '-' : '', m = ({ thousands: 'K', millions: 'M', billions: 'bn', trillions: 'tn' } as Record<string, string>)[x.multiplier as string] ?? '', n = String(+a.toFixed(x.unit === 'currency' ? 1 : Math.min(3, +(x.digits ?? 2)))); return x.unit === 'percent' ? `${s}${n}%` : x.unit === 'currency' ? `${s}$${n}${m}` : `${s}${n}${m}`; };
/** US calendar. Times are UTC. actual, forecast and previous stay empty until they are published. */
export function readFeed(text: string): Ev[] {
  let j: unknown; try { j = JSON.parse(text); } catch { throw Error('The calendar answer could not be read'); } if (!Array.isArray(j)) throw Error('The calendar answer could not be read');
  return (j as Json[]).flatMap(x => { const ts = Date.parse(String(x.time)), imp = ({ high: 3, medium: 2, low: 1 } as Record<string, number>)[x.importance as string]; return x.countryCode === 'US' && imp && x.type !== 'holiday' && x.timeMode === 'exact' && Number.isFinite(ts) && x.name && x.id ? [{ id: `bq:${x.id}`, ts, name: String(x.name), importance: rank(String(x.name), imp), currency: 'USD', forecast: show(x.forecast, x), previous: show(x.revisedPrevious ?? x.previous, x), actual: show(x.actual, x), source: FEED }] : []; });
}
export type Series = { day: string; strike: number; call: number; put: number };
/** Open contracts per strike from the clearing house. Standard NDX and NDXP only: FLEX contracts are custom deals and say little about market makers. */
export function readSeries(text: string): Series[] {
  if (!/Series Search Results for NDX/.test(text)) throw Error('The list of open contracts has a new format'); const r = text.split(/\r?\n/).flatMap(l => { const p = l.split('\t').map(x => x.trim()).filter(Boolean); if (p.length !== 10 || !/^NDXP?$/.test(p[0]!) || !/^\d{4}$/.test(p[1]!)) return []; const day = `${p[1]}-${p[2]!.padStart(2, '0')}-${p[3]!.padStart(2, '0')}`, strike = +`${p[4]}.${p[5]}`, call = +p[7]!, put = +p[8]!; return strike > 0 && Number.isFinite(call + put) ? [{ day, strike, call, put }] : []; });
  if (r.length < 500) throw Error('The list of open contracts is incomplete'); return r;
}
/** Close of the Nasdaq volatility index VXN on a session, or on the last one up to a week before. */
export function readVol(text: string, day: string): number | null {
  if (!/^DATE,OPEN,HIGH,LOW,CLOSE/.test(text)) throw Error('The volatility file has a new format'); let v: number | null = null; for (const l of text.split(/\r?\n/).slice(-60)) { const f = l.split(','), m = f[0]!.match(/^(\d\d)\/(\d\d)\/(\d{4})$/); if (!m) continue; const d = `${m[3]}-${m[1]}-${m[2]}`; if (d <= day && d >= addDays(day, -7) && +f[4]! > 0) v = +f[4]! / 100; } return v;
}
/** Index level at 16:00 New York from hourly bars, or the last hour before on a short day. */
export function readIndex(text: string, day: string): number | null {
  const b = (JSON.parse(text) as Json).bars as Json[] | undefined; if (!Array.isArray(b)) throw Error('The index prices have a new format'); const a = zoned(day, '09:00', NY), z = zoned(day, '16:00', NY), l = b.map(x => [Date.parse(String(x.openTime)), Number(x.close)] as const).filter(x => x[0] >= a && x[0] < z && x[1] > 0).sort((x, y) => y[0] - x[0])[0]; return l ? l[1] : null;
}
/** Net gamma in dollars per 1% move: calls count positive, puts negative, contracts with 1 to 90 days left. One volatility for all strikes and a 4% rate. */
export function netGamma(rows: Series[], day: string, price: number, vol: number): Gamma | null {
  let sum = 0, n = 0; const t0 = Date.parse(day); for (const x of rows) { const d = Math.round((Date.parse(x.day) - t0) / 864e5); if (d < 1 || d > 90 || !(x.call + x.put)) continue; const w = vol * Math.sqrt(d / 365), d1 = (Math.log(price / x.strike) + (.04 + vol * vol / 2) * d / 365) / w; sum += (x.call - x.put) * Math.exp(-d1 * d1 / 2) / Math.sqrt(2 * Math.PI) / (price * w) * price * price; n++; }
  return n >= 100 ? { symbol: 'NDX', day, gex: sum, dix: null, price } : null;
}
/** Daily file with the columns date, price, dix, gex. */
export function readGamma(text: string): Gamma[] {
  const [h, ...r] = text.trim().split(/\r?\n/), c = (h ?? '').split(',').map(x => x.trim().toLowerCase()), d = c.indexOf('date'), g = c.indexOf('gex'), p = c.indexOf('price'), x = c.indexOf('dix'); if (d < 0 || g < 0) throw Error('The gamma file has a new format');
  const n = (s: string | undefined): number | null => s != null && s.trim() !== '' && Number.isFinite(+s) ? +s : null;
  return r.flatMap(l => { const f = l.split(','), gex = n(f[g]); return /^\d{4}-\d\d-\d\d$/.test(f[d] ?? '') && gex != null ? [{ symbol: 'SPX' as const, day: f[d]!, gex, dix: n(f[x]), price: n(f[p]) }] : []; }).sort((a, b) => a.day < b.day ? -1 : 1);
}
const split = new WeakMap<Gamma[], Record<Gamma['symbol'], Gamma[]>>();
/** before = last close before the day, known at the open. close = the day itself, known only afterwards. The Nasdaq wins; the S&P 500 fills in while the Nasdaq value of that session is missing. rows must be sorted by day. Until 20 Nasdaq sessions exist, 3 billion serves as the usual size. */
export function gammaFor(rows: Gamma[], day: string): { before: Gamma | null; close: Gamma | null; typical: (g: Gamma) => number } {
  let by = split.get(rows); if (!by) split.set(rows, by = { NDX: rows.filter(x => x.symbol === 'NDX'), SPX: rows.filter(x => x.symbol === 'SPX') });
  const at = (l: Gamma[]): { b: Gamma | null; c: Gamma | null; i: number } => { let i = l.length; while (i > 0 && l[i - 1]!.day >= day) i--; const b = l[i - 1], c = l[i]; return { b: b && b.day >= addDays(day, -6) ? b : null, c: c?.day === day ? c : null, i }; }, n = at(by.NDX), s = at(by.SPX), l = by;
  return { before: n.b && (!s.b || n.b.day >= s.b.day) ? n.b : s.b, close: n.c ?? s.c, typical: g => { const i = g.symbol === 'NDX' ? n.i : s.i, w = l[g.symbol].slice(Math.max(0, i - 252), i).map(x => Math.abs(x.gex)).sort((a, z) => a - z); return g.symbol === 'NDX' && w.length < 20 ? 3e9 : w[Math.floor(w.length / 2)] ?? 0; } };
}
export const signOf = (g: Gamma | null): 'Positive' | 'Negative' | null => g ? g.gex >= 0 ? 'Positive' : 'Negative' : null;
