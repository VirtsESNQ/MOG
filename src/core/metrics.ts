import type { Trade } from './types.ts';
import { U } from './money.ts';
import { outcome } from './trades.ts';
import { isoWeek } from './time.ts';
export const sum = (a: number[]): number => { let s = 0; for (const x of a) s += x; return s; };
export const mean = (a: number[]): number | null => a.length ? sum(a) / a.length : null;
export const quantile = (a: number[], q: number): number | null => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), i = (s.length - 1) * q, f = Math.floor(i); return s[f]! + (s[Math.min(f + 1, s.length - 1)]! - s[f]!) * (i - f); };
export const stdev = (a: number[]): number | null => { if (a.length < 2) return null; const m = mean(a)!; return Math.sqrt(sum(a.map(x => (x - m) ** 2)) / (a.length - 1)); };
export const rng = (seed = 1): (() => number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
export function bootstrap(a: number[], n = 1000, seed = 7): [number, number] | null { if (a.length < 5) return null; const r = rng(seed), m: number[] = [], k = Math.min(a.length, 2000); for (let i = 0; i < n; i++) { let s = 0; for (let j = 0; j < k; j++) s += a[Math.floor(r() * a.length)]!; m.push(s / k); } m.sort((x, y) => x - y); const w = Math.sqrt(k / a.length), c = mean(a)!; return [c + (m[Math.floor(n * .025)]! - c) * w, c + (m[Math.floor(n * .975)]! - c) * w]; }
export function drawdown(pn: number[]): { max: number; current: number; curve: number[]; maxLen: number; recovery: number | null } {
  let eq = 0, pk = 0, max = 0, from = 0, maxLen = 0, troughAt = -1, rec: number | null = null; const curve: number[] = [];
  pn.forEach((x, i) => { eq += x; if (eq >= pk) { if (troughAt >= 0 && rec == null) rec = i - troughAt; pk = eq; from = i; } const d = pk - eq; if (d > 0) maxLen = Math.max(maxLen, i - from); if (d > max) { max = d; troughAt = i; rec = null; } curve.push(-d); });
  return { max, current: pk - eq, curve, maxLen, recovery: max ? rec : null };
}
export type Perf = ReturnType<typeof perf>;
export const byExit = (ts: Trade[]): Trade[] => ts.filter(t => t.status === 'closed').sort((a, b) => a.exit_ts! - b.exit_ts! || a.entry_ts - b.entry_ts);
export const daily = (ts: Trade[]): Map<string, Trade[]> => { const m = new Map<string, Trade[]>(); for (const t of byExit(ts)) (m.get(t.trading_date) ?? m.set(t.trading_date, []).get(t.trading_date)!).push(t); return m; };
/** One definition of every performance metric. Money in dollars, null when it cannot be calculated. */
export function perf(all: Trade[], o: { be_u?: number; balance?: number | null } = {}) {
  const ts = byExit(all), be = o.be_u ?? 0, net = ts.map(t => t.net_u), W = ts.filter(t => outcome(t.net_u, be) === 'win'), L = ts.filter(t => outcome(t.net_u, be) === 'loss'), n = ts.length;
  const gp = sum(net.filter(x => x > 0)), gl = -sum(net.filter(x => x < 0)), total = sum(net), rs = ts.flatMap(t => t.r == null ? [] : [t.r]), dd = drawdown(net), ddR = drawdown(rs);
  const days = [...daily(ts)].map(([d, l]) => ({ d, net: sum(l.map(t => t.net_u)) / U })), dn = days.map(x => x.net), wk = new Map<string, number>(), mo = new Map<string, number>();
  for (const x of days) { wk.set(isoWeek(x.d), (wk.get(isoWeek(x.d)) ?? 0) + x.net); mo.set(x.d.slice(0, 7), (mo.get(x.d.slice(0, 7)) ?? 0) + x.net); }
  let cw = 0, cl = 0, mw = 0, ml = 0; for (const t of ts) { const k = outcome(t.net_u, be); if (k === 'win') { cw++; cl = 0; } else if (k === 'loss') { cl++; cw = 0; } mw = Math.max(mw, cw); ml = Math.max(ml, cl); }
  const nd = net.map(x => x / U), sd = stdev(nd), avg = mean(nd), sdR = stdev(rs), mR = mean(rs), dsd = stdev(dn), md = mean(dn), down = dn.length > 1 ? Math.sqrt(sum(dn.map(x => Math.min(0, x) ** 2)) / dn.length) : null;
  const avgW = mean(W.map(t => t.net_u / U)), avgL = mean(L.map(t => t.net_u / U)), hold = ts.map(t => (t.exit_ts! - t.entry_ts) / 1000), z = (p: number): number | null => sd && n > 3 ? sum(nd.map(x => ((x - avg!) / sd) ** p)) / n : null;
  const bal = o.balance ?? null, ddMax = dd.max / U, span = days.length > 1 ? (Date.parse(days.at(-1)!.d) - Date.parse(days[0]!.d)) / 86400000 : 0;
  const wins = W.length, wr = n ? wins / n : null, z95 = 1.96, wil = n ? (() => { const p = wr!, d = 1 + z95 ** 2 / n, c = p + z95 ** 2 / (2 * n), s = z95 * Math.sqrt(p * (1 - p) / n + z95 ** 2 / (4 * n * n)); return [(c - s) / d, (c + s) / d] as [number, number]; })() : null;
  return {
    n, wins, losses: L.length, be: n - wins - L.length, winRate: wr, lossRate: n ? L.length / n : null, winCI: wil, net: total / U, gross: sum(ts.map(t => t.gross_u)) / U, grossProfit: gp / U, grossLoss: gl / U,
    commissions: sum(ts.map(t => t.commission_u)) / U, fees: sum(ts.map(t => t.fees_u)) / U, costs: sum(ts.map(t => t.commission_u + t.fees_u)) / U,
    profitFactor: gl ? gp / gl : null, expectancy: avg, median: quantile(nd, .5), avgWin: avgW, avgLoss: avgL, best: n ? Math.max(...minmax(nd)) : null, worst: n ? Math.min(...minmax(nd)) : null, payoff: avgW != null && avgL ? avgW / -avgL : null,
    totalR: rs.length ? sum(rs) : null, avgR: mR, medianR: quantile(rs, .5), nR: rs.length, sd, maxDD: ddMax, curDD: dd.current / U, ddTrades: dd.maxLen, recoveryTrades: dd.recovery, maxDDR: ddR.max, recoveryFactor: dd.max ? total / dd.max : null,
    maxWins: mw, maxLosses: ml, curWins: cw, curLosses: cl, days: days.length, winDays: dn.filter(x => x > 0).length, lossDays: dn.filter(x => x < 0).length, avgDay: md, bestDay: dn.length ? Math.max(...minmax(dn)) : null, worstDay: dn.length ? Math.min(...minmax(dn)) : null, avgWeek: mean([...wk.values()]), avgMonth: mean([...mo.values()]),
    avgHold: mean(hold), exposure: sum(hold), sharpe: dsd ? md! / dsd : null, sortino: down ? md! / down : null, calmar: bal && ddMax && span >= 180 ? (total / U / bal) * (365 / span) / (ddMax / bal) : null, sqn: sdR && rs.length >= 10 ? Math.sqrt(Math.min(rs.length, 100)) * mR! / sdR : null,
    ulcer: bal ? (() => { let e = bal, p = bal; return Math.sqrt(sum(nd.map(x => { e += x; p = Math.max(p, e); return ((p - e) / p * 100) ** 2; })) / (n || 1)); })() : null, skew: z(3), kurt: z(4) == null ? null : z(4)! - 3, downside: down, expCI: null as [number, number] | null,
  };
}
const minmax = (a: number[]): [number, number] => { let lo = Infinity, hi = -Infinity; for (const x of a) { if (x < lo) lo = x; if (x > hi) hi = x; } return [lo, hi]; };
export const perfCI = (ts: Trade[], o = {}): Perf => { const p = perf(ts, o); p.expCI = bootstrap(byExit(ts).map(t => t.net_u / U)); return p; };
export const pearson = (x: number[], y: number[]): number | null => { if (x.length < 3) return null; const a = mean(x)!, b = mean(y)!; let n = 0, d = 0, e = 0; x.forEach((v, i) => { n += (v - a) * (y[i]! - b); d += (v - a) ** 2; e += (y[i]! - b) ** 2; }); return d && e ? n / Math.sqrt(d * e) : null; };
export type MCOpts = { sims: number; horizon: number; blocks: boolean; scale: number; start: number; target: number; maxDD: number; trailing: boolean; seed?: number };
/** Resampling with replacement from the user's own results. Hypothetical by construction. */
export function monteCarlo(units: number[][], o: MCOpts) {
  const r = rng(o.seed ?? 11), ends: number[] = [], dds: number[] = [], streaks: number[] = [], paths: Float64Array[] = []; let hit = 0, bust = 0, neither = 0;
  for (let s = 0; s < o.sims; s++) {
    let eq = 0, pk = 0, dd = 0, st = 0, ms = 0, state = 0; const p = new Float64Array(o.horizon + 1);
    for (let i = 0; i < o.horizon; i++) { for (const x0 of units[Math.floor(r() * units.length)]!) { const x = x0 * o.scale; eq += x; pk = Math.max(pk, eq); dd = Math.max(dd, pk - eq); st = x < 0 ? st + 1 : 0; ms = Math.max(ms, st); if (!state) { if (o.maxDD && (o.trailing ? pk - eq : -eq) >= o.maxDD) state = 2; else if (o.target && eq >= o.target) state = 1; } } p[i + 1] = eq; }
    if (state === 1) hit++; else if (state === 2) bust++; else neither++; ends.push(eq); dds.push(dd); streaks.push(ms); paths.push(p);
  }
  const step = Math.max(1, Math.floor(o.horizon / 120)), x: number[] = []; for (let i = 0; i <= o.horizon; i += step) x.push(i);
  const bands = [.05, .25, .5, .75, .95].map(q => x.map(i => quantile(paths.map(p => p[i]!), q)!));
  return { x, bands, ends, dds, streaks, hit: hit / o.sims, bust: bust / o.sims, neither: neither / o.sims };
}
