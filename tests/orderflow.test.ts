import {expect,it} from 'vitest';
import {rounds,measure} from '../src/floor/orderflow';
import type {Snap} from '../src/core/options';
const q=(t:number,p=100):Snap=>[t,[[p,12],[p-1,3]],[[p+1,5]]];
it('measures visible liquidity and midpoint',()=>expect(measure(q(1))).toMatchObject({imbalance:.5,mid:100.5,spread:1}));
it('ignores repeated quotes, crossed markets and gaps',()=>{
 const rows=rounds([q(4,101),q(0),q(0),q(65000),[66000,[[4,1]],[[2,2]]]]);
 expect(rows.map(r=>r.move)).toEqual([1]);expect(measure([1,[],[]])).toBeNull();
});
it('scores unchanged prices separately',()=>expect(rounds([q(0),q(200),q(500,99)]).map(r=>r.move)).toEqual([0,-1]));
