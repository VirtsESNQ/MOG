import {it,expect} from 'vitest';
import {reach,errand,chat} from '../src/floor/social';
import {keep,floorSave} from '../src/floor/save';
import {STAFF,memOf,type Facts} from '../src/floor/staff';
it('rewards only completed routes with the assigning character',()=>{
 keep(s=>{delete s.errand;s.best.errands=0;s.cash=0;});
 errand('Merlin');expect(reach('markets')).toBe('');
 reach('bar');reach('desk');reach('markets');errand('Another');
 expect(floorSave().cash).toBe(0);
 errand('Merlin');errand('Merlin');expect(floorSave().cash).toBe(150);
});
it('keeps the nickname tied to a single character',()=>{
 const s=STAFF[0]!;chat(s,{} as Facts,'Call me Jay');
 expect(chat(s,{} as Facts,'remember my name')).toContain('Jay');
 expect(memOf(STAFF[1]!.n).nick).toBeUndefined();
});
