import { create } from 'zustand';
import type { Json, Trade } from '../core/types.ts';
import { fileName, isRef, isUpload, mark, nameKey, refOf, sameRef, type Imp } from '../core/upload.ts';
import { accept, derive, fromB64, isEdit, newKey, pack, seal, sha256, slim, toB64, unseal, uploadKey, type Edit, type Keys, type Slim, type Snap } from '../core/phone.ts';
import { toU } from '../core/money.ts';
import { DAY, MIN } from '../core/time.ts';
import { burst, call, mutate, q, uid } from './db.ts';
import { costRate, importTrades, loadBars, macZone, notify, patchTrades } from './journal.ts';
import { get, set, setSetting, toast } from './store.ts';
export const usePhone = create<{ busy: boolean; error: string }>(() => ({ busy: false, error: '' }));
let keys: { raw: string; k: Keys } | null = null, sentHash = '', busy = false, again = false; const bars = new Map<string, Pick<Slim, 'b' | 'b0'>>();
const load = async (): Promise<{ raw: string; k: Keys } | null> => { if (keys) return keys; const raw = await call<string | null>('phone_key'); return raw ? keys = { raw, k: await derive(raw) } : null; };
export const phoneLink = async (): Promise<string | null> => { const k = await load(); return k && get().s.phoneSite ? `https://${get().s.phoneSite}/#k=${k.raw}` : null; };
const WHY: Record<number, string> = { 401: 'This site belongs to another key. Use a new Netlify site, or delete the stored data in Netlify under Blobs.', 404: 'This version of MOG is not on your site yet. Upload the new web version to Netlify.', 413: 'The journal is too large for the phone.', 503: 'Netlify has paused the site. The free credits of this month may be used up.' };
export const keysNow = async (): Promise<Keys> => { const k = await load(); if (!k) throw Error('There is no key yet.'); return k.k; }, forgetKeys = (): void => { keys = null; };
/** The plain answer of the site. arg: v is a version, id the name of a piece. */
export async function http(method: string, what: string, arg: { v?: string; id?: string }, body?: Uint8Array): Promise<{ status: number; body: Uint8Array<ArrayBuffer>; version: number }> { const r = await call<{ status: number; body: string; version?: string }>('phone_sync', { method, what, token: (await keysNow()).token, body: body ? toB64(body) : null, v: arg.v ?? null, id: arg.id ?? null }); return { status: r.status, body: fromB64(r.body), version: +(r.version ?? 0) }; }
async function ask(method: string, what: string, body?: Uint8Array): Promise<Uint8Array<ArrayBuffer>> { const k = await load(); if (!k) throw Error('There is no key yet.'); const r = await call<{ status: number; body: string }>('phone_sync', { method, what, token: k.k.token, body: body ? toB64(body) : null, v: null, id: null }); if (r.status < 200 || r.status > 299) throw Object.assign(Error(WHY[r.status] ?? `Netlify answered with ${r.status || 'nothing'}.`), { status: r.status }); return fromB64(r.body); }

