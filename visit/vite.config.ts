import { mkdirSync, writeFileSync } from 'node:fs';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
/** Songs, films and large pictures stay at home. The file only carries the floor. */
const light = (): Plugin => ({ name: 'mog-light', enforce: 'pre', transform(code) { if (!code.includes('import.meta.glob(')) return; return code.replace(/import\.meta\.glob\((?:\[[^\]]*\]|'[^']*')[^)]*\)/g, m => /art\/(songs|props)\/|land-\*\.webp/.test(m) ? '({})' : m); } });
/** Everything in one page, so that it opens with a double click. Kept as text, because the app adds the sealed journal before it is given away. */
const single = (): Plugin => ({ name: 'mog-single', enforce: 'post', writeBundle(_, b) {
  const page = Object.values(b).find(x => x.fileName.endsWith('.html')) as any, js = Object.values(b).filter(x => x.type === 'chunk') as any[], css = Object.values(b).filter(x => x.fileName.endsWith('.css')) as any[]; if (js.length !== 1) throw Error(`One script expected, got ${js.length}`);
  const html = String(page.source).replace(/<script[^>]*src=[^>]*><\/script>/g, '').replace(/<link[^>]*rel="(stylesheet|modulepreload)"[^>]*>/g, ''), out = html.replace('</head>', () => `<style>${css.map(c => c.source).join('\n').replaceAll('</style', '<\\/style')}</style></head>`).replace('</body>', () => `<script type="module">${js[0].code.replaceAll('</script', '<\\/script').replaceAll('<!--', '<\\!--')}</script></body>`);
  mkdirSync('public', { recursive: true }); writeFileSync('public/visit.txt', out); if (out.includes('__VITE_PRELOAD__')) throw Error('The page is not finished.'); console.log(`visit.txt ${(out.length / 1e6).toFixed(1)} MB`); } });
export default defineConfig({ root: import.meta.dirname, base: './', publicDir: false, cacheDir: '../.testenv/vite-visit', plugins: [light(), react(), tailwind(), single()], clearScreen: false, build: { target: 'es2022', outDir: '../.testenv/visit', emptyOutDir: true, assetsInlineLimit: 1e8, cssCodeSplit: false, modulePreload: false, chunkSizeWarningLimit: 9000, rolldownOptions: { output: { codeSplitting: false } } } });
