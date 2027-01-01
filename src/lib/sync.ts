import { create } from 'zustand';
import type { Json } from '../core/types.ts';
import { blobId, derive, fromB64, newKey, readKey, seal, siteOf, toB64, unseal, type Keys } from '../core/phone.ts';
import { alike, empty, keyOf, LOCAL, merge, steps, suspicious, TABLES, trades, type Rows, type State } from '../core/sync.ts';
import { b64, batch, call, exclusive, onWrite, q, unb64 } from './db.ts';
import { forgetKeys, http, keysNow } from './phone.ts';
import { get, here, onPhone as ios, refresh, reloadSettings, set, setSetting } from './store.ts';
/** The whole journal on Mac and iPhone. Both hold everything and work without a connection; the encrypted copy between them lies in the user's own iCloud or on their own Netlify site. */
export const useSync = create<{ busy: boolean; error: string; note: string; at: number; ask: boolean }>(() => ({ busy: false, error: '', note: '', at: 0, ask: false }));
const put = useSync.setState, FILE = 'Sync/base.json', WEEK = 604800000, PART = 3_000_000;
/** n: number of the shared copy, s: that copy, c: candles this device had at that time. */
type Base = { n: number; at: number; s: State; c: Record<string, string> };
let base: Base | null | undefined;
const loadBase = async (): Promise<Base | null> => { if (base !== undefined) return base; try { base = JSON.parse(new TextDecoder().decode(unb64(await call<string>('file_read', { rel: FILE })))); if (base) put({ at: base.at }); } catch { base = null; } return base ?? null; };
const saveBase = async (b: Base | null): Promise<void> => { base = b; await call('file_write', { rel: FILE, data: b64(new TextEncoder().encode(JSON.stringify(b))) }); if (b) put({ at: b.at }); };

