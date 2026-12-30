import type { Trade } from './types.ts';
import type { Check } from './rules.ts';
import { addDays, MIN } from './time.ts';
/** The latest trading day, once trading is over and as long as it is not closed. Older days are not brought up again. */
export function closable(ts: Trade[], done: Set<string>, today: string, now: number, wait = 15): string | null {
  let d = ''; for (const t of ts) if (t.trading_date > d) d = t.trading_date; if (!d || done.has(d) || d < addDays(today, -7)) return null;
  const l = ts.filter(t => t.trading_date === d); if (l.some(t => t.status === 'open')) return null; return d >= today && now - Math.max(...l.map(t => t.exit_ts ?? t.entry_ts)) < wait * MIN ? null : d;
}
/** Answers live as lines in the same text field that can be typed in by hand, so own words are never lost. */
export const lines = (s: string | null | undefined): string[] => (s ?? '').split('\n').map(x => x.trim()).filter(Boolean);
export const flip = (s: string | null | undefined, x: string, on = !lines(s).includes(x)): string | null => { const l = lines(s).filter(y => y !== x); return (on ? [...l, x] : l).join('\n') || null; };
/** True or false only when every trade has an answer. */
export const followed = (ts: Pick<Trade, 'plan_followed'>[]): boolean | null => ts.length && ts.every(t => t.plan_followed != null) ? ts.every(t => t.plan_followed === 1) : null;
export const FOCUS = ['Wait for my setup', 'Leave the stop alone', 'Let the target work', 'Walk away after a loss', 'Wait for the candle to close', 'No trades in chop', 'Keep the size small', 'Stay calm'] as const;
const FIX: Record<string, string> = { FOMO: FOCUS[0], 'Chasing price': FOCUS[0], 'Moving stop loss': FOCUS[1], 'Exiting too early': FOCUS[2], 'Revenge trading': FOCUS[3], 'Entering too early': FOCUS[4], 'Trading during chop': FOCUS[5], Oversizing: FOCUS[6], Overtrading: 'Fewer, better trades', Greed: 'Take the target' };
/** What to work on tomorrow, taken from what went wrong today. Mistakes come first, then broken rules. */
export function suggest(mistakes: string[], checks: Check[], max = 3): string[] {
  const n = new Map<string, number>(); for (const m of mistakes) if (FIX[m]) n.set(FIX[m]!, (n.get(FIX[m]!) ?? 0) + 1); const out = [...n].sort((a, b) => b[1] - a[1]).map(x => x[0]);
  for (const { rule: r, pass } of checks) if (pass === false) { const x = r.kind === 'max_trades' ? `At most ${r.params.n} trades` : r.kind === 'time_window' ? `Only trade ${r.params.from} to ${r.params.to}` : r.kind === 'stop_not_widened' ? FOCUS[1] : r.kind === 'max_consec' || r.kind === 'daily_loss' ? FOCUS[3] : r.kind === 'max_risk' || r.kind === 'daily_risk' ? FOCUS[6] : null; if (x && !out.includes(x)) out.push(x); }
  return out.slice(0, max);
}
