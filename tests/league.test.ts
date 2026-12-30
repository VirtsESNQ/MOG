import {it,expect} from 'vitest';
import {Pool,ball,collide,bowlingScore,wheel,wheelReturn} from '../src/floor/league';
it('transfers momentum only to an approaching ball',()=>{
 const a=ball(1,0,0),b=ball(2,.09,0);a.vx=2;
 expect(collide(a,b,.05,1)).toBe(true);expect(b.vx).toBeCloseTo(2);expect(a.vx).toBeCloseTo(0);expect(collide(a,b,.05)).toBe(false);
});
it('returns a scratched cue away from other balls',()=>{
 const p=new Pool();p.rack(9);p.shoot(-1.45,.7);
 for(let i=0;i<600;i++)p.step(1/60);
 expect(p.message).toMatch(/Foul/);const c=p.balls[0]!;expect(c.sunk).toBe(false);expect(c.x).toBe(-1.24);
 expect(p.balls.slice(1).every(b=>Math.hypot(c.x-b.x,c.z-b.z)>.096)).toBe(true);
});
it('settles a break and ignores overlapping shots',()=>{
 const p=new Pool();p.shoot(1,0);p.shoot(0,0);for(let i=0;i<600;i++)p.step(.016);
 expect(p.shots).toBe(1);expect(p.first).toBe(1);expect(p.moving).toBe(false);
});
it('scores tenth frame bonuses',()=>{expect(bowlingScore(Array(12).fill(10))).toBe(300);expect(bowlingScore(Array(21).fill(5))).toBe(150);expect(bowlingScore(Array(20).fill(3))).toBe(60);});
it('has a single zero and returns stakes',()=>{expect(new Set(wheel).size).toBe(37);expect(wheelReturn(0,'Green',2)).toBe(72);expect(wheelReturn(0,'Black',2)).toBe(0);expect(wheelReturn(1,'Red',2)).toBe(4);});
import {drive} from '../src/floor/driving';
it('brakes, coasts and steers in reverse',()=>{
 const stop=drive('RC car',0,-4,0,-1,0,.1),coast=drive('RC car',0,-4,0,0,0,.1);
 expect(Math.abs(stop.z)).toBeLessThan(Math.abs(coast.z));
 expect(drive('Cleaner',0,1,0,-1,1,.1).angle).toBeGreaterThan(0);
});
it('integrates straight driving consistently across frame rates',()=>{
 const run=(n:number)=>{let z=0;for(let i=0;i<n;i++)z=drive('Chair race',0,z,0,1,0,1/n).z;return z;};
 expect(run(30)).toBeCloseTo(run(120),6);
});
it('assigns solids and stripes and rejects an early eight',()=>{
 const p=new Pool();p.paired=true;p.shoot(1,0);p.first=1;p.balls[0]!.vx=0;p.balls[1]!.sunk=true;p.step(.01);
 expect(p.player).toBe(1);p.shoot(1,0);p.first=8;p.balls[0]!.vx=0;p.balls.find(b=>b.id===8)!.sunk=true;p.step(.01);
 expect(p.message).toBe('Player 2 wins');
});
