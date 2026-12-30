import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { handle } from './api.ts';
import { folderBox } from './devbox.ts';
/** The same mailbox code as on Netlify, for testing on this Mac. */
const mailbox = (): Plugin => { const use = (s: { middlewares: { use: (p: string, f: (q: any, r: any) => void) => void } }): void => { s.middlewares.use('/api/sync', async (q, r) => { const c: Buffer[] = []; for await (const x of q) c.push(x); const a = await handle(new Request('http://localhost' + q.originalUrl, { method: q.method, headers: q.headers.authorization ? { authorization: q.headers.authorization } : {}, ...(c.length ? { body: Buffer.concat(c) } : {}) }), folderBox('.testenv/phone')); r.statusCode = a.status; a.headers.forEach((v, k) => r.setHeader(k, v)); r.end(Buffer.from(await a.arrayBuffer())); }); }; return { name: 'mog-mailbox', configureServer: use as any, configurePreviewServer: use as any }; };
export default defineConfig({ root: import.meta.dirname, cacheDir: '../.testenv/vite-phone', plugins: [react(), tailwind(), mailbox()], clearScreen: false, server: { port: 5196, strictPort: true, fs: { allow: ['..'] } }, preview: { port: 5195, strictPort: true }, build: { target: 'safari16', outDir: 'dist', emptyOutDir: true, modulePreload: { polyfill: false } } });
