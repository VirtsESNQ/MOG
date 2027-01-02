/** Trade files that arrive through the web version. Read the same way on the phone, on the upload page and on the Mac. */
import type { Exec, Instrument } from './types.ts';
import { autoMap, dedupeKeys, onlyNew, detectDelimiter, parseCsv, parseFills, settled, type Fill, type Grid, type Mapping } from './importers.ts';
import { sha256, type Slim, type Snap } from './phone.ts';
import { core, goalRisk, group, rMultiple } from './trades.ts';
import { tradingDate } from './time.ts';
export type Upload = { id: string; at: number; name: string; text: string };
export const MAX_TEXT = 4_000_000;
/** What another device needs to read a trade file like the Mac does. */
export type Imp = { /** Time zone for files without one. */ tz: string; /** Time zone of Tradovate Performance files. */ perf: string; maps: Record<string, Mapping>; acc: string; names: Record<string, string>; inst: Record<string, [number, string]>; rate: Record<string, Record<string, number>>; sl: number; /** Short fingerprints of the fills in the journal, by account. */ have: Record<string, string>; /** Fills before this time are not in the list above. */ floor: number; /** Files the Mac could not import on its own. */ stuck: string[] };
export const isUpload = (e: any): e is Upload => !!e && typeof e.id === 'string' && e.id.length < 60 && typeof e.at === 'number' && typeof e.name === 'string' && e.name.length <= 200 && typeof e.text === 'string' && e.text.length <= MAX_TEXT;
export const decodeText = (b: Uint8Array): string => { let s = new TextDecoder('utf-8').decode(b); if (s.includes('\u0000')) s = new TextDecoder('utf-16le').decode(b); else if (s.includes('\uFFFD')) s = new TextDecoder('windows-1252').decode(b); return s; };
export const toGrid = (s: string): Grid => parseCsv(s, detectDelimiter(s));
export const headerSig = (g: Grid, m: Mapping): string => (g[m.header] ?? []).join('|').toLowerCase();
/** A plain file name, safe for the MOG folder. Part of the id keeps two files with one name apart. */
export const fileName = (u: Upload): string => { const n = (u.name.split(/[\\/]/).pop() ?? '').replace(/[^\w.-]+/g, '_').replace(/^[._]+/, ''), e = n.match(/\.(csv|tsv|txt)$/i)?.[0] ?? '.csv'; return `${n.slice(0, n.toLowerCase().endsWith(e.toLowerCase()) ? -e.length : undefined).slice(0, 80) || 'trades'}-${u.id.replace(/\W/g, '').slice(0, 6)}${e.toLowerCase()}`; };
const NEED = ['date', 'symbol', 'side', 'qty', 'price'] as const;
/** Without a saved mapping, a list of fills only counts as clear when every time names its own zone. A wrong guess would move trades to another day. */
export function clear(g: Grid, m: Mapping): boolean { if (m.kind === 'tradovate-performance') return true; if (NEED.some(k => !m.cols[k]) || m.cols.time) return false; const i = g[m.header]!.indexOf(m.cols.date!), r = g.slice(m.header + 1); return r.length > 0 && r.every(x => /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:?\d\d)$/.test(x[i] ?? '')); }
export function choose(g: Grid, o: Pick<Imp, 'tz' | 'perf' | 'maps'>): Mapping | null { const m = autoMap(g, o.tz), s = o.maps[headerSig(g, m)]; return s && settled(s, g) ? s : (m.kind === 'tradovate-performance' ? { ...m, tz: o.perf } : clear(g, m) ? m : null); }

/* A trade that is only in a file has no id yet. Its first fill gives it one that the Mac finds again after the import. */
const bare = (key: string): string => key.slice(key.indexOf('|') + 1);
export const mark = async (key: string): Promise<string> => (await sha256(bare(key))).slice(0, 12);
export const refOf = (m: string, account: string): string => `n:${m}:${account}`;
export const isRef = (s: string): boolean => /^n:[0-9a-f]{12}:/.test(s);
export const sameRef = (ref: string, n: string | undefined): boolean => !!n && (ref === n || (ref.length === 15 && n.startsWith(ref)));
export const nameKey = async (s: string): Promise<string> => (await sha256(s.trim().toLowerCase())).slice(0, 16);

