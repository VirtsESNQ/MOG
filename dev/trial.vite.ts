import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { devBridge } from './bridge.ts';
/** The interface for MOG Test, see scripts/trial.sh. Put things to try out here first, on an invented journal. */
export default defineConfig({ cacheDir: '.testenv/vite-trial', plugins: [react(), tailwind(), devBridge()], clearScreen: false, build: { target: 'safari16', outDir: '.testenv/trial/dist', emptyOutDir: true, chunkSizeWarningLimit: 1500 }, server: { port: 5213, strictPort: true, watch: { ignored: ['**/src-tauri/**', '**/.testenv/**'] } } });
