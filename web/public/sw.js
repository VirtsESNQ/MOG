/* Keeps the app itself on the phone so it opens without a connection. The mailbox is never cached here. */
const C = 'mog-app-1';
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(async c => { const r = await fetch('/', { cache: 'no-store' }); const html = await r.clone().text(); await c.put('/', r); await c.addAll([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(m => m[1])); }).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  if (e.request.mode === 'navigate') { e.respondWith((async () => { const c = await caches.open(C); try { const r = await Promise.race([fetch('/', { cache: 'no-cache' }), new Promise((_, no) => setTimeout(() => no(Error('slow')), 2500))]); if (!r.ok) throw Error('down'); const copy = r.clone(); e.waitUntil((async () => { const html = await copy.clone().text(), now = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(m => m[1]); await Promise.all(now.map(async p => { if (!await c.match(p)) await c.add(p); })); await c.put('/', copy); for (const k of await c.keys()) { const p = new URL(k.url).pathname; if (p.startsWith('/assets/') && !now.includes(p)) await c.delete(k); } })()); return r; } catch { return await c.match('/') ?? Response.error(); } })()); return; }
  e.respondWith((async () => { const c = await caches.open(C), hit = await c.match(e.request); if (hit) return hit; const r = await fetch(e.request); if (r.ok) e.waitUntil(c.put(e.request, r.clone())); return r; })());
});
