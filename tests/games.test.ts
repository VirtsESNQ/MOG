import { beforeAll, describe, expect, it } from 'vitest';
beforeAll(() => { const m = new Map<string, string>(); (globalThis as any).localStorage ??= { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v) }; });
import { Blackjack, Poker, QUIZ, deck, madeUp, points, rankOf, settle, strength, Run, Duel, Guess } from '../src/floor/games.ts';
import { floorSave, keep } from '../src/floor/save.ts';
const S = 'schd', V = '23456789TJQKA', c = (s: string): number[] => s.split(' ').map(x => S.indexOf(x[1]!) * 13 + V.indexOf(x[0]!)), host = { ink: { up: '', down: '', accent: '', font: '' }, sound: () => 0, trophy: () => 0, bars: () => ({ b: madeUp(200), l: 'x' }), say: () => 0, calm: false } as never;
describe('card games', () => {
  it('ranks poker hands', () => { const l = ['As Kh 9d 7c 3s', 'As Ah 9d 7c 3s', 'As Ah 9d 9c 3s', 'As Ah Ad 9c 3s', '5s 4h 3d 2c As', 'As Js 9s 7s 3s', 'As Ah Ad 9c 9s', 'As Ah Ad Ac 9s', '6h 5h 4h 3h 2h']; l.forEach((h, i) => expect(rankOf(strength(c(h))), h).toBe(i)); const v = l.map(h => strength(c(h))); expect([...v].sort((a, b) => a - b)).toEqual(v); expect(strength(c('6s 5h 4d 3c 2s'))).toBeGreaterThan(strength(c('5s 4h 3d 2c As'))); expect(rankOf(strength(c('As Ah Ad Ks Kh Kd 2c')))).toBe(6); expect(rankOf(strength(c('2h 9h Kh 4h 5h 6h 3h')))).toBe(8); });
  it('splits side pots without losing a chip', () => { expect(settle([100, 300, 300, 0], [9, 5, 3, null])).toEqual([300, 400, 0, 0]); expect(settle([100, 100, 101], [5, 5, 1]).reduce((a, b) => a + b)).toBe(301); expect(settle([50, 100], [null, 1])).toEqual([0, 150]); });
  it('counts aces', () => { expect(points(c('As Kh'))).toEqual({ n: 21, soft: true }); expect(points(c('As Ah 9d'))).toEqual({ n: 21, soft: true }); expect(points(c('As Kh 9d'))).toEqual({ n: 20, soft: false }); });
  it('has a full deck', () => expect(new Set(deck()).size).toBe(52));
  it('plays hundreds of poker hands and keeps all chips', () => { keep(s => { s.cash = 3000; }); const p = new Poker(host, ['A', 'B', 'C']); let n = 0; for (let h = 0; h < 150; h++) { p.start(); const all = p.seats.reduce((a, s) => a + s.stack + s.put, 0); for (let i = 0; i < 400 && p.state === 'play'; i++) { if (p.turn === 0) p.act((['call', 'raise', 'fold', 'call'] as const)[i % 4 + (h % 3 ? 0 : 0)]!, 200); else p.tick(5); } expect(p.state).toBe('show'); expect(p.seats.reduce((a, s) => a + s.stack, 0)).toBe(all); expect(p.seats.every(s => s.stack >= 0)).toBe(true); n++; } expect(n).toBe(150); });
  it('plays blackjack to the end', () => { keep(s => { s.cash = 1e6; }); const b = new Blackjack(host); for (let i = 0; i < 300; i++) { const was = floorSave().cash; b.deal(); while (b.state === 'play') { if (points(b.me).n < 16) b.hit(); else b.stand(); } while (b.state === 'bank') b.tick(1); expect(b.state).toBe('done'); expect([-100, 0, 100, 150]).toContain(floorSave().cash - was); } });
  it('runs the screen games', () => { const r = new Run(host); r.press(); for (let i = 0; i < 9000 && r.state === 'go'; i++) r.tick(.016); expect(r.state).toBe('over'); const d = new Duel(host); d.start(); d.go(1); for (let i = 0; i < 100; i++) d.tick(1); expect(d.state).toBe('done'); const g = new Guess(host); g.start(); g.guess(1); for (let i = 0; i < 9; i++) g.tick(1); expect(g.streak === 0 || g.streak === 1).toBe(true); for (const q of QUIZ) expect(new Set(q).size).toBe(4); });
});
it('settles a tournament once without a rebuy or a second payout',()=>{
  keep(s=>s.cash=5000);
  const p=new Poker(host,['A','B','C'],()=>.47);
  p.toggleTour();p.start();expect(floorSave().cash).toBe(2000);
  for(let i=0;i<800&&!p.complete;i++){
    if(p.state==='show')p.start();else if(p.turn>=0)p.act(p.turn===0?'raise':'call',12000);else p.tick(5);
  }
  expect(p.complete).toBe(true);
  expect(p.seats.reduce((n,s)=>n+s.stack,0)).toBe(12000);
  const balance=p.seats[0]!.stack?14000:2000;p.leave();p.leave();expect(floorSave().cash).toBe(balance);
});
