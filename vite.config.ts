import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { devBridge } from './dev/bridge.ts';
export default defineConfig({ plugins: [react(), tailwind(), devBridge()], clearScreen: false, server: { port: 5199, strictPort: true, watch: { ignored: ['**/src-tauri/**', '**/.testenv/**'] } }, build: { target: 'safari16', chunkSizeWarningLimit: 1500 }, test: { include: ['tests/**/*.test.ts'] } });