const marks = new Map<string, string>(), markOf = async (k: string): Promise<string> => { let m = marks.get(k); if (!m) marks.set(k, m = await mark(k)); return m; };
/** The name of the first fill of every recent trade. Changes made before an import find their trade by it. */
async function firsts(): Promise<Map<string, string>> { const l = [...get().trades].sort((a, b) => b.entry_ts - a.entry_ts).slice(0, 300).map(t => t.id), out = new Map<string, string>(); if (!l.length) return out; for (const r of await q(`SELECT te.trade_id t,e.dedupe_key k,e.account_id a FROM trade_executions te JOIN executions e ON e.id=te.execution_id WHERE te.trade_id IN (${l.map((_, i) => '?' + (i + 1)).join(',')}) ORDER BY e.ts,e.seq,e.id`, l)) if (!out.has(r.t)) out.set(r.t, refOf(await markOf(r.k), r.a)); return out; }
const KEEP = 4000;
/** What the web version needs to show an uploaded file before this Mac has imported it. */
async function importInfo(): Promise<Imp> {
  const s = get(), acc = s.accounts.filter(a => !a.archived), rows = await q('SELECT dedupe_key k,account_id a,ts FROM executions WHERE deleted_at IS NULL ORDER BY ts DESC,id LIMIT ' + KEEP), have: Record<string, string> = {}, names: Record<string, string> = {}, rate: Imp['rate'] = {}, maps: Imp['maps'] = {}; for (const r of rows) have[r.a] = (have[r.a] ?? '') + await markOf(r.k);
  for (const a of acc) for (const n of [a.name, a.external_id]) if (n) names[await nameKey(n)] = a.id; for (const r of await q('SELECT header_sig h,mapping m FROM import_mappings ORDER BY created_at')) if (r.h) maps[r.h] = JSON.parse(r.m);
  const inst = Object.fromEntries([...s.instruments.values()].map(i => [i.id, [i.point_value_u, i.asset_class] as [number, string]])); for (const a of ['', ...acc.map(x => x.id as string)]) rate[a] = Object.fromEntries([...s.instruments.values()].flatMap(i => { const r = costRate(i, a); return r ? [[i.id, r.u]] : []; }));
  const [z] = await q("SELECT raw_tz z FROM executions WHERE source='tradovate-performance' AND deleted_at IS NULL ORDER BY ts DESC LIMIT 1"), stuck = (await call<Json[]>('list_dir', { rel: 'Imports/Trades' }).catch(() => [])).map(f => f.name as string).sort();
  return { tz: s.s.importTz, perf: z?.z || macZone(), maps, acc: s.s.importAccount || (acc.length === 1 ? acc[0]!.id : ''), names, inst, rate, sl: s.s.slPts, have, floor: rows.length === KEEP ? rows.at(-1)!.ts : 0, stuck };
}
/** Trades, labels and day notes. Fills, API keys, account numbers, screenshots and import files stay on the Mac. */
export async function snapshot(): Promise<Omit<Snap, 'at'>> {
  const s = get(), out = new Set(s.s.excluded), trades = [...s.trades].sort((a, b) => a.entry_ts - b.entry_ts).map(t => { const x = slim(t); return out.has(t.id) ? { ...x, x: 1 as const } : x; });
  const first = await firsts(); for (const t of trades) { const n = first.get(t.id); if (n) t.n = n; }
  for (const t of trades.slice(-80)) { if (!t.exit_ts) continue; const k = `${t.id}${t.entry_ts}${t.exit_ts}`; let b = bars.get(k); if (!b) { const l = await loadBars(t.contract_id, t.entry_ts - 25 * MIN, t.exit_ts + 15 * MIN); if (l.length >= 5) bars.set(k, b = { b: pack(l), b0: l[0]!.t }); } if (b) Object.assign(t, b); }
  const days: Record<string, Json> = {}; for (const r of await q("SELECT day,post FROM journal_entries WHERE period='day' ORDER BY day")) { const { well, wrong, emotions, tomorrow, followed, done } = JSON.parse(r.post), p = Object.fromEntries(Object.entries({ well, wrong, emotions, tomorrow, followed, done }).filter(x => x[1] != null)); if (Object.keys(p).length) days[r.day] = p; }
  const nm = (l: Json[]): { id: string; name: string }[] => l.map(x => ({ id: x.id, name: x.name })), lab = (k: string): Json[] => s.labels.filter(x => x.kind === k && !x.archived);
  return { v: 1, acks: s.s.phoneAcks, be_u: toU(s.s.be), colors: { accent: s.s.accent, profit: s.s.profit, loss: s.s.loss }, emotions: nm(lab('emotion')), mistakes: lab('mistake').map(x => ({ id: x.id, name: x.name, builtin: x.builtin })), accounts: nm(s.accounts), strategies: nm(s.strategies), trades, days, up: s.s.phoneUp, imp: await importInfo() };
}
/** Writes changes from the phone like changes made here: checked, logged and undoable. Returns the ids that are settled. */
export async function applyEdits(l: Edit[]): Promise<{ ids: string[]; n: number }> {
  const seen = new Set(get().s.phoneAcks), emo = new Set(get().labels.filter(x => x.kind === 'emotion').map(x => x.id as string)), mis = new Set(get().labels.filter(x => x.kind === 'mistake').map(x => x.id as string)), ids: string[] = [], first = l.some(e => isRef(e.ref)) ? [...await firsts()] : []; let n = 0;
  for (const e of l) {
    if (seen.has(e.id)) { ids.push(e.id); continue; }
    if (e.k === 't') { const id = isRef(e.ref) ? first.find(x => sameRef(e.ref, x[1]))?.[0] : e.ref, t = get().trades.find(x => x.id === id); /* Its file is not imported yet. The change waits up to two weeks. */ if (!t && isRef(e.ref) && Date.now() - e.at < 14 * DAY) continue; if (t) { const p = accept(e, t, emo, mis); if (Object.keys(p).length) { burst.id = 'phone' + e.id; let r; try { r = patchTrades([t.id], 'From the web version', () => p as Partial<Trade>, true); } finally { burst.id = ''; } if (!await r) throw Error('A change from the web version could not be saved.'); n++; } } }
    else { const [r] = await q("SELECT id,post FROM journal_entries WHERE period='day' AND day=?1", [e.ref]), post = r ? JSON.parse(r.post) : {}, p = accept(e, post, emo, mis); if (Object.keys(p).length) { await mutate('From the web version', [{ t: 'journal_entries', id: r?.id ?? uid(), set: { period: 'day', day: e.ref, post: { ...post, ...p }, updated_at: Date.now() } }]); set(s => ({ dataRev: s.dataRev + 1 })); n++; } }
    ids.push(e.id); seen.add(e.id);
  }
  return { ids, n };
}
/** Imports uploaded files. One that needs the user goes to the watched folder, where MOG says what is missing. Only then does it leave the site. */
async function takeFiles(l: { k: string; b: string }[]): Promise<void> {
  const raw = (await load())!.raw, n = Math.abs(get().s.phoneUp), ks = [keys!.k, ...await Promise.all([n, n - 1, n - 2].filter(x => x > 0).map(async x => derive(await uploadKey(raw, x))))]; let fills = 0, trades = 0, bad = 0, same = 0; const ids: string[] = [], imports: string[] = [];
  for (const x of l) { let u: unknown; for (const k of ks) try { u = await unseal<unknown>(k, 'file', fromB64(x.b)); break; } catch { /* another key */ } if (!isUpload(u)) { bad++; continue; } const by = new TextEncoder().encode(u.text), name = fileName(u); try { const r = await importTrades(name, by); fills += r.fills; trades += r.trades; ids.push(...r.ids); if (r.import) imports.push(r.import); if (!r.fills) same++; } catch { await call('file_write', { rel: `Imports/Trades/${name}`, data: toB64(by) }); } }
  if (same && !fills) toast(same === 1 ? 'An uploaded file held only trades you already have. Nothing was added.' : `${same} uploaded files held only trades you already have. Nothing was added.`, 'info');
  if (fills) void notify('Trades imported', `${trades} ${trades === 1 ? 'trade' : 'trades'} from the web version`, { label: 'See them', run: () => set({ modal: 'landed', modalArg: { ids, imports } }) }); if (bad) toast('An uploaded file could not be read and was left out.', 'error');
}
async function once(): Promise<void> {
  const k = (await load())!.k; let items: { k: string; b: string }[] = [];
  try { const read = async (w: string): Promise<void> => { items = JSON.parse(new TextDecoder().decode(await ask('GET', w)) || '[]'); }; try { await read('box'); } catch (e) { /* An older version is still on the site. */ if ((e as { status?: number }).status !== 404) throw e; await read('inbox'); } } catch (e) { if ((e as { status?: number }).status !== 401 || get().s.phoneLast) throw e; }
  const files = items.filter(x => x.k.startsWith('f/')), held = new Set<string>(), of = new Map<string, string[]>(); if (files.length) await takeFiles(files);
  const edits: Edit[] = []; let bad = 0; for (const x of items) if (!x.k.startsWith('f/')) try { const l = await unseal<unknown>(k, 'edit', fromB64(x.b)), e = (Array.isArray(l) ? l : []).filter(isEdit); edits.push(...e); of.set(x.k, e.map(y => y.id)); } catch { bad++; }
  if (edits.length) { const { ids, n } = await applyEdits(edits.sort((a, b) => a.at - b.at)); const ok = new Set(ids); for (const [key, l] of of) if (l.some(x => !ok.has(x))) held.add(key); setSetting('phoneAcks', [...new Set([...get().s.phoneAcks, ...ids])].slice(-500)); if (n) toast(n === 1 ? '1 change from the web version' : `${n} changes from the web version`, 'info'); }
  if (bad) toast('Some changes from the web version could not be read and were left out.', 'error');
  const snap = await snapshot(), h = await sha256(JSON.stringify(snap)); if (h !== sentHash) { await ask('PUT', 'snap', await seal(k, 'snap', { ...snap, at: Date.now() })); sentHash = h; }
  const gone = items.filter(x => !held.has(x.k)).map(x => x.k); if (gone.length) await ask('DELETE', files.length ? 'box' : 'inbox', new TextEncoder().encode(JSON.stringify(gone))); if (h === sentHash) setSetting('phoneLast', Date.now());
}
let last = 0;
/** Every minute while MOG is in front, every five minutes in the background. */
export async function phonePass(force = false): Promise<void> {
  if (!get().s.phone || !get().s.phoneSite) return; if (busy) { again ||= force; return; } if (!force && Date.now() - last < (document.hidden ? 5 : 1) * MIN - 5000) return; busy = true; last = Date.now(); usePhone.setState({ busy: true });
  try { await once(); usePhone.setState({ error: '' }); } catch (e) { usePhone.setState({ error: String((e as Error).message ?? e) }); } finally { busy = false; usePhone.setState({ busy: false }); } if (again) { again = false; await phonePass(true); }
}
export async function phoneOn(site: string): Promise<void> { if (!await load()) { const raw = newKey(); await call('secret_set', { name: 'phone', value: raw }); keys = { raw, k: await derive(raw) }; } if (site !== get().s.phoneSite) setSetting('phoneLast', 0); setSetting('phoneSite', site); setSetting('phone', true); sentHash = ''; await settled(); await phonePass(true); }
/** A link that can add trade files and nothing else. Every new one replaces the last. */
export const uploadLink = async (): Promise<string | null> => { const k = await load(), n = get().s.phoneUp; return k && n > 0 ? `https://${get().s.phoneSite}/#u=${await uploadKey(k.raw, n)}` : null; };
export async function uploadOn(): Promise<void> { const k = await load(); if (!k) throw Error('Connect the web version first.'); const n = Math.abs(get().s.phoneUp) + 1; await ask('PUT', 'up', new TextEncoder().encode(await sha256((await derive(await uploadKey(k.raw, n))).token))); setSetting('phoneUp', n); await phonePass(true); }
export async function uploadOff(): Promise<void> { await ask('DELETE', 'up'); setSetting('phoneUp', -Math.abs(get().s.phoneUp)); }
/** The setting has to be in the database before the native side asks for it. */
const settled = async (): Promise<void> => { for (let i = 0; i < 40; i++) { const r = await q("SELECT key,value FROM settings WHERE key IN ('phone','phoneSite')"); if (r.some(x => x.key === 'phone' && x.value === String(get().s.phone)) && r.some(x => x.key === 'phoneSite' && x.value === JSON.stringify(get().s.phoneSite))) return; await new Promise(f => setTimeout(f, 50)); } };
/** A lost phone: everything on the site is deleted and the old key stops working. */
export async function phoneNewKey(): Promise<void> { const raw = newKey(), k = await derive(raw); await ask('PUT', 'owner', new TextEncoder().encode(await sha256(k.token))); await call('secret_set', { name: 'phone', value: raw }); keys = { raw, k }; setSetting('phoneUp', -Math.abs(get().s.phoneUp)); sentHash = ''; await phonePass(true); }
export async function phoneOff(wipe: boolean): Promise<void> { if (wipe) { await ask('DELETE', 'all'); setSetting('phoneUp', -Math.abs(get().s.phoneUp)); await call('secret_delete', { name: 'phone' }); keys = null; setSetting('phoneLast', 0); if (get().s.syncVia !== 'icloud') setSetting('full', false); } setSetting('phone', false); sentHash = ''; usePhone.setState({ error: '' }); }
