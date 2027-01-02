import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { BAR, GAP, LOOP, REELS, TAIL, TRACKS, beatOf, hasSong, isReel, isSong, offsetAt, partsAt, pick, trackOf } from '../src/film/songs.ts';
describe('film songs', () => {
  it('matches the song to the result', () => { expect(pick('auto', { r: 2 }, 1)).toBe('baller'); expect(pick('auto', { r: -1 }, -1)).toBe('red'); expect(pick('auto', { r: .1 }, 1)).toBe('steady'); expect(pick('auto', { r: -.2 }, -1)).toBe('steady'); });
  it('leaves a song you picked alone', () => { for (const { v } of TRACKS) if (v !== 'auto') expect(pick(v, { r: -3 }, -1)).toBe(v); });
  it('keeps the older songs', () => { expect(TRACKS.map(t => t.v)).toEqual(expect.arrayContaining(['pulse', 'night', 'off'])); expect(isSong('pulse')).toBe(false); });
  it('starts the song over at the first loud scene', () => { for (const t of [0, 3.8, BAR, LOOP + 1]) expect(((t + offsetAt(t)) / LOOP) % 1).toBeCloseTo(Math.round(((t + offsetAt(t)) / LOOP) % 1), 6); });
  it('has one file per song and parts that do not touch', () => { for (const { v } of TRACKS) if (isSong(v)) expect(hasSong(v)).toBe(existsSync(`src/art/songs/${v}.m4a`)); const p = Object.values(partsAt()); p.slice(1).forEach(([a], i) => expect(a).toBeCloseTo(p[i]![0] + p[i]![1] + GAP, 9)); expect(p.at(-1)![1]).toBe(TAIL); });
  it('gives every template its own music, or another song when the file is not here', () => { for (const v of ['bits', 'piter'] as const) { const t = trackOf('auto', v, { r: 2 }, 1); expect(t).toBe(hasSong(v) ? v : 'baller'); expect(trackOf('night', v, { r: 2 }, 1)).toBe('night'); expect(beatOf(v, v)).toBeCloseTo(60 / REELS[v].bpm, 9); } expect(trackOf('auto', 'mog', { r: 2 }, 1)).toBe('baller'); });
  it('keeps a template near its own pace with any song', () => { for (const style of ['bits', 'piter'] as const) for (const { v } of TRACKS) { const q = beatOf(v, style) * REELS[style].bpm / 60; expect(q).toBeGreaterThan(.69); expect(q).toBeLessThan(1.45); } });
});
