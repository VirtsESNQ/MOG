import { describe, expect, it } from 'vitest';
import { AIM, DISCORD, rateFor } from '../src/film/mp4.ts';
describe('Video for Discord', () => {
  it('aims below the limit at every length', () => { expect(AIM).toBeLessThan(DISCORD); for (const d of [12, 20, 29, 45, 90, 180]) expect((rateFor(d) + 192000) * d / 8).toBeLessThan(AIM + 1); });
  it('never asks for more than the best quality', () => { expect(rateFor(3)).toBe(14e6); });
});