const SUMS = { candles: `SELECT contract_id c,ts/${WEEK} w,count(*) n,sum((ts/60000%9973)*CAST(round(c*100) AS INTEGER)) a,sum(CAST(round((o+h+l)*100) AS INTEGER)) b,CAST(round(sum(v)) AS INTEGER) d FROM candles GROUP BY 1,2`, flow: `SELECT contract_id c,ts/${WEEK} w,count(*) n,sum((ts/60000%9973)*CAST(round(price*100) AS INTEGER)) a,CAST(round(sum(bid)) AS INTEGER) b,CAST(round(sum(ask)) AS INTEGER) d FROM flow GROUP BY 1,2` } as const;
let sums: { k: string; v: Record<string, string> } | null = null;
/** A short check sum for every week of candles and order flow. It is worked out again only after new market data arrived. */
async function pieces(): Promise<Record<string, string>> { const [r] = await q("SELECT (SELECT count(*)||'.'||coalesce(max(updated_at),0) FROM market_data_coverage)||'|'||(SELECT count(*)||'.'||coalesce(max(updated_at),0) FROM flow_coverage) k"); if (sums?.k === r!.k) return { ...sums!.v }; const v: Record<string, string> = {}; for (const t of ['candles', 'flow'] as const) for (const x of await q(SUMS[t])) v[`${t}|${x.c}|${x.w}`] = [x.n, x.a, x.b, x.d].join('.'); sums = { k: r!.k, v }; return { ...v }; }
async function readLocal(): Promise<State> {
  const s = empty(); s.schema = (await q<{ user_version: number }>('PRAGMA user_version'))[0]!.user_version;
  for (const t of TABLES) { const o: Rows = {}; for (const r of await q(`SELECT * FROM ${t}`)) if (t !== 'settings' || !LOCAL.has(r.key)) o[keyOf(t, r)] = r; s.t[t] = o; }
  const p = Object.values(s.t.attachments!).filter(a => a.deleted_at == null).flatMap(a => [a.path, a.thumb_path].filter(Boolean) as string[]), n = p.length ? await call<(number | null)[]>('file_sizes', { rels: p }) : []; p.forEach((x, i) => { if (n[i] != null) s.f[x] = n[i]!; }); return s;
}
/* The mailboxes: iCloud, Google Drive or the own site. Each has a key of its own, so one never opens the other. */
export type Via = 'icloud' | 'google'; const via = (): Via | '' => get().s.syncVia; export const CLOUD: Record<Via, string> = { icloud: 'iCloud', google: 'Google' };
export const viaCloud = (): boolean => via() !== ''; const cloudIs = (): string => CLOUD[via() || 'icloud']; let cloudKey: Keys | null = null;
export type Account = { state: 'ok' | 'none' | 'restricted' | 'wait' | 'missing' | 'setup'; user: string | null; /** The address, only to show it. */ name?: string | null };
export const account = (v: Via): Promise<Account> => call<Account>(`${v}_status`);
const keyNow = async (): Promise<Keys> => { if (!viaCloud()) return keysNow(); if (cloudKey) return cloudKey; const raw = await call<string | null>(`${via()}_key`); if (!raw) throw Error(`Sign in with ${cloudIs()} again.`); return cloudKey = await derive(raw); };
const ask: typeof http = async (method, what, arg, body) => { if (!viaCloud()) return http(method, what, arg, body); const r = await call<{ status: number; body: string; version?: string | null }>(`${via()}_sync`, { method, what, body: body ? toB64(body) : null, v: arg.v ?? null, id: arg.id ?? null }); return { status: r.status, body: fromB64(r.body), version: +(r.version ?? 0) }; };
/* Pieces in the mailbox. Every piece is encrypted, and its name says nothing. */
const WHY = 'This version of MOG is not on your site yet. Upload the new web version to Netlify.';
async function up(name: string, v: unknown): Promise<void> { const k = await keyNow(), r = await ask('PUT', 'blob', { id: await blobId(k, name) }, await seal(k, 'blob', v)); if (r.status !== 204) throw Error(r.status === 404 && !viaCloud() ? WHY : `A part of the journal could not be sent (${r.status}).`); }
async function down<T>(name: string): Promise<T | null> { const k = await keyNow(), r = await ask('GET', 'blob', { id: await blobId(k, name) }); if (r.status === 404) return null; if (r.status !== 200) throw Error(`A part of the journal could not be loaded (${r.status}).`); return unseal<T>(k, 'blob', r.body); }
const split = (x: string): [string, string, number] => { const [t, c, w] = x.split('|') as [string, string, string]; return [t, c, +w * WEEK]; }, STEP = 60000;
/** Sends one week. Returns the name under which the others find it: check sum and number of parts. */
async function sendPiece(key: string, sum: string): Promise<string> { const [t, c, a] = split(key), rows = (await q(t === 'flow' ? 'SELECT ts,price,bid,ask FROM flow WHERE contract_id=?1 AND ts>=?2 AND ts<?3 ORDER BY ts,price' : 'SELECT ts,o,h,l,c,v,src FROM candles WHERE contract_id=?1 AND ts>=?2 AND ts<?3 ORDER BY ts', [c, a, a + WEEK])).map(r => Object.values(r)); const n = Math.ceil(rows.length / STEP) || 1; for (let i = 0; i < n; i++) await up(`${key}|${sum}|${i}`, rows.slice(i * STEP, (i + 1) * STEP)); return `${sum}#${n}`; }
async function takePiece(key: string, v: string, whole: boolean): Promise<boolean> {
  const [t, c, a] = split(key), [sum, n] = v.split('#') as [string, string], rows: number[][] = []; for (let i = 0; i < +n; i++) { const p = await down<number[][]>(`${key}|${sum}|${i}`); if (!p) return false; for (const r of p) rows.push(r); }
  if (t === 'flow') await call('db_batch', { stmts: [...(whole ? [{ sql: 'DELETE FROM flow WHERE contract_id=?1 AND ts>=?2 AND ts<?3', params: [c, a, a + WEEK] }] : []), { sql: "INSERT OR REPLACE INTO flow SELECT ?1,json_extract(value,'$[0]'),json_extract(value,'$[1]'),json_extract(value,'$[2]'),json_extract(value,'$[3]') FROM json_each(?2)", params: [c, JSON.stringify(rows)] }] });
  else for (const src of new Set(rows.map(r => r[6]!))) await call('put_candles', { contract: c, rows: rows.filter(r => r[6] === src).map(r => r.slice(0, 6)), src }); return true;
}
async function sendFile(rel: string, size: number): Promise<void> { const all = unb64(await call<string>('file_read', { rel })); for (let i = 0; i === 0 || i * PART < size; i++) await up(`file|${rel}|${i}`, b64(all.subarray(i * PART, (i + 1) * PART))); }
async function takeFile(rel: string, size: number): Promise<boolean> { if (!/^(Screenshots|Attachments)\/[\w-]+\/[\w.-]+$/.test(rel)) return false; const out = new Uint8Array(size); let at = 0; for (let i = 0; i === 0 || i * PART < size; i++) { const p = await down<string>(`file|${rel}|${i}`); if (p == null) return false; const b = unb64(p); out.set(b.subarray(0, size - at), at); at += b.length; } if (at !== size) return false; await call('file_write', { rel, data: b64(out) }); return true; }

