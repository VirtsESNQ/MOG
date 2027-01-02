import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { MOTIF, motifOf, strokes, type Motif } from '../src/ui/motif.ts';
it('draws every motif with real numbers and one line in the accent colour', () => { for (const m of Object.keys(MOTIF) as Motif[]) { const s = strokes(m); expect(s.length).toBeGreaterThan(5); expect(s.some(x => x.hot)).toBe(true); for (const x of s) expect(x.d).not.toMatch(/NaN|Infinity|undefined/); } });
it('knows a motif for every theme', () => { const ids = [...readFileSync('src/ui/looks.tsx', 'utf8').matchAll(/\{ id: '(\w+)', l:/g)].map(m => m[1]!); expect(ids.length).toBeGreaterThan(15); for (const l of ids) expect(MOTIF[motifOf(l)]).toBeTruthy(); expect(new Set(ids.map(motifOf)).size).toBe(8); });
