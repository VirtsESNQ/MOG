import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { room } from './light.ts';
import { held } from './pbr.ts';
import { floorSave } from './save.ts';
import type { ToolId } from './toys.ts';

type V = [number, number, number];
export const suits = ['#192333', '#483333', '#1d3737', '#373944'];
export const metals = ['#d3a657', '#bcc4ce', '#ad7259', '#40454e'];
const { PI, sin } = Math;
/** How a hand lies on a thing, in the space of that thing. `f` is where the fingers point, `n` where the palm looks, `curl` how far index to little finger are bent, `thumb` down, out and bend. */
type Pose = { at: V; f: V; n: V; curl: [number, number, number, number]; thumb: V; arm?: V; /** Index and middle finger apart. */ spread?: number };
const fist = (x: number, y: number, z: number, index = .42): Pose => ({ at: [x, y, z], f: [-.12, -.05, -1], n: [-1, .05, .12], curl: [index, .98, 1, 1.02], thumb: [-.95, .1, .55] });
const under = (x: number, y: number, z: number, curl = .62): Pose => ({ at: [x, y, z], f: [.62, .1, -.78], n: [.1, 1, .1], curl: [curl, curl, curl, curl], thumb: [-.5, .7, .35], arm: [-.5, -.62, .62] });
const POSE: Partial<Record<ToolId, { r: Pose; l?: Pose }>> = {
  pistol: { r: fist(.033, -.074, .082) }, revolver: { r: fist(.039, -.074, .085) }, carbine: { r: fist(.034, -.078, .082), l: under(.0, -.052, -.27) }, rifle: { r: fist(.034, -.078, .082), l: under(.0, -.052, -.27) }, shotgun: { r: fist(.034, -.078, .082), l: under(.0, -.06, -.29) },
  foam: { r: fist(.044, -.118, .118) }, paint: { r: fist(.04, -.105, .148) }, money: { r: fist(.042, -.115, .09) }, grav: { r: fist(.042, -.138, .13) }, freeze: { r: fist(.042, -.108, .11) }, horn: { r: fist(.037, -.066, .03, .95) }, bull: { r: fist(.042, -.135, .07), l: under(0, -.105, -.16) },
  foamer: { r: { at: [.012, .324, .05], f: [-.45, -.1, -1], n: [0, -1, .1], curl: [.8, .85, .88, .9], thumb: [-.75, .25, .3] } },
  cigar: { r: { at: [.054, -.056, .03], f: [-.87, .5, -.1], n: [-.1, .12, 1], curl: [.2, .2, .5, .62], thumb: [-.4, .35, .35], spread: .2, arm: [.55, -.75, .5] } },
  whisky: { r: { at: [.058, -.008, .02], f: [-.18, .1, -1], n: [-1, 0, -.12], curl: [.56, .6, .63, .66], thumb: [-.7, .35, .4] } }, coffee: { r: { at: [.058, -.008, .02], f: [-.18, .1, -1], n: [-1, 0, -.12], curl: [.56, .6, .63, .66], thumb: [-.7, .35, .4] } },
  dart: { r: { at: [.036, -.045, .05], f: [-.5, .55, -.7], n: [-.75, .1, .2], curl: [.5, .52, .72, .85], thumb: [-.55, .25, .2] } },
  ball: { r: { at: [.055, -.045, .118], f: [-.1, 1, -.32], n: [-.38, .1, -1], curl: [.16, .16, .18, .2], thumb: [-.1, .9, .1] } },
  item: { r: { at: [.012, -.075, .03], f: [-.45, .15, -.9], n: [0, 1, 0], curl: [.5, .5, .52, .56], thumb: [-.45, .7, .3] } },
  racket: { r: fist(.034, -.112, .09, 1) }, putter: { r: fist(.026, .47, .105, 1), l: { ...fist(-.026, .39, .085, 1), n: [1, .05, .12], f: [.12, -.05, -1], arm: [-.4, .1, .9] } },
};
const LEN = [[.040, .026, .021], [.044, .029, .022], [.041, .027, .021], [.033, .021, .018]] as const, ROOT = [-.0315, -.0105, .0105, .0305], up = new T.Vector3(0, 1, 0);
const quat = (f: T.Vector3, n: T.Vector3): T.Quaternion => { const z = f.clone().normalize().negate(), y = n.clone().negate(), x = y.cross(z).normalize(); return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x, z.clone().cross(x), z)); };
/** One tapered bone of a finger that starts at the origin and points forward. */
const bone = (len: number, r: number, r2: number): T.BufferGeometry => { const g = new T.CylinderGeometry(r2, r, len, 18, 1, true); g.rotateX(-PI / 2); g.translate(0, 0, -len / 2); return mergeGeometries([g, new T.SphereGeometry(r, 18, 12), new T.SphereGeometry(r2, 18, 12).translate(0, 0, -len)])!; };
/** A right hand with real joints. The palm looks down, the fingers point forward, the forearm comes towards you. */
function hand(p: Pose, left: boolean, m: Record<'skin' | 'nail' | 'cloth' | 'cuff' | 'gold' | 'strap', T.Material>): T.Group {
  const o = new T.Group(), add = (g: T.BufferGeometry, k: T.Material, to: T.Object3D): T.Mesh => { const q = new T.Mesh(g, k); to.add(q); return q; }, inner = new T.Group(); o.add(inner); if (left) inner.scale.x = -1;
  // Palm: a soft slab, the ball of the thumb and the heel
  const oval = (x: number, y: number, z: number, a: number, b: number, c: number): T.BufferGeometry => new T.SphereGeometry(1, 22, 16).scale(a, b, c).translate(x, y, z);
  const slab = new RoundedBoxGeometry(.083, .029, .087, 5, .014), flat = (g: T.BufferGeometry): T.BufferGeometry => { const q = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q; };
  add(mergeGeometries([slab, oval(-.022, -.008, .014, .021, .017, .03), oval(.022, -.006, .012, .018, .014, .032), oval(0, .001, .038, .033, .0165, .026)].map(flat))!, m.skin, inner);
  const finger = (i: number): void => {
    const L = LEN[i]!, r = [.0102, .0106, .0102, .0089][i]!; let at: T.Object3D = inner; for (let j = 0; j < 3; j++) { const b = new T.Group(); b.name = `joint${i}${j}`; if (j) b.position.z = -L[j - 1]!; else { b.position.set(ROOT[i]!, .001, -.04 + Math.abs(i - 1) * .0025); b.rotation.y = -ROOT[i]! * 2; } at.add(b); add(bone(L[j]!, r * (1 - j * .07), r * (.93 - j * .07)), m.skin, b); at = b; }
    const nail = add(new T.SphereGeometry(1, 14, 8), m.nail, at); nail.scale.set(r * .62, .0022, .0078); nail.position.set(0, r * .74, -L[2]! * .78);
  }; for (let i = 0; i < 4; i++) finger(i);
  { let at: T.Object3D = inner; const L = [.036, .029, .022]; for (let j = 0; j < 3; j++) { const b = new T.Group(); b.name = 'joint4' + j; if (j) b.position.z = -L[j - 1]!; else b.position.set(-.031, -.006, .016); at.add(b); add(bone(L[j]!, [.0145, .0122, .0112][j]!, [.0122, .0112, .0098][j]!), m.skin, b); at = b; } const nail = add(new T.SphereGeometry(1, 14, 8), m.nail, at); nail.scale.set(.0072, .0024, .0088); nail.position.set(0, .0078, -.0165); }
  o.position.set(...p.at); const q = quat(new T.Vector3(...p.f), new T.Vector3(...p.n)); o.quaternion.copy(q);
  // The forearm leaves the wrist towards the shoulder, whatever the hand does
  const arm = new T.Group(); arm.position.set(0, 0, .05); arm.quaternion.copy(q.clone().invert().multiply(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(...(p.arm ?? [.34, -.42, .84] as V)).normalize()))); o.add(arm);
  const tube = (a: number, b: number, z: number, l: number): T.BufferGeometry => new T.CylinderGeometry(b, a, l, 28).rotateX(PI / 2).translate(0, 0, z + l / 2);
  add(mergeGeometries([tube(.0265, .0285, -.008, .07), new T.SphereGeometry(.0275, 20, 14).translate(0, 0, -.006)].map(flat))!, m.skin, arm);
  add(mergeGeometries([tube(.034, .036, .05, .035), new T.TorusGeometry(.033, .0035, 10, 28).translate(0, 0, .05)].map(flat))!, m.cuff, arm);
  add(mergeGeometries([tube(.0405, .064, .07, .42), new T.TorusGeometry(.039, .004, 10, 28).translate(0, 0, .071)].map(flat))!, m.cloth, arm);
  if (!left) {
    add(new T.TorusGeometry(.0285, .0035, 8, 30).scale(1, 1, 2.6).translate(0, 0, .03), m.strap, arm);
    const w = new T.Group(); w.position.z = .03; w.quaternion.setFromUnitVectors(up, new T.Vector3(0, .8, .25).applyQuaternion(arm.quaternion.clone().premultiply(q).invert()).setZ(0).normalize()); arm.add(w);
    add(new T.CylinderGeometry(.0175, .0185, .008, 36).translate(0, .031, 0), m.gold, w); add(new T.CylinderGeometry(.0152, .0152, .0012, 36).translate(0, .0356, 0), m.strap, w);
    const t: T.BufferGeometry[] = []; for (let i = 0; i < 12; i++) t.push(new T.BoxGeometry(.001, .0008, .003).translate(0, .0366, .0125).rotateY(i * PI / 6)); for (const [l, a] of [[.0095, 1.3], [.0065, -1.1]] as const) t.push(new T.BoxGeometry(.0012, .0008, l).translate(0, .0366, l / 2).rotateY(a)); add(mergeGeometries(t)!, m.gold, w);
  }
  o.userData.pose = p; bend(o, 0); return o;
}
/** Puts the fingers where the pose wants them. `pull` squeezes the index finger, `open` loosens the whole hand. */
export function bend(o: T.Object3D, pull: number, open = 0): void {
  const p = o.userData.pose as Pose; for (let i = 0; i < 4; i++) { const c = p.curl[i]! * (1 - open * .55) + (i ? 0 : pull * .3); [1.22, 1.62, 1.05].forEach((k, j) => { const b = o.getObjectByName(`joint${i}${j}`); if (b) b.rotation.x = -c * k; }); }
  if (p.spread) for (const [i, k] of [[0, 1], [1, -.9]] as const) { const b = o.getObjectByName(`joint${i}0`); if (b) b.rotation.y = -ROOT[i]! * 2 + p.spread * k; }
  const [a, y, c] = p.thumb; o.getObjectByName('joint40')?.rotation.set(a * (1 - open * .6), y + open * .3, 0, 'YXZ'); o.getObjectByName('joint41')?.rotation.set(-c * .55, -c * .5, 0); o.getObjectByName('joint42')?.rotation.set(-c * .5, -c * .5, 0);
}
function stuff(): Record<'skin' | 'nail' | 'cloth' | 'cuff' | 'gold' | 'strap', T.MeshStandardMaterial> {
  const mk = (x: T.MeshStandardMaterialParameters, d: ReturnType<typeof held>, name = ''): T.MeshStandardMaterial => { const m = new T.MeshStandardMaterial(x); m.name = name; return room(m, false, d); };
  return { skin: mk({ color: '#8f5c42', roughness: .56 }, held('skin', 14)), nail: mk({ color: '#b07c64', roughness: .3 }, held('skin', 14, { n: .03 })), cloth: mk({ color: suits[(floorSave().suit ?? 0) % 4], roughness: .86 }, held('cloth', 16, { n: .8 }), 'tailoring'), cuff: mk({ color: '#8f959e', roughness: .8 }, held('cloth', 26, { n: .4, a: .25 })), gold: mk({ color: metals[floorSave().watch ?? 0], metalness: 1, roughness: .24 }, held('brushed', 20), 'watch'), strap: mk({ color: '#241d1a', roughness: .5 }, held('leather', 22)) };
}
/** The hands that hold a tool. Nothing for tools that bring their own. */
export function grip(id: ToolId): T.Group | null { const p = POSE[id]; if (!p) return null; const o = new T.Group(), m = stuff(); o.name = 'wrist'; const r = hand(p.r, false, m); r.name = 'right'; o.add(r); if (p.l) { const l = hand(p.l, true, m); l.name = 'left'; l.userData.home = l.position.clone(); o.add(l); } return o; }
/** A boxing glove with the arm behind it. */
export function glove(side: number): T.Group {
  const o = new T.Group(), m = stuff(), red = room(new T.MeshStandardMaterial({ color: '#c41f2c', roughness: .36 }), false, held('leather', 9, { n: .35 })), add = (g: T.BufferGeometry, k: T.Material): void => { o.add(new T.Mesh(g, k)); };
  const egg = (x: number, y: number, z: number, a: number, b: number, c: number): T.BufferGeometry => new T.SphereGeometry(1, 28, 20).scale(a, b, c).translate(x, y, z), inn = -side;
  add(mergeGeometries([egg(0, .006, -.03, .066, .058, .07), egg(0, -.012, -.05, .06, .046, .052), egg(0, 0, .03, .05, .046, .05), egg(inn * .052, .012, -.012, .023, .024, .046)])!, red);
  add(mergeGeometries([new T.CylinderGeometry(.052, .046, .07, 30).rotateX(PI / 2).translate(0, 0, .085), new T.TorusGeometry(.05, .006, 10, 30).translate(0, 0, .05), new T.TorusGeometry(.052, .006, 10, 30).translate(0, 0, .12)].map(g => g.toNonIndexed()))!, m.cuff);
  const arm = new T.CylinderGeometry(.06, .038, .4, 26).rotateX(PI / 2); arm.translate(0, 0, .31); add(arm, m.cloth); void sin; return o;
}
