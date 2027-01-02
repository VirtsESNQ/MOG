/** Keeps complete journals on several devices the same. Every device compares its own journal and the shared copy with the last state both agreed on, so changes made on two devices at once are joined field by field. */
import type { Json } from './types.ts';
import { mergeText } from './phone.ts';
export type Rows = Record<string, Json>;
/** c: candles and order flow in pieces of one week, key to content hash. f: images, path to size. */
export type State = { v: 1; schema: number; t: Record<string, Rows>; c: Record<string, string>; f: Record<string, number> };
/** Every table that belongs to the journal. The undo history, the download queue and the network log stay on their device. */
export const TABLES = ['settings', 'accounts', 'account_transactions', 'instruments', 'contracts', 'strategies', 'strategy_versions', 'labels', 'trades', 'imports', 'import_rows', 'import_mappings', 'executions', 'trade_executions', 'order_adjustments', 'market_data_coverage', 'settlements', 'sessions', 'market_holidays', 'drawings', 'saved_items', 'custom_fields', 'journal_entries', 'attachments', 'context_snapshots', 'missed_trades', 'sim_trades', 'economic_events', 'trading_rules', 'rule_checks', 'goals', 'price_levels', 'flow_coverage', 'market_gamma', 'options_levels', 'options_flow'] as const;
export const keyCols = (t: string): string[] => t === 'settings' ? ['key'] : t === 'market_gamma' ? ['symbol', 'day'] : ['id'];
export const keyOf = (t: string, r: Json): string => keyCols(t).map(k => r[k]).join('\n');
/** What depends on the device: its size, its folders, its keys and what the user allowed there. */
export const LOCAL = new Set(['floorGfx', 'floorAir', 'floorSpeed', 'floorFov', 'warLive', 'floorInvert', 'floorRun', 'floorSway', 'floorTV', 'density', 'font', 'sound', 'volume', 'network', 'hideMoney', 'backup', 'backupDest', 'lastBackup', 'keys', 'collapsed', 'layouts', 'chart', 'ollama', 'navClosed', 'workspace', 'openai', 'openaiModel', 'mcp', 'watchDownloads', 'phone', 'phoneSite', 'phoneAcks', 'phoneLast', 'phoneUp', 'full', 'fullLast', 'syncVia', 'icloudUser', 'googleUser', 'visitName', 'visitLook', 'dlSeen', 'drafts', 'dayFetch', 'optFetch', 'dbAuto', 'dbLimit', 'dbSince', 'dbFail', 'filters', 'splash', 'tagline', 'artV', 'imgModel', 'songs', 'song']);
const TEXT = new Set(['notes', 'lessons', 'body_text', 'note', 'entry_reason', 'exit_reason', 'invalidation']);
/** Rows that mean the same although two devices gave them different ids. */
const SAME: Record<string, (r: Json) => string> = { labels: r => `${r.kind}\n${r.name}`, journal_entries: r => `${r.period}\n${r.day}`, market_data_coverage: r => `${r.contract_id}\n${r.day}`, rule_checks: r => `${r.rule_id}\n${r.day}`, market_holidays: r => r.day, trade_executions: r => `${r.trade_id}\n${r.execution_id}`, context_snapshots: r => `${r.trade_id}\n${r.data}` };
export const empty = (): State => ({ v: 1, schema: 0, t: {}, c: {}, f: {} });
const eq = (a: unknown, b: unknown): boolean => a === b || (a ?? null) === (b ?? null), parse = (x: unknown): any => { if (typeof x !== 'string' || !/^[[{]/.test(x)) return undefined; try { return JSON.parse(x); } catch { return undefined; } }, words = (x: any): x is string[] => Array.isArray(x) && x.every(y => typeof y === 'string'), plain = (x: any): x is Json => !!x && typeof x === 'object' && !Array.isArray(x);
/** One value that both sides changed. Lists and answers are joined, texts keep both versions, for everything else the newer row wins. */
function both(col: string, b: unknown, l: unknown, r: unknown, mine: boolean): unknown {
  if (eq(l, r) || eq(r, b)) return l; if (eq(l, b)) return r; if (TEXT.has(col)) return mergeText(b, l, r); const L = parse(l), R = parse(r), B = parse(b);
  if (words(L) && words(R)) { const old = new Set<string>(words(B) ? B : []); return JSON.stringify([...R.filter(x => !old.has(x) || L.includes(x)), ...L.filter(x => !old.has(x) && !R.includes(x))]); }
  // A written page: blocks added on either side stay, blocks removed on one side go.
  if (L?.type === 'doc' && R?.type === 'doc') { const s = (d: any): string[] => (d?.content ?? []).map((x: any) => JSON.stringify(x)); return JSON.stringify({ ...R, content: JSON.parse(both('', JSON.stringify(s(B)), JSON.stringify(s(L)), JSON.stringify(s(R)), mine) as string).map((x: string) => JSON.parse(x)) }); }
  if (plain(L) && plain(R)) { const base = plain(B) ? B : {}, o: Json = {}; for (const k of new Set([...Object.keys(R), ...Object.keys(L)])) { const pick = inner(k, base[k], L[k], R[k], mine); if (pick !== undefined) o[k] = pick; } return JSON.stringify(o); }
  return mine ? l : r;
}
function inner(k: string, b: any, l: any, r: any, mine: boolean): any { const s = (x: any): string | undefined => x === undefined ? undefined : JSON.stringify(x); if (s(l) === s(r) || s(r) === s(b)) return l; if (s(l) === s(b)) return r; if (words(l) && words(r)) return JSON.parse(both(k, s(b), s(l), s(r), mine) as string); if (typeof l === 'string' && typeof r === 'string' && ['well', 'wrong', 'notes', 'tomorrow'].includes(k)) return mergeText(b, l, r); return mine ? l : r; }
const swap = (s: State, m: Map<string, string>): State => { if (!m.size) return s; const ids = [...m.keys()], re = new RegExp(`(?<![\\w-])(?:${ids.map(x => x.replace(/[^\w-]/g, '\\$&')).join('|')})(?![\\w-])`, 'g'), t: State['t'] = {}; for (const [k, rows] of Object.entries(s.t)) { const x: Rows = {}; for (const r of Object.values(JSON.parse(JSON.stringify(rows).replace(re, y => m.get(y)!)) as Rows)) x[keyOf(k, r)] = r; t[k] = x; } return { ...s, t }; };
const fresh = (a: Rows, b: Rows | undefined, c: Rows | undefined): Json[] => Object.entries(a).filter(([k]) => !b?.[k] && !c?.[k]).map(x => x[1]);
/** Gives rows of this device the id the shared copy uses for the same thing. */
function align(base: State, l: State, r: State): State {
  const pass = (t: string, f: (x: Json) => string | null): void => { const m = new Map<string, string>(), at = new Map<string, string>(); for (const x of fresh(r.t[t] ?? {}, base.t[t], l.t[t])) { const k = f(x); if (k) at.set(k, x.id); } if (at.size) for (const x of fresh(l.t[t] ?? {}, base.t[t], r.t[t])) { const k = f(x), y = k && at.get(k); if (y) { m.set(x.id, y); at.delete(k); } } l = swap(l, m); };
  for (const t of ['labels', 'market_holidays', 'journal_entries', 'market_data_coverage']) pass(t, SAME[t]!); pass('executions', x => x.deleted_at == null ? x.dedupe_key : null);
  // The same file imported on two devices makes the same trades twice. The first fill tells which belong together.
  const first = (s: State): Map<string, string> => { const o = new Map<string, Json>(), e = s.t.executions ?? {}; for (const x of Object.values(s.t.trade_executions ?? {})) { const a = e[x.execution_id], c = o.get(x.trade_id); if (a && (!c || a.ts < c.ts || (a.ts === c.ts && (a.seq < c.seq || (a.seq === c.seq && a.id < c.id))))) o.set(x.trade_id, a); } return new Map([...o].map(([k, x]) => [k, x.id as string])); }, fl = first(l), fr = first(r);
  pass('trades', x => x.deleted_at == null ? fl.get(x.id) ?? fr.get(x.id) ?? null : null); for (const t of ['trade_executions', 'context_snapshots', 'rule_checks']) pass(t, SAME[t]!); return l;
}
/** Joins two journals. base is null when a device connects for the first time; then the shared copy wins where both have a value. */
export function merge(base: State | null, local: State, remote: State): State {
  const b = base ?? empty(), l = align(b, local, remote), out: State = { v: 1, schema: Math.max(l.schema, remote.schema), t: {}, c: { ...remote.c }, f: {} };
  for (const t of TABLES) {
    const B = b.t[t] ?? {}, L = l.t[t] ?? {}, R = remote.t[t] ?? {}, o: Rows = {};
    for (const k of new Set([...Object.keys(R), ...Object.keys(L)])) {
      const x = B[k], y = L[k], z = R[k]; if (!y || !z) { const only = (y ?? z)!; /* Missing on one side: deleted there, unless the other side changed it meanwhile. */ if (!x || !same(only, x)) o[k] = only; continue; }
      if (same(y, z)) { o[k] = z; continue; } const at = y.updated_at !== undefined && y.updated_at !== z.updated_at ? y.updated_at > z.updated_at : !!base, row: Json = {}; for (const c of new Set([...Object.keys(z), ...Object.keys(y)])) row[c] = c === 'updated_at' ? Math.max(y[c] ?? 0, z[c] ?? 0) : !(c in y) ? z[c] : !(c in z) ? y[c] : both(c, x?.[c], y[c], z[c], at); o[k] = row;
    } out.t[t] = o;
  }
  const e = out.t.executions!, gone = new Set<string>(); for (const [k, x] of Object.entries(out.t.trade_executions!)) if (!e[x.execution_id] || !out.t.trades![x.trade_id]) delete out.t.trade_executions![k];
  // A fill cannot be used twice. If two imports cut the same fills into different trades, the trades of the shared copy stay.
  const used = new Map<string, number>(), te = Object.values(out.t.trade_executions!), old = (id: string): boolean => !!remote.t.trades?.[id]; for (const x of te.sort((p, q) => +old(q.trade_id) - +old(p.trade_id))) { if (out.t.trades![x.trade_id]!.deleted_at != null) continue; const n = (used.get(x.execution_id) ?? 0) + x.qty_u; if (n > e[x.execution_id]!.qty_u && !old(x.trade_id)) gone.add(x.trade_id); else used.set(x.execution_id, n); }
  for (const id of gone) out.t.trades![id] = { ...out.t.trades![id], deleted_at: out.t.trades![id]!.created_at };
  for (const a of Object.values(out.t.attachments!)) if (a.deleted_at == null) for (const p of [a.path, a.thumb_path]) if (p) { const n = remote.f[p] ?? l.f[p]; if (n != null) out.f[p] = n; } for (const s of [remote, l]) for (const [p, n] of Object.entries(s.f)) if (!/^(Screenshots|Attachments)\//.test(p)) out.f[p] ??= n;
  return out;
}
export const same = (a: Json, b: Json): boolean => { for (const k of Object.keys(a)) if (!eq(a[k], b[k])) return false; for (const k of Object.keys(b)) if (!(k in a) && b[k] != null) return false; return true; };
export type Step = { sql: string; params: any[] };
/** The statements that turn one journal into the other. Only changed columns are written, removed rows go first. */
export function steps(from: State, to: State): { st: Step[]; tables: string[] } {
  const del: Step[] = [], up: Step[] = [], add: Step[] = [], tables = new Set<string>();
  for (const t of TABLES) { const A = from.t[t] ?? {}, Z = to.t[t] ?? {}, kc = keyCols(t), where = (n: number): string => kc.map((k, i) => `${k}=?${n + i + 1}`).join(' AND ');
    for (const [k, r] of Object.entries(A)) if (!Z[k]) { tables.add(t); del.push({ sql: `DELETE FROM ${t} WHERE ${where(0)}`, params: kc.map(c => r[c]) }); }
    for (const [k, r] of Object.entries(Z)) { const a = A[k]; if (!a) { const c = Object.keys(r); tables.add(t); add.push({ sql: `INSERT INTO ${t}(${c.join(',')}) VALUES(${c.map((_, i) => '?' + (i + 1)).join(',')})`, params: c.map(x => r[x] ?? null) }); continue; } const c = Object.keys(r).filter(x => !eq(r[x], a[x])); if (c.length) { tables.add(t); up.push({ sql: `UPDATE ${t} SET ${c.map((x, i) => `${x}=?${i + 1}`).join(',')} WHERE ${where(c.length)}`, params: [...c.map(x => r[x] ?? null), ...kc.map(x => r[x])] }); } } }
  // Children leave before their parents, whatever the order of the list.
  return { st: [...del.reverse(), ...up, ...add], tables: [...tables] };
}
export const trades = (s: State): number => Object.keys(s.t.trades ?? {}).length + Object.keys(s.t.journal_entries ?? {}).length;
/** Trades are only marked as deleted, never removed. If many are simply gone, this journal was replaced or restored, and the user has to say which one counts. */
export const suspicious = (base: State | null, l: State): boolean => { if (!base) return false; const b = Object.keys(base.t.trades ?? {}), n = b.filter(k => !l.t.trades?.[k]).length; return n > 5 && n > b.length * .1; };
export const alike = (a: State, b: State): boolean => a.schema === b.schema && !steps(a, b).st.length && [[a.c, b.c], [a.f, b.f]].every(([x, y]) => { const p = Object.keys(x!), q = Object.keys(y!); return p.length === q.length && p.every(k => (x as any)[k] === (y as any)[k]); });
