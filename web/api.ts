/** The mailbox between the Mac and the phone. It holds encrypted bytes and never a key that could open them. */
export type Box = { get(k: string): Promise<Uint8Array | null>; set(k: string, v: Uint8Array): Promise<void>; claim(k: string, v: Uint8Array): Promise<boolean>; del(k: string): Promise<void>; list(prefix: string): Promise<string[]> };
const MAX_SNAP = 4_000_000, MAX_EDIT = 200_000, MAX_INBOX = 400, MAX_FILE = 1_500_000, MAX_FILES = 60, MAX_FULL = 4_400_000, KEEP = 10, H = { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' };
const te = new TextEncoder(), td = new TextDecoder(), say = (status: number, body: BodyInit | null = null, h: Record<string, string> = {}): Response => new Response(body, { status, headers: { ...H, ...h } });
const sha = async (b: Uint8Array): Promise<string> => [...new Uint8Array(await crypto.subtle.digest('SHA-256', b as BufferSource))].map(x => x.toString(16).padStart(2, '0')).join('');
const same = (a: string, b: string): boolean => { let d = a.length ^ b.length; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ (b.charCodeAt(i) || 0); return d === 0; };
export async function handle(q: Request, s: Box): Promise<Response> {
  const u = new URL(q.url), what = u.searchParams.get('what'), token = q.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1]; if (!token) return say(401);
  const me = await sha(te.encode(token)); let own = await s.get('owner');
  // The first Mac to connect owns the site. After that nobody else can read, write or take it over.
  if (!own && q.method === 'PUT' && what === 'snap') { await s.claim('owner', te.encode(me)); own = await s.get('owner'); }
  const up = q.method === 'POST' && what === 'files' ? await s.get('up') : null;
  // The upload link may add a file and nothing else. It cannot read, list or delete.
  if (!own || !(same(td.decode(own), me) || (up && same(td.decode(up), me)))) return say(401);
  const wipe = async (): Promise<void> => { for (const k of ['snap', 'ver', 'up', ...await s.list('in/'), ...await s.list('f/'), ...await s.list('full/'), ...await s.list('b/')]) await s.del(k); };
  const body = async (max: number): Promise<Uint8Array | null> => { if (+(q.headers.get('content-length') ?? 0) > max) return null; const b = new Uint8Array(await q.arrayBuffer()); return b.length && b.length <= max ? b : null; };
  const name = (): string => `${String(Date.now()).padStart(14, '0')}-${crypto.randomUUID()}`;
  const all = async (...from: string[]): Promise<Response> => { const out: { k: string; b: string }[] = []; let n = 0; for (const p of from) for (const k of (await s.list(p)).sort()) { const b = await s.get(k); if (!b) continue; if (out.length && n + b.length > 2_500_000) break; n += b.length; let t = ''; for (let i = 0; i < b.length; i += 8192) t += String.fromCharCode(...b.subarray(i, i + 8192)); out.push({ k, b: btoa(t) }); } return say(200, JSON.stringify(out), { 'content-type': 'application/json' }); };
  /** Shared journals are numbered. A number can be taken once, so two devices never overwrite each other. */
  const fulls = async (): Promise<number[]> => (await s.list('full/')).map(k => +k.slice(5)).filter(Number.isInteger).sort((a, b) => a - b), fk = (n: number): string => 'full/' + String(n).padStart(9, '0'), id = u.searchParams.get('id') ?? '', isId = /^[0-9a-f]{64}$/.test(id);
  switch (`${q.method} ${what}`) {
    case 'GET full': { const n = (await fulls()).at(-1); if (!n) return say(404); if (u.searchParams.get('v') === String(n)) return say(204, null, { 'x-version': String(n) }); const b = await s.get(fk(n)); return b ? say(200, b as BodyInit, { 'content-type': 'application/octet-stream', 'x-version': String(n) }) : say(409); }
    case 'PUT full': { const l = await fulls(), n = +(u.searchParams.get('v') ?? NaN); if (n !== (l.at(-1) ?? 0) + 1) return say(409); const b = await body(MAX_FULL); if (!b) return say(413); if (!await s.claim(fk(n), b)) return say(409); for (const x of l.slice(0, Math.max(0, l.length + 1 - KEEP))) await s.del(fk(x)); return say(204, null, { 'x-version': String(n) }); }
    case 'GET blob': { const b = isId ? await s.get('b/' + id) : null; return b ? say(200, b as BodyInit, { 'content-type': 'application/octet-stream' }) : say(404); }
    case 'PUT blob': { const b = await body(MAX_FULL); if (!isId) return say(400); if (!b) return say(413); await s.set('b/' + id, b); return say(204); }
    case 'DELETE blob': { if (!isId) return say(400); await s.del('b/' + id); return say(204); }
    case 'POST files': { const b = await body(MAX_FILE); if (!b) return say(413); if ((await s.list('f/')).length >= MAX_FILES) return say(429); await s.set('f/' + name(), b); return say(204); }
    case 'GET box': { const r = await all('in/', 'f/'), n = (await fulls()).at(-1); if (n) r.headers.set('x-full', String(n)); return r; }
    case 'PUT up': { const b = await body(64), h = b && td.decode(b); if (!h || !/^[0-9a-f]{64}$/.test(h)) return say(400); await s.set('up', te.encode(h)); return say(204); }
    case 'DELETE up': { await s.del('up'); return say(204); }
    case 'GET snap': { const v = await s.get('ver'); if (!v) return say(404); const ver = td.decode(v); if (u.searchParams.get('v') === ver) return say(204, null, { 'x-version': ver }); const b = await s.get('snap'); return b ? say(200, b as BodyInit, { 'content-type': 'application/octet-stream', 'x-version': await sha(b) }) : say(404); }
    case 'PUT snap': { const b = await body(MAX_SNAP); if (!b) return say(413); await s.set('snap', b); await s.set('ver', te.encode(await sha(b))); return say(204); }
    case 'POST inbox': { const b = await body(MAX_EDIT); if (!b) return say(413); if ((await s.list('in/')).length >= MAX_INBOX) return say(429); await s.set('in/' + name(), b); return say(204); }
    case 'GET inbox': return all('in/');
    case 'DELETE box': case 'DELETE inbox': { const b = await body(60_000); let l: unknown; try { l = JSON.parse(td.decode(b ?? new Uint8Array())); } catch { return say(400); } if (!Array.isArray(l)) return say(400); for (const k of l) if (typeof k === 'string' && /^(in|f)\/[0-9a-f-]+$/.test(k)) await s.del(k); return say(204); }
    case 'PUT owner': { const b = await body(64), h = b && td.decode(b); if (!h || !/^[0-9a-f]{64}$/.test(h)) return say(400); await wipe(); await s.set('owner', te.encode(h)); return say(204); }
    case 'DELETE all': { await wipe(); await s.del('owner'); return say(204); }
    default: return say(404);
  }
}
