import { describe, expect, it } from 'vitest';
import { BACK, DEPTS, Nav, ROOMS, WALLS, X0, X1, Z0, Z1, clear, roomAt, Sight, wallBlocks } from '../src/floor/plan.ts';
describe('plan of the 3D floor', () => {
  it('covers the whole storey without gaps or overlaps', () => { for (let x = X0 + .5; x < X1; x += 1) for (let z = Z0 + .25; z < Z1; z += 1) expect(ROOMS.filter(r => r.at.some(b => x > b[0] && x < b[2] && z > b[1] && z < b[3])).length, `${x} ${z}`).toBe(z < BACK ? 0 : 1); });
  it('reaches every room on foot from the entrance', () => { const n = new Nav(wallBlocks()); for (const r of ROOMS) { const b = r.at[0]!, w = n.way(0, 8, (b[0] + b[2]) / 2, (b[1] + b[3]) / 2); expect(w, r.id).not.toBeNull(); let p: [number, number] = [0, 8]; for (const q of w!) { expect(clear(p[0], p[1], q[0], q[1], wallBlocks(), .1), `${r.id} ${p} ${q}`).toBe(true); p = q; } } });
  it('sees only what openings let through', () => { const s = new Sight(), a = s.from(.9, 6); expect(a.has('hall')).toBe(true); expect(a.has('street')).toBe(true); expect(a.has('range')).toBe(false); expect(s.from(40, 30).has('hall')).toBe(false); expect(s.from(10, 19).has('war'), 'through the glass').toBe(true); expect([...s.from(40, 14)]).not.toContain('hall'); });
  it('puts every opening inside its wall and every department in its room', () => { for (const w of WALLS) for (const [a, b] of w.gaps) { expect(a).toBeGreaterThanOrEqual(w.from); expect(b).toBeLessThanOrEqual(w.to); } for (const d of DEPTS) expect(roomAt(d.x, d.z)).toBe('desks'); });
});

import { Matrix4, PerspectiveCamera, Vector3 } from 'three';
import { defaultChannel, standbyChannel, stations, tvTransform, volumeAt } from '../src/floor/broadcast.ts';
describe('live TV wall', () => {
  it('can be reached on the main floor, which ends just behind the carpet', () => {
    expect(roomAt(-9, -9)).toBe('hall');
    expect(roomAt(-9, -12)).toBeNull();
    expect(new Nav(wallBlocks()).way(0, 8, -9, -8.5)).not.toBeNull();
    expect(new Sight().from(0, 0).has('desks')).toBe(true);
  });
  it('matches the camera at all four corners, including oblique angles', () => {
    const cam = new PerspectiveCamera(66, 1.5, .05, 260);
    cam.position.set(1, 1.62, 5); cam.lookAt(-9, 2.5, -16); cam.updateMatrixWorld();
    const wall = new Matrix4().makeTranslation(-9, 2.5, -15.85);
    const css = new Matrix4().fromArray(tvTransform(cam, wall, 900, 600).slice(9, -1).split(',').map(Number));
    expect(css.determinant()).not.toBe(0);
    for (const x of [0, 1]) for (const y of [0, 1]) {
      const px = new Vector3(x * 1280, y * 720, 0).applyMatrix4(css);
      const ndc = new Vector3((x - .5) * 7.2, (.5 - y) * 4.05, 0).applyMatrix4(wall).project(cam);
      expect(px.x).toBeCloseTo((1 + ndc.x) * 450);
      expect(px.y).toBeCloseTo((1 - ndc.y) * 300);
    }
  });
  it('fades out at the far end of the hall', () => {
    expect([0, 7, 16, 25, 50].map(volumeAt)).toEqual([100, 100, 50, 0, 0]);
  });
});

import { untilOpen } from '../src/floor/clock.ts';
import { Chess } from 'chess.js';
import { reply } from '../src/floor/chess.ts';
describe('main hall games and clock', () => {
  it('counts down across weekends, DST and US market holidays', () => {
    expect(untilOpen(Date.parse('2026-03-06T14:29:59Z'))).toBe('00:00:01');
    expect(untilOpen(Date.parse('2026-03-06T14:30:00Z'))).toBe('00:00:00');
    expect(untilOpen(Date.parse('2026-03-06T15:30:00Z'))).toBe('70:00:00');
    expect(untilOpen(Date.parse('2026-12-25T14:30:00Z'))).toBe('72:00:00');
  });
  it('finds mate and leaves the board untouched until the reply is played', () => {
    const game = new Chess();
    for(const move of ['f3','e5','g4']) game.move(move);
    const fen = game.fen(), answer = reply(game);
    expect(game.fen()).toBe(fen);
    game.move(answer);
    expect(game.isCheckmate()).toBe(true);
  });
  it('answers legal moves without changing the existing history', () => {
    const game = new Chess();
    game.move('e4');
    const move = reply(game);
    expect(game.moves()).toContain(move);
    expect(game.history()).toEqual(['e4']);
  });
});

it('retains the news bank and assigns separate trader screens with news on standby', () => {
  const ids = stations.map(([id]) => id);
  expect(ids.slice(0,10)).toEqual(['markets','YahooFinance','SchwabNetwork','CNBC','NBCNews','ABCNews','LiveNOWFOX','SkyNews','DWNews','aljazeeraenglish']);
  const defaults = Array.from({length:8},(_,slot)=>defaultChannel(slot));
  expect(defaults.map(i=>ids[i])).toEqual([...ids.slice(0,4),'PatrickWieland','BDHTrading','NinjaTrader','RipsTrades']);
  expect(defaults.slice(4).map(i=>ids[standbyChannel(i)!])).toEqual(['SkyNews','DWNews','LiveNOWFOX','ABCNews']);
  expect(ids.slice(0,10).every((_,i)=>standbyChannel(i)===undefined)).toBe(true);
});
