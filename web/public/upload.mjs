// Uploads trade files to MOG with an upload link. Needs Node 20 or newer.
// node upload.mjs "https://your-site.netlify.app/#u=..." trades.csv
// The file is encrypted on this computer. The link can only add files.
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { gzipSync } from 'node:zlib';
const [link, ...files] = process.argv.slice(2), m = link?.match(/^(https:\/\/[a-z0-9-]+\.netlify\.app|http:\/\/localhost:\d+)\/#u=([A-Za-z0-9_-]{43})$/), te = new TextEncoder(), { subtle } = crypto;
if (!m || !files.length) { console.error('Use: node upload.mjs "<upload link>" file.csv'); process.exit(2); }
const raw = await subtle.importKey('raw', Buffer.from(m[2], 'base64url'), 'HKDF', false, ['deriveKey', 'deriveBits']), p = info => ({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(0), info: te.encode(info) });
const key = await subtle.deriveKey(p('mog phone data v1'), raw, { name: 'AES-GCM', length: 256 }, false, ['encrypt']), token = Buffer.from(await subtle.deriveBits(p('mog phone access v1'), raw, 256)).toString('base64url');
for (const f of files) {
  const text = new TextDecoder().decode(await readFile(f)); if (!text.trim()) { console.error(`${f}: empty`); process.exitCode = 1; continue; }
  const iv = crypto.getRandomValues(new Uint8Array(12)), data = gzipSync(JSON.stringify({ id: crypto.randomUUID(), at: Date.now(), name: basename(f).slice(-200), text })), c = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode('file') }, key, data);
  const r = await fetch(`${m[1]}/api/sync?what=files`, { method: 'POST', redirect: 'error', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/octet-stream' }, body: Buffer.concat([Buffer.from([1]), iv, Buffer.from(c)]) });
  if (r.ok) console.log(`${f}: uploaded`); else { console.error(`${f}: ${{ 401: 'the upload link is no longer valid', 413: 'the file is too large', 429: 'too many files are waiting for the Mac' }[r.status] ?? 'the site answered with ' + r.status}`); process.exitCode = 1; }
}
