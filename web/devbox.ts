/** A mailbox in a folder, for testing without Netlify. */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Box } from './api.ts';
export const folderBox = (dir: string): Box => { const root = resolve(dir), f = (k: string): string => join(root, encodeURIComponent(k)); mkdirSync(root, { recursive: true }); return { get: async k => existsSync(f(k)) ? new Uint8Array(readFileSync(f(k))) : null, set: async (k, v) => writeFileSync(f(k), v), claim: async (k, v) => { try { writeFileSync(f(k), v, { flag: 'wx' }); return true; } catch { return false; } }, del: async k => rmSync(f(k), { force: true }), list: async p => readdirSync(root).map(decodeURIComponent).filter(k => k.startsWith(p)) }; };
