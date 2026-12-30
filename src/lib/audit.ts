import { create } from 'zustand';
import type { Exec, Trade } from '../core/types.ts';
import type { Part } from '../core/trades.ts';
import { checkTrade, twins, type Issue } from '../core/integrity.ts';
import { DAY, MIN, NY, dayOf, hhmm } from '../core/time.ts';
import { day as fday } from './format.ts';
import { q } from './db.ts';
import { loadBars } from './journal.ts';
import { get, onPhone } from './store.ts';
export type AuditRow = { t: Trade; issues: Issue[] };
/** Result of the last check of all trades. Runs after every change to trades or candles. */
export const useAudit = create<{ rows: AuditRow[] | null; at: number; busy: boolean }>(() => ({ rows: null, at: 0, busy: false }));
let run = 0;
/** Missing candles of a fresh trade are no error. Says when they come, or nothing if they should be here by now. */
function dueText(t: Trade, job?: { next_at: number; attempts: number }): string | null {
  const age = Date.now() - (t.exit_ts ?? t.entry_ts), s = get().s; if (get().instruments.get(t.instrument_id)?.asset_class !== 'future' || age < 0) return null;
  if (!s.network) return age < DAY && (s.syncVia || onPhone()) ? 'Candles arrive with the next sync.' : null; if (age < 15 * MIN) return 'Candles arrive by themselves, about 12 minutes after the trade.';
  return job && job.attempts < 3 && job.next_at > Date.now() ? `Candles arrive by themselves ${dayOf(job.next_at, NY) === dayOf(Date.now(), NY) ? 'today' : `on ${fday(dayOf(job.next_at, NY))}`} at ${hhmm(job.next_at, NY)} New York time at the latest.` : age < 45 * MIN ? 'Candles arrive by themselves in a few minutes.' : null;
}
export async function audit(): Promise<void> {
  const k = ++run, ts = [...get().trades].sort((a, b) => b.entry_ts - a.entry_ts).slice(0, 3000), inst = get().instruments; useAudit.setState({ busy: true });
  try { const [ex, te, con, jobs, half] = await Promise.all([q<Exec>('SELECT * FROM executions WHERE deleted_at IS NULL'), q('SELECT trade_id,execution_id,qty_u FROM trade_executions'), q('SELECT id,last_trade_date d FROM contracts'), q("SELECT contract_id||day_to k,next_at,attempts FROM data_queue WHERE status='waiting'"), q("SELECT contract_id||day k FROM market_data_coverage WHERE source='CNBC'")]), by = new Map(ex.map(e => [e.id, e])), parts = new Map<string, Part[]>(), last = new Map(con.map(c => [c.id, c.d])), tw = twins(ex), job = new Map(jobs.map(j => [j.k, j as never])), stand = new Set(half.map(h => h.k));
    for (const l of te) { const e = by.get(l.execution_id); if (e) (parts.get(l.trade_id) ?? parts.set(l.trade_id, []).get(l.trade_id)!).push({ exec: e, qty_u: l.qty_u }); } for (const p of parts.values()) p.sort((a, b) => a.exec.ts - b.exec.ts || a.exec.seq - b.exec.seq);
    const rows: AuditRow[] = []; for (const t of ts) { const bars = await loadBars(t.contract_id, t.entry_ts - 40 * MIN, (t.exit_ts ?? t.entry_ts) + 3 * MIN); if (k !== run) return; const i = inst.get(t.instrument_id); if (i) rows.push({ t, issues: checkTrade({ t, parts: parts.get(t.id) ?? [], bars, inst: i, twins: tw, lastDay: last.get(t.contract_id), due: dueText(t, job.get(t.contract_id + t.trading_date)), standIn: stand.has(t.contract_id + t.trading_date) }) }); }
    useAudit.setState({ rows, at: Date.now() });
  } finally { if (k === run) useAudit.setState({ busy: false }); }
}