/** A cloud takes a moment for every piece, so four travel at once. The site gets them one by one. */
const each = async <T,>(l: T[], say: string, f: (x: T) => Promise<void>): Promise<void> => { let i = 0; const run = async (): Promise<void> => { while (i < l.length) { const x = l[i++]!; put({ note: `${say}, ${i} of ${l.length}` }); try { await f(x); } catch (e) { i = l.length; throw e; } } }; const all = await Promise.allSettled(Array.from({ length: viaCloud() ? 4 : 1 }, run)); for (const x of all) if (x.status === 'rejected') throw x.reason; };
const SET = (): string => ios() ? `Open Settings on this ${here()}, tap your name at the top and sign in` : 'Open System Settings on this Mac and sign in at the top left';
const ACCOUNT: Record<Exclude<Account['state'], 'ok'>, () => string> = { setup: () => 'The client file from Google is missing on this computer.', none: () => via() === 'google' ? 'Sign in with Google again.' : `This ${here()} is not signed in to iCloud. ${SET()}, then try again here.`, restricted: () => `iCloud is restricted on this ${here()}.`, wait: () => 'iCloud does not answer at the moment. Check your connection and try again.', missing: () => 'This build of MOG is not allowed to use iCloud.' };
type Force = 'mine' | 'theirs' | null;
async function once(local: boolean, force: Force): Promise<void> {
  const b0 = await loadBase(); if (local && b0 && !force) { const l = await readLocal(), c = await pieces(), a = Object.keys({ ...c, ...b0.c }).every(k => c[k] === b0.c[k]); if (a && alike({ ...l, c: b0.s.c }, { ...b0.s, f: Object.fromEntries(Object.entries(b0.s.f).filter(x => x[0] in l.f)) })) return; }
  const v = via(); if (v) { const a = await account(v); if (a.state !== 'ok') throw Error(ACCOUNT[a.state]()); /* Another person's cloud must never get this journal. */ if (a.user && a.user !== (v === 'google' ? get().s.googleUser : get().s.icloudUser)) throw Error(`This ${here()} now uses another ${v === 'google' ? 'Google' : 'Apple'} Account. Sign out in MOG and sign in again.`); }
  for (let turn = 0; turn < 5; turn++) {
    const b = await loadBase(), k = await keyNow(), r = await ask('GET', 'full', b ? { v: String(b.n) } : {}); let remote: State | null = null, n = b?.n ?? 0;
    if (r.status === 200) { try { remote = await unseal<State>(k, 'full', r.body); } catch { throw Error('The shared journal does not fit the key on this device. Connect it again.'); } n = r.version; } else if (r.status === 204) remote = b!.s; else if (r.status === 409) continue; else if (r.status !== 404) throw Error(viaCloud() ? `${cloudIs()} answered with ${r.status}.` : r.status === 401 ? 'The site does not accept the key on this device. Connect it again.' : r.status === 503 ? 'Netlify has paused the site. The free credits of this month may be used up.' : r.status ? `Netlify answered with ${r.status}.` : 'No connection. Changes stay on this device and are sent later.'); else n = 0;
    let out!: State, tables: string[] = [];
    // Nothing the user types can slip between reading and writing. It waits for a moment and is saved afterwards.
    await exclusive(async () => {
      const l = await readLocal(); if (remote && remote.schema > l.schema) throw Error('Another device uses a newer version of MOG. Update it here too.');
      if (!remote) { if (viaCloud() ? b && !force : false) throw Error(`The copy in ${cloudIs()} was deleted. Sign out in MOG and sign in again to make a new one.`); if (ios() && (!viaCloud() || !trades(l))) throw Error(viaCloud() ? 'Your iCloud has no journal yet. Open MOG on your Mac and sign in with iCloud there first.' : 'Nothing here yet. Open MOG on your Mac and turn on the iPhone and iPad app there.'); out = l; return; }
      const blank = trades(l) === 0 && trades(remote) > 0; if (!force && !blank && suspicious(b?.s ?? null, l)) { put({ ask: true }); throw Error('This journal was replaced or restored. Choose which one counts.'); }
      out = force === 'mine' ? { ...l, c: { ...remote.c }, f: { ...remote.f, ...l.f } } : blank || force === 'theirs' ? { ...remote, t: { ...remote.t, settings: { ...l.t.settings, ...remote.t.settings } } } : merge(b?.s ?? null, l, remote);
      const d = steps(l, out); if (d.st.length) { if (force || (!b && trades(l))) await call('backup_create', { reason: 'before-sync' }); await call('db_batch', { stmts: d.st }); tables = d.tables; }
    });
    if (tables.length) { if (tables.includes('settings')) await reloadSettings(); await refresh(['*']); set(s => ({ dataRev: s.dataRev + 1 })); } sums = null;
    // Candles and pictures. A missing one is tried again next time and does not hold up the rest.
    let have = await pieces(), late = 0; const old = b?.c ?? {}, bare = (x?: string): string | undefined => x?.split('#')[0], get_ = Object.keys(remote?.c ?? {}).filter(x => bare(remote!.c[x]) !== have[x] && (bare(remote!.c[x]) !== old[x] || !have[x]));
    await each(get_, 'Loading candles', async x => { if (!await takePiece(x, remote!.c[x]!, !have[x] || have[x] === old[x])) late++; }); if (get_.length) { sums = null; have = await pieces(); set(s => ({ dataRev: s.dataRev + 1 })); }
    const sizes = Object.keys(out.f), there = sizes.length ? await call<(number | null)[]>('file_sizes', { rels: sizes }) : [], load = sizes.filter((x, j) => there[j] == null && remote?.f[x] != null); await each(load, 'Loading pictures', async x => { if (!await takeFile(x, out.f[x]!)) late++; }); if (load.length) set(s => ({ dataRev: s.dataRev + 1 }));
    const send = Object.keys(have).filter(x => bare(out.c[x]) !== have[x]), stale: [string, string][] = []; await each(send, 'Sending candles', async x => { if (out.c[x]) stale.push([x, out.c[x]!]); const v = await sendPiece(x, have[x]!); out.c = { ...out.c, [x]: v }; });
    const pics = sizes.filter((x, j) => there[j] != null && remote?.f[x] == null); await each(pics, 'Sending pictures', x => sendFile(x, out.f[x]!));
    if (!remote || !alike(out, remote)) { put({ note: 'Sending the journal' }); const w = await ask('PUT', 'full', { v: String(n + 1) }, await seal(k, 'full', out)); if (w.status === 409) continue; if (w.status === 413) throw Error('The journal is too large for the site.'); if (w.status !== 204) throw Error(viaCloud() ? `${cloudIs()} answered with ${w.status}.` : w.status === 404 ? WHY : w.status === 401 ? 'The site does not accept the key on this device. Connect it again.' : w.status ? `Netlify answered with ${w.status}.` : 'No connection. Changes stay on this device and are sent later.'); n++; }
    await saveBase({ n, at: Date.now(), s: out, c: have }); for (const [x, v] of stale) for (let j = 0; j < +(v.split('#')[1] ?? 1); j++) await ask('DELETE', 'blob', { id: await blobId(k, `${x}|${bare(v)}|${j}`) }).catch(() => 0);
    if (late) put({ note: '' }); return;
  }
  throw Error('Another device is saving at the moment. MOG tries again in a minute.');
}
let running = false, again = false, last = 0;
/** local: something was written here. Then the site is only asked if the journal really changed. */
export async function syncPass(o: { local?: boolean; now?: boolean; force?: Force } = {}): Promise<void> {
  const s = get().s; if (!s.full || !(s.phoneSite || s.syncVia) || (useSync.getState().ask && !o.force)) return; if (running) { again = true; return; } if (!o.local && !o.now && !o.force && Date.now() - last < (document.hidden ? 5 : 1) * 60000 - 5000) return;
  running = true; if (!o.local) last = Date.now(); put({ busy: true }); try { await once(!!o.local, o.force ?? null); put({ error: '', ask: false }); } catch (e) { put({ error: String((e as Error).message ?? e) }); } finally { running = false; put({ busy: false, note: '' }); } if (again) { again = false; soon(); }
}
let timer = 0; const soon = (ms = 4000): void => { clearTimeout(timer); timer = window.setTimeout(() => void syncPass({ local: true }), ms); };
onWrite.f = () => { if (get().s.full) soon(); };
/** The phone may be put away at once. What was typed goes out before the system pauses the app. */
document.addEventListener('visibilitychange', () => { if (!get().s.full) return; if (document.hidden) { clearTimeout(timer); void syncPass({ local: true }); } else void syncPass({ now: true }); });
addEventListener('online', () => void syncPass({ now: true }));
const saved = async (k: string, v: unknown): Promise<void> => { for (let i = 0; i < 60; i++) { const [r] = await q('SELECT value FROM settings WHERE key=?1', [k]); if (r?.value === JSON.stringify(v)) return; await new Promise(f => setTimeout(f, 50)); } };
/** On the Mac. Uses the site and the key of the web version. */
export async function fullOn(): Promise<void> { if (viaCloud()) { await saveBase(null); setSetting('syncVia', ''); await saved('syncVia', ''); } setSetting('full', true); await saved('full', true); await syncPass({ now: true }); const e = useSync.getState().error; if (e && !base) { setSetting('full', false); throw Error(e); } }
/** On the iPhone: the link from the Mac holds the address and the key. */
export async function join(link: string): Promise<void> {
  const key = readKey(link), site = siteOf(link); if (!key || !site) throw Error('This is not the link from MOG. Copy it again on your Mac.'); await call('secret_set', { name: 'phone', value: key }); forgetKeys(); await saveBase(null); setSetting('syncVia', ''); setSetting('phoneSite', site); setSetting('backup', 'off'); setSetting('full', true); await saved('phoneSite', site); await saved('full', true); await syncPass({ now: true });
  const e = useSync.getState().error; if (e && !base) { setSetting('full', false); throw Error(e); }
}
/** The same on every device. For iCloud the system already knows the Apple Account, for Google the sign-in page opens in the browser. Neither shows MOG a password. */
export async function cloudIn(v: Via): Promise<void> {
  const g = v === 'google', was = get().s, mine = g ? 'googleUser' : 'icloudUser'; if (!g) { const a = await account(v); if (a.state !== 'ok') throw Error(ACCOUNT[a.state]()); if (!a.user) throw Error(ACCOUNT.wait()); }
  // A running sync over another mailbox ends before the mailbox changes.
  setSetting('full', false); await saved('full', false); while (running) await new Promise(f => setTimeout(f, 100));
  try { await call(`${v}_login`, { fresh: newKey() }); } catch (e) { setSetting('full', was.full); throw Error(String((e as Error).message ?? e)); }
  const a = await account(v), user = a.user ?? ''; if (!user) { setSetting('full', was.full); throw Error(ACCOUNT.wait()); }
  const old = was.syncVia; cloudKey = null; await saveBase(null); put({ error: '', ask: false, at: 0 }); setSetting(mine, user); setSetting('syncVia', v); if (ios()) setSetting('backup', 'off'); setSetting('full', true); await saved(mine, user); await saved('syncVia', v); await saved('full', true); await syncPass({ now: true });
  const e = useSync.getState().error; if (e && !base) { setSetting('full', false); setSetting('syncVia', old === v ? '' : old); await saved('syncVia', old === v ? '' : old); cloudKey = null; if (was.full && old !== v) setSetting('full', true); throw Error(e); }
}
/** wipe: the copy in the cloud goes too. The journal on this device always stays. */
export async function cloudOut(wipe = false): Promise<void> { const v = via(); if (!v) return; setSetting('full', false); await saved('full', false); while (running) await new Promise(f => setTimeout(f, 100)); await call(`${v}_leave`, { wipe }); cloudKey = null; await saveBase(null); setSetting('syncVia', ''); setSetting(v === 'google' ? 'googleUser' : 'icloudUser', ''); put({ error: '', ask: false, at: 0 }); }
export async function leave(): Promise<void> { setSetting('full', false); await saveBase(null); if (ios()) { await call('secret_delete', { name: 'phone' }); forgetKeys(); } put({ error: '', ask: false, at: 0 }); }