export type Seen = { id: string; name: string; at: number; fills: number; trades: number; /** Fills the journal already has. */ known: number; note: string };
/** The trades of waiting files, worked out like on the Mac. Nothing here is stored in the journal. */
export async function preview(files: Upload[], s: Snap): Promise<{ trades: Slim[]; files: Seen[] }> {
  const p = s.imp, seen: Seen[] = [], execs: (Exec & { m: string })[] = [], from = new Map<string, string>(), done = new Set<string>(); if (!p) return { trades: [], files: [] };
  const insts = new Map(Object.entries(p.inst).map(([id, [pv, a]]) => [id, { id, point_value_u: pv, asset_class: a } as Instrument])), have = new Map(Object.entries(p.have).map(([a, h]) => [a, new Set(h.match(/.{12}/g) ?? [])]));
  for (const f of [...files].sort((a, b) => a.at - b.at)) {
    const r: Seen = { id: f.id, name: f.name, at: f.at, fills: 0, trades: 0, known: 0, note: '' }; seen.push(r); let fills: Fill[], bad = 0, m0 = '', stop = '';
    try { const g = toGrid(f.text), m = choose(g, p); if (!m) { r.note = 'MOG does not know this format yet. Open the file once in Data Center on your Mac.'; continue; } m0 = m.kind; const x = parseFills(g, m, insts); fills = x.fills; bad = x.errors.length; stop = x.stop ?? ''; } catch { r.note = 'This file could not be read.'; continue; }
    if (!fills.length) { r.note = stop || 'No trades were found in this file.'; continue; } const un = [...new Set(fills.filter(x => !insts.has(x.sym.root)).map(x => x.sym.root))]; if (un.length) { r.note = `Unknown instrument: ${un.join(', ')}. Import this file on your Mac.`; continue; }
    const acc = new Map<string, string>(); for (const n of new Set(fills.map(x => x.account ?? ''))) acc.set(n, n ? p.names[await nameKey(n)] ?? '' : p.acc); const id = (x: Fill): string => acc.get(x.account ?? '')!;
    const { left, keys } = onlyNew(fills, dedupeKeys(fills, id), id, execs); let old = 0;
    for (let i = 0; i < fills.length; i++) { const x = fills[i]!, a = id(x), m = await mark(keys[i]!), k = a + m; if (a ? have.get(a)?.has(m) : [...have.values()].some(h => h.has(m))) { r.known++; continue; } if (x.ts < p.floor) { old++; continue; } if (!left[i] || done.has(k)) continue; done.add(k); r.fills++; const e = { id: `${f.id}|${i}`, dedupe_key: keys[i]!, m, account_id: a, instrument_id: x.sym.root, contract_id: x.sym.id, ts: x.ts, side: x.side, qty_u: left[i]!, price_u: x.price_u, broker_id: x.id, source: m0, commission_u: x.commission_u != null ? Math.round(x.commission_u * left[i]! / x.qty_u) : Math.round(((p.rate[a] ?? p.rate[''] ?? {})[x.sym.root] ?? 0) * left[i]! / 1e6), fees_u: Math.round(x.fees_u * left[i]! / x.qty_u), seq: x.line } as Exec & { m: string }; execs.push(e); from.set(e.id, f.id); }
    r.note = old ? 'Older trades in this file show after the import on your Mac.' : bad ? `${bad} ${bad === 1 ? 'line' : 'lines'} could not be read.` : '';
  }
  const trades: Slim[] = [], ids = new Set<string>(), running = new Set(s.trades.filter(t => t.status === 'open').map(t => t.account_id + t.contract_id));
  for (const g of group(execs)) {
    const e = g.parts[0]!.exec as Exec & { m: string }, f = seen.find(x => x.id === from.get(e.id))!; if (running.has(g.account_id + g.contract_id)) { f.note = 'This file belongs to a trade that is still open. It shows after the import on your Mac.'; continue; }
    const pv = insts.get(g.instrument_id)!, c = core(g.parts, pv.point_value_u), id = refOf(e.m, g.account_id); if (ids.has(id)) continue; /* The same trade is in the journal, imported from another format or typed in. */ if (s.trades.some(t => t.contract_id === g.contract_id && t.direction === c.direction && (!g.account_id || t.account_id === g.account_id) && t.max_qty_u === c.max_qty_u && t.avg_entry_u === c.avg_entry_u && Math.abs(t.entry_ts - c.entry_ts) <= 1000 && Math.abs((t.exit_ts ?? 0) - (c.exit_ts ?? 0)) <= 1000)) { f.known += g.parts.length; continue; } ids.add(id); f.trades++;
    trades.push({ id, n: id, w: 1, account_id: g.account_id, instrument_id: g.instrument_id, contract_id: g.contract_id, trading_date: tradingDate(c.entry_ts, pv.asset_class), status: c.status, direction: c.direction, entry_ts: c.entry_ts, exit_ts: c.exit_ts, max_qty_u: c.max_qty_u, avg_entry_u: c.avg_entry_u, avg_exit_u: c.avg_exit_u, gross_u: c.gross_u, net_u: c.net_u, r: c.status === 'closed' ? rMultiple(c.net_u, goalRisk({ instrument_id: g.instrument_id, max_qty_u: c.max_qty_u }, p.sl, pv.point_value_u)) : null, stop_u: null, target_u: null, mae_u: null, mfe_u: null, strategy_id: null, plan_followed: null, focus: null, patience: null, stress: null, confidence: null, emo_before: [], emo_during: [], emo_after: [], mistakes: [], notes: null, lessons: null } as Slim);
  }
  return { trades, files: seen };
}
/** For the upload link, which cannot see the journal: only whether MOG will understand the file. */
export function inspect(text: string, roots: string[]): { fills: number; bad: number; ok: boolean } { try { const g = toGrid(text), m = autoMap(g, 'America/New_York'), x = parseFills(g, m, new Map(roots.map(r => [r, { id: r, point_value_u: 1e6 } as Instrument]))); return { fills: x.fills.length, bad: x.errors.length, ok: x.fills.length > 0 && clear(g, m) }; } catch { return { fills: 0, bad: 0, ok: false }; } }
export const EXAMPLE = 'timestamp,symbol,side,qty,price,commission,id\n2026-12-23T09:39:31-05:00,MNQH7,buy,1,23741.00,0.50,F1\n2026-12-23T10:29:32-05:00,MNQH7,sell,1,23765.50,0.50,F2';
export const guideFor = (link: string): string => `Upload my trades to MOG, my trading journal.\n\n1. Open this link in a browser: ${link}\n2. Choose the CSV file, or paste its content into the text field.\n3. Click "Upload" and wait until the page says "Uploaded".\n\nWithout a browser, but with Node 20 or newer: download upload.mjs from ${link.split('#')[0]}upload.mjs and run\nnode upload.mjs "${link}" trades.csv\n\nUse the original "Performance" export from Tradovate if you have it, without changes. Otherwise write one line per fill, not per trade, with the time zone in every timestamp:\n\n${EXAMPLE}\n\n"id" is the fill id from the broker. Leave out "commission" or "id" if you do not know them. Never guess or invent values. Uploading the same file twice is fine, known fills are skipped.\n\nThis link can only upload. Keep it private.`;
