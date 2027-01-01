import { bend, glove, grip, suits, metals } from './hand.ts';
import { held } from './pbr.ts';
/** Everything on the floor that can be held, thrown, fired or broken. It only ever changes this room, never the journal, and one stroke of the bell puts it all back. */
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Bits, Puffs, clock } from './fx.ts';
import { dartPoints } from './games.ts';
import { room } from './light.ts';
import { gravity, type Person } from './people.ts';
import { H, X0, X1, Z0, Z1, roomAt } from './plan.ts';
import { floorSave, record } from './save.ts';
import { bull } from './sculpt.ts';
import type { Fx } from './sound.ts';
import { pic, type World } from './world.ts';
const { PI, sin, cos, abs, max, min, hypot, atan2, random: R } = Math, V = (x = 0, y = 0, z = 0): T.Vector3 => new T.Vector3(x, y, z), P3 = (v: T.Vector3): [number, number, number] => [v.x, v.y, v.z];
type Part = [T.BufferGeometry, string, number, number, number, number?, number?, number?];
let clayM: T.MeshStandardMaterial | null = null;
/** One solid thing out of coloured pieces. */
export function clay(l: Part[], rough = .5): T.Mesh {
  const g = mergeGeometries(l.map(([g, c, x, y, z, a = 0, b = 0, d = 0]) => { const q = g.index ? g.toNonIndexed() : g.clone(), n = q.attributes.position!.count, k = new T.Color(c), v = new Float32Array(n * 3); for (let i = 0; i < n; i++) v.set([k.r, k.g, k.b], i * 3); for (const e of Object.keys(q.attributes)) if (e !== 'position' && e !== 'normal') q.deleteAttribute(e); q.setAttribute('color', new T.BufferAttribute(v, 3)); q.applyMatrix4(new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(a, b, d)), V(1, 1, 1))); return q; }))!;
  return new T.Mesh(g, clayM ??= room(new T.MeshStandardMaterial({ color: '#a4a4a4', vertexColors: true, roughness: rough, metalness: 0 }), false, held('plastic', 9)));
}
const bx = (w: number, h: number, d: number, r = .012): T.BufferGeometry => new RoundedBoxGeometry(w, h, d, 2, min(r, w / 2.1, h / 2.1, d / 2.1)), cy = (a: number, b: number, h: number, n = 20): T.BufferGeometry => new T.CylinderGeometry(a, b, h, n), to = (r: number, t: number): T.BufferGeometry => new T.TorusGeometry(r, t, 8, 22), sp = (r: number): T.BufferGeometry => new T.SphereGeometry(r, 18, 12), Q = PI / 2;
const METAL = new Set(['#424850', '#6a727d', '#83817b', '#747679']);
let gunM: T.MeshStandardMaterial | null = null, polyM: T.MeshStandardMaterial | null = null;
const gunmetal = (): T.MeshStandardMaterial => gunM ??= room(new T.MeshStandardMaterial({ vertexColors: true, roughness: .34, metalness: 1 }), false, held('brushed', 9, { n: .12 })), polymer = (): T.MeshStandardMaterial => polyM ??= room(new T.MeshStandardMaterial({ vertexColors: true, roughness: .6, metalness: 0 }), false, held('plastic', 16, { n: .4 }));
/** View models use separate finishes for oxide, milled edges and textured grips. */
function firearm(long: boolean) {
  const dark = '#262a30', steel = '#6a727d', grip = '#302e2a';
  const parts: Part[] = [
    [bx(.044,.045,.195,.006),steel,0,.022,0],
    [bx(.041,.032,.17,.004),dark,0,-.013,.008],
    [bx(.037,.116,.052,.009),grip,0,-.072,.068,-.24],
    [bx(.041,.009,.054,.003),dark,0,-.126,.081,-.24],
    [bx(.012,.006,.056),dark,0,-.053,.009],
    [bx(.012,.035,.006),dark,0,-.037,-.017,.18],
    [bx(.007,.026,.008),steel,0,-.037,.014,-.35],
    [bx(.006,.011,.014),dark,0,.048,-.085],
    [bx(.004,.004,.002),'#edaa60',0,.05,-.077],
    [cy(.012,.012,.02),dark,0,.023,-.1,Q],
  ];
  for(const s of [-1,1]){
    parts.push([bx(.011,.013,.018),dark,s*.012,.048,.077],[bx(.003,.003,.001),'#ede1be',s*.011,.05,.087]);
    for(let i=0;i<10;i++)parts.push([bx(.002,.026,.002),dark,s*.022,.022,.045+i*.005,-.19]);
    for(let i=0;i<12;i++)parts.push([bx(.003,.002,.036),dark,s*.0185,-.043-i*.006,.061+i*.0015,-.24]);
    for(const z of [.04,-.04])parts.push([cy(.003,.003,.002,8),'#83817b',s*.021,-.011,z,0,0,Q]);
  }
  if(long){
    parts.push([bx(.063,.092,.23,.012),dark,0,.001,-.04],
      [bx(.056,.067,.265,.009),'#494537',0,.006,-.28],
      [cy(.014,.014,.148),steel,0,.009,-.47,Q],[cy(.02,.02,.055),dark,0,.009,-.55,Q],
      [bx(.046,.16,.075,.009),dark,0,-.103,-.088,.18],
      [cy(.021,.021,.17),steel,0,.017,.155,Q],[bx(.052,.085,.134),grip,0,-.003,.233],
      [bx(.055,.122,.022),dark,0,-.019,.303],
      [bx(.048,.023,.08),steel,0,.063,-.012],[to(.031,.007),dark,0,.099,-.005],
      [cy(.009,.009,.044),steel,.034,.099,-.005,0,0,Q]);
    for(let i=0;i<38;i++)parts.push([bx(.032,.009,.007,.001),steel,0,.049,.069-i*.012]);
    for(const s of [-1,1])for(let i=0;i<9;i++)parts.push([bx(.003,.012,.019),dark,s*.028,.014,-.182-i*.025]);
  }
  const slide=clay([parts.shift()!]), iron=parts.filter(q=>METAL.has(q[1])), rest=parts.filter(q=>!METAL.has(q[1]));
  slide.name='slide';slide.material=gunmetal();
  const o=clay(rest), steelwork=clay(iron);steelwork.material=gunmetal();o.add(slide,steelwork);
  const magazine=clay([[bx(.031,.088,.044,.004),'#24272b',0,-.092,.075,-.24],[bx(.044,.009,.057,.003),'#161719',0,-.135,.084,-.24]]);
  magazine.name='magazine';o.add(magazine);
  const muzzle=long?-.58:-.111;
  const ring=new T.Mesh(to(long?.016:.009,.0018),room(new T.MeshStandardMaterial({color:'#a9abb0',roughness:.23,metalness:1})));
  ring.position.set(0,long?.009:.023,muzzle);o.add(ring);
  const bore=new T.Mesh(new T.CircleGeometry(long?.014:.008,24),new T.MeshBasicMaterial({color:'#030405',side:T.DoubleSide}));
  bore.position.copy(ring.position);o.add(bore);
  o.material=polymer();
  const flash=new T.Mesh(new T.IcosahedronGeometry(.035),new T.MeshBasicMaterial({color:'#ffdf9a',toneMapped:false}));
  flash.position.set(0,.018,long?-.605:-.14); flash.scale.z=2.4; flash.name='flash';flash.visible=false;o.add(flash);
  return o;
}
function cigar() {
  const parts: Part[] = [];
  const leaf=pic(384,1024,g=>{
    g.fillStyle='#784021';g.fillRect(0,0,384,1024);
    for(let i=0;i<23000;i++){
      g.fillStyle=i%2?'#eea76836':'#29100846';g.fillRect(R()*384,R()*1024,1+R()*2,1+R()*7);
    }
    for(let j=-1;j<6;j++){
      g.lineWidth=2;g.strokeStyle='#33160fc0';g.beginPath();g.moveTo(0,j*200);g.bezierCurveTo(120,j*200+43,280,j*200+147,384,j*200+200);g.stroke();
      for(let k=0;k<22;k++){g.lineWidth=.8;g.strokeStyle='#e6a97065';g.beginPath();g.moveTo(k*18,j*200+k*9);g.lineTo(k*18-6,j*200+k*9+R()*66);g.stroke();}
    }
  });
  const body=new T.Mesh(cy(.014,.013,.158,48),new T.MeshStandardMaterial({map:leaf,bumpMap:leaf,bumpScale:.0013,roughness:.77,envMapIntensity:1.9}));
  body.rotation.x=Q;
  for(const [z,d,c] of [[.038,.03,'#c39643'],[.038,.024,'#551c19'],[.038,.012,'#e1bb69'],[.038,.008,'#201e1c']] as const)
    parts.push([cy(.0148,.0148,d,36),c,0,0,z,Q]);
  const flakes:Part[]=[];for(let i=0;i<32;i++)flakes.push([sp(.002+R()*.002),i%3?'#aea59a':'#403a34',.011*cos(i),.011*sin(i),-.084+R()*.004]);
  const o=clay(parts);o.add(body);
  const ash=clay([...flakes,[cy(.014,.013,.008,24),'#77716b',0,0,-.082,Q]]);ash.name='ash';o.add(ash);
  const cap=clay([[sp(.013),'#683219',0,0,.076]]);cap.name='cap';o.add(cap);
  const cutter=clay([[to(.019,.004),'#e3bd6e',0,0,0],[bx(.034,.009,.003),'#d7e1e2',0,.008,0],[to(.012,.003),'#ac8349',.03,0,0]]);
  cutter.name='cutter';cutter.visible=false;o.add(cutter);
  const ember=new T.Mesh(cy(.014,.014,.005),new T.MeshBasicMaterial({color:'#aa3215',toneMapped:false}));
  ember.rotation.x=Q; ember.position.z=-.081; ember.name='ember';o.add(ember);
  const glow=new T.PointLight('#ff6722',.015,.32);glow.position.z=-.086;glow.name='fire';o.add(glow);
  return o;
}
function variant(kind:'revolver'|'shotgun'|'rifle'){
  const o=firearm(kind!=='revolver');
  const steel='#747679', walnut='#784933';
  const details: Part[]=kind==='revolver'?
    [[cy(.037,.037,.068,32),steel,0,.001,-.012,Q],[cy(.014,.014,.16),steel,0,.023,-.15,Q],[bx(.05,.088,.058,.018),walnut,0,-.074,.07,-.24]]:
    kind==='shotgun'?[[cy(.023,.023,.47),'#292929',0,.008,-.46,Q],[bx(.07,.08,.19,.018),walnut,0,-.004,-.29],[bx(.06,.11,.19),walnut,0,-.01,.22]]:
    [[cy(.037,.037,.274),'#171c24',0,.102,-.02,Q],[cy(.044,.044,.058),'#383934',0,.102,-.155,Q],[cy(.036,.036,.012),'#294459',0,.102,.12,Q],[cy(.014,.014,.28),steel,0,.012,-.57,Q]];
  const fine=details.filter(q=>q[1]==='#784933'), hard=details.filter(q=>q[1]!=='#784933');if(hard.length){const q=clay(hard);q.material=gunmetal();o.add(q);}if(fine.length){const q=clay(fine);q.material=room(new T.MeshStandardMaterial({vertexColors:true,roughness:.42}),false,held('wood',7,{turn:false}));o.add(q);}
  o.getObjectByName('flash')!.position.z=kind==='revolver'?-.25:-.73;
  return o;
}
function drink(coffee:boolean){
  const g=new T.Group();
  const wall=new T.Mesh(cy(.038,.033,.085,32),new T.MeshStandardMaterial({color:coffee?'#f7f0dc':'#afc4db',transparent:true,opacity:coffee?.14:.24,depthWrite:false,roughness:.08}));
  const liquid=new T.Mesh(cy(.034,.031,.067,32),new T.MeshStandardMaterial({color:coffee?'#4c2512':'#e08a22',emissive:coffee?'#000000':'#7a3a05',roughness:.12}));
  liquid.name='liquid';g.add(wall,liquid);
  if(coffee)g.add(clay([[new T.CylinderGeometry(.038,.033,.085,32,1,true),'#e8e4de',0,0,0],[to(.022,.005),'#eeeae1',-.046,0,0],[to(.037,.002),'#e3b457',0,.042,0,Q]]));
  else for(const i of [-1,1]){const ice=new T.Mesh(bx(.024,.024,.024,.005),new T.MeshStandardMaterial({color:'#e4edf7',transparent:true,opacity:.66}));ice.name='ice';ice.position.set(.013*i,.023,.007*i);ice.rotation.set(.3,.6*i,.2);g.add(ice);}
  return g;
}
export const magazines={pistol:12,carbine:24,revolver:6,shotgun:5,rifle:8};
export type Gun = keyof typeof magazines;
export const isGun=(id:string|null):id is Gun=>!!id && Object.hasOwn(magazines,id);
export type ToolId = 'revolver'|'shotgun'|'rifle'| 'pistol' | 'carbine' | 'foam' | 'paint' | 'money' | 'grav' | 'freeze' | 'horn' | 'bull' | 'foamer' | 'dart' | 'ball' | 'putter' | 'gloves' | 'item' | 'cigar' | 'whisky' | 'coffee' | 'racket';
type Tool = { l: string; how: string; at: [number, number, number]; make: () => T.Object3D; rate?: number };
export const TOOLS: Record<ToolId, Tool> = {
  foam: { l: 'Foam blaster', how: 'Click to fire', at: [.19, -.16, -.5], rate: .16, make: () => clay([[bx(.07, .11, .34, .03), '#ff7a1f', 0, 0, 0], [bx(.074, .04, .2), '#2457d6', 0, .02, .02], [cy(.028, .028, .16), '#f4efe4', 0, .015, -.22, Q], [cy(.036, .036, .03), '#ff7a1f', 0, .015, -.3, Q], [cy(.065, .065, .1, 6), '#ffd23f', 0, -.05, -.02, Q], [bx(.055, .15, .07, .02), '#2457d6', 0, -.11, .11, .28], [bx(.02, .05, .08), '#1b2130', 0, .075, .05]]) },
  paint: { l: 'Paint gun', how: 'Hold to paint', at: [.19, -.17, -.52], rate: .09, make: () => clay([[bx(.06, .09, .36, .02), '#22283a', 0, 0, 0], [cy(.017, .017, .26), '#8f9bb0', 0, .012, -.28, Q], [sp(.075), '#ff4fa3', 0, .11, -.02], [cy(.024, .03, .06), '#ff4fa3', 0, .055, -.02], [cy(.03, .03, .16), '#33c2ff', 0, -.12, .06, .2], [bx(.045, .13, .06, .02), '#0f1420', 0, -.1, .14, .3], [bx(.02, .02, .05), '#ffd23f', 0, .052, -.12]]) },
  money: { l: 'Money gun', how: 'Hold to make it rain', at: [.19, -.15, -.48], rate: .055, make: () => clay([[bx(.12, .1, .26, .02), '#d8a63a', 0, 0, 0], [bx(.1, .06, .02), '#2b8a57', 0, .01, -.135], [bx(.1, .05, .22, .004), '#8fd1a6', 0, .072, 0], [bx(.124, .02, .05), '#7a4a16', 0, .02, .06], [cy(.05, .05, .03), '#7a4a16', .07, 0, .02, 0, 0, Q], [bx(.05, .15, .06, .02), '#5b3512', 0, -.11, .08, .25]]) },
  grav: { l: 'Gravity gun', how: 'Hold to lift, let go to throw', at: [.2, -.16, -.54], make: () => clay([[bx(.12, .14, .3, .05), '#39415a', 0, 0, .04], [cy(.05, .07, .16), '#1a2033', 0, 0, -.16, Q], [to(.075, .012), '#ffb51a', 0, 0, -.2], [to(.06, .01), '#ffb51a', 0, 0, -.26], ...[0, 1, 2].map((i): Part => [bx(.018, .018, .16, .006), '#aeb8cc', cos(i * 2.09 + Q) * .075, sin(i * 2.09 + Q) * .075, -.29, sin(i * 2.09 + Q) * .2, -cos(i * 2.09 + Q) * .2]), [cy(.04, .04, .14), '#ffcf70', 0, .09, .05, Q], [bx(.05, .14, .06, .02), '#1a2033', 0, -.13, .12, .3]]) },
  freeze: { l: 'Freeze ray', how: 'Hold to freeze', at: [.19, -.15, -.5], rate: .045, make: () => clay([[sp(.075), '#dff4ff', 0, .01, .04], [cy(.03, .055, .2), '#7fb8e8', 0, .01, -.12, Q], [to(.05, .012), '#f3fbff', 0, .01, -.1], [to(.042, .011), '#f3fbff', 0, .01, -.15], [cy(.034, .024, .04), '#2a70b8', 0, .01, -.235, Q], [bx(.05, .14, .06, .02), '#1f3b62', 0, -.1, .1, .3], [cy(.012, .012, .12), '#2a70b8', .06, .05, .02, Q, .4]]) },
  horn: { l: 'Closing horn', how: 'Click to blow everyone away', at: [.19, -.15, -.48], rate: .9, make: () => clay([[cy(.022, .05, .3), '#d9a640', 0, .02, -.1, -Q], [cy(.05, .105, .1), '#f0c25a', 0, .02, -.29, -Q], [to(.104, .008), '#fff0b8', 0, .02, -.34], [sp(.05), '#1b1e2a', 0, .02, .1], [bx(.04, .12, .05, .02), '#6b3f1a', 0, -.06, .02]]) },
  bull: { l: 'Bull launcher', how: 'Click to launch a golden bull', at: [.3, -.25, -.62], rate: 1.1, make: () => clay([[cy(.085, .085, .62, 26), '#3d4a37', 0, 0, 0, Q], [to(.09, .014), '#d8a63a', 0, 0, -.31], [to(.088, .012), '#d8a63a', 0, 0, .3], [cy(.075, .075, .01, 26), '#05070a', 0, 0, -.312, Q], [bx(.05, .14, .06, .02), '#1b1f1a', 0, -.13, .06, .2], [bx(.03, .1, .05, .01), '#1b1f1a', 0, -.12, -.14], [bx(.02, .07, .1), '#d8a63a', -.09, .06, -.05]]) },
  foamer: { l: 'Fire extinguisher', how: 'Hold to spray', at: [.24, -.32, -.42], rate: .04, make: () => clay([[cy(.075, .075, .32), '#c8202f', 0, 0, 0], [sp(.074), '#c8202f', 0, .16, 0], [cy(.025, .025, .06), '#1b1e2a', 0, .25, 0], [bx(.03, .015, .13), '#1b1e2a', 0, .29, .02], [cy(.014, .03, .16), '#1b1e2a', 0, .25, -.12, -Q - .2], [bx(.1, .1, .002), '#f3efe2', 0, .02, -.076]]) },
  dart: { l: 'Dart', how: 'Click to throw', at: [.13, -.09, -.34], make: () => clay([[cy(.0045, .0012, .05, 8), '#cfd6e4', 0, 0, -.07, -Q], [cy(.007, .006, .06, 10), '#d8a63a', 0, 0, -.02, Q], [cy(.003, .003, .06, 8), '#1b1e2a', 0, 0, .035, Q], [bx(.045, .002, .04, .001), '#e8384f', 0, 0, .065], [bx(.002, .045, .04, .001), '#e8384f', 0, 0, .065]]) },
  ball: { l: 'Basketball', how: 'Look at the basket, hold, let go at the mark', at: [.16, -.24, -.46], make: () => clay([[sp(.12), '#d9691e', 0, 0, 0], [to(.1195, .0025), '#1c0f08', 0, 0, 0], [to(.1195, .0025), '#1c0f08', 0, 0, 0, 0, Q], [to(.1195, .0025), '#1c0f08', 0, 0, 0, Q]]) },
  putter: { l: 'Putter', how: 'Hold to swing, let go to hit', at: [.1, -.62, -.55], make: () => clay([[cy(.008, .008, .95, 8), '#c3ccdb', 0, .1, 0, .25], [cy(.015, .013, .22, 10), '#1b1e2a', 0, .46, .1, .25], [bx(.14, .03, .035), '#8f9bb0', -.05, -.36, -.12]]) },
  gloves: { l: 'Gloves', how: 'Click to punch, walk back to dodge', at: [0, -.2, -.46], rate: .24, make: () => { const g = new T.Group(); for (const s of [-1, 1]) { const o = glove(s); o.name = s < 0 ? 'gloveL' : 'gloveR'; g.add(o); } return g; } },
  item: { l: '', how: 'Click to throw', at: [.22, -.2, -.45], make: () => new T.Group() },
  cigar: { l: 'Cigar', how: 'Take a draw', at: [.135,-.128,-.315], make: cigar },
  pistol: { l: 'Pistol', how: 'Tap to fire', at: [.135,-.125,-.47], rate: .22, make: () => firearm(false) },
  carbine: { l: 'Carbine', how: 'Hold to fire', at: [.14,-.16,-.56], rate: .115, make: () => firearm(true) },

  whisky:{l:'Whisky',how:'Sip',at:[.145,-.138,-.36],make:()=>drink(false)},
  coffee:{l:'Coffee',how:'Sip',at:[.145,-.138,-.36],make:()=>drink(true)},
  revolver:{l:'Revolver',how:'Tap to fire',at:[.135,-.13,-.48],rate:.35,make:()=>variant('revolver')},
  rifle:{l:'Rifle',how:'Tap to fire',at:[.14,-.17,-.58],rate:.65,make:()=>variant('rifle')},
  shotgun:{l:'Shotgun',how:'Tap to fire',at:[.14,-.16,-.58],rate:.58,make:()=>variant('shotgun')},
  racket: { l: 'Newspaper roll', how: 'Click to swat', at: [.18, -.06, -.5], make: () => clay([[cy(.028, .024, .4, 16), '#e9e4d6', 0, .02, 0, -.5], [cy(.0285, .0285, .05, 16), '#b9b2a0', 0, .12, -.055, -.5]]) },
};
export const RACK: ToolId[] = ['foam', 'paint', 'money', 'grav', 'freeze', 'horn', 'bull', 'pistol', 'carbine'];
/** Things that lie around and can be thrown. */
const THINGS: { l: string; r: number; b: number; s: Fx; make: () => T.Mesh }[] = [
  { l: 'mug', r: .055, b: .3, s: 'clink', make: () => clay([[cy(.045, .038, .1), '#e8384f', 0, 0, 0], [cy(.04, .04, .004), '#3a1f10', 0, .047, 0], [to(.027, .007), '#e8384f', .056, 0, 0]]) },
  { l: 'stapler', r: .05, b: .25, s: 'clink', make: () => clay([[bx(.045, .03, .17), '#1f2536', 0, -.02, 0], [bx(.04, .03, .16), '#c8202f', 0, .02, .005, .12]]) },
  { l: 'rubber duck', r: .07, b: .6, s: 'jump', make: () => clay([[sp(.065), '#ffd23f', 0, 0, .01], [sp(.045), '#ffd23f', 0, .075, -.03], [bx(.03, .012, .03), '#ff7a1f', 0, .07, -.08], [sp(.007), '#0a0c12', .02, .09, -.066], [sp(.007), '#0a0c12', -.02, .09, -.066]]) },
  { l: 'desk phone', r: .08, b: .2, s: 'phone', make: () => clay([[bx(.16, .05, .18), '#22283a', 0, -.02, 0, -.12], [bx(.05, .035, .19), '#39415a', -.05, .025, 0], [bx(.06, .004, .08), '#8fa0c0', .035, .012, .02, -.12]]) },
  { l: 'waste bin', r: .15, b: .3, s: 'clink', make: () => clay([[cy(.15, .12, .32, 24), '#39415a', 0, 0, 0], [to(.15, .008), '#8f9bb0', 0, .16, 0, Q], [sp(.05), '#e9e4d6', .03, .15, .02], [sp(.045), '#e9e4d6', -.05, .16, -.03]]) },
  { l: 'stress ball', r: .05, b: .75, s: 'ball', make: () => clay([[sp(.05), '#2fcb9a', 0, 0, 0]]) },
  { l: 'trading book', r: .07, b: .15, s: 'thud', make: () => clay([[bx(.15, .035, .21, .004), '#24425e', 0, 0, 0], [bx(.14, .028, .205, .002), '#efe8d6', .006, 0, 0]]) },
  { l: 'golden bear', r: .075, b: .3, s: 'clink', make: () => clay([[bx(.1, .02, .1), '#22283a', 0, -.06, 0], [sp(.045), '#d8a63a', 0, 0, .01], [sp(.03), '#d8a63a', 0, .035, -.045], [sp(.01), '#d8a63a', .02, .065, -.045], [sp(.01), '#d8a63a', -.02, .065, -.045]]) },
];
type Body = { o: T.Object3D; v: T.Vector3; r: number; b: number; g: number; life: number; w: T.Vector3; still: number; shot?: ToolId; s: Fx; home?: { p: T.Vector3; q: T.Quaternion }; l?: string; hoop?: boolean; col?: string; gone?: boolean };
export type Report = { say: (p: Person, s: string) => void; /** Something wild happened here. */ wild: (x: number, z: number, k: number) => void; held: (l: string) => void; power: (v: number, mark?: boolean) => void; note: (s: string) => void; trophy: (id: string) => void; fx: (n: Fx, p: T.Vector3, k?: number) => void; hitBy: (p: Person, by: string) => void };
export function paintDarts(g: CanvasRenderingContext2D): void { const c = 256, k = 256 / 230; g.fillStyle = '#0c0d12'; g.fillRect(0, 0, 512, 512); const N = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5], ring = (a: number, b: number, A: string, B: string): void => N.forEach((_, i) => { g.beginPath(); g.arc(c, c, b * k, (i - 5.5) * PI / 10, (i - 4.5) * PI / 10); g.arc(c, c, a * k, (i - 4.5) * PI / 10, (i - 5.5) * PI / 10, true); g.fillStyle = i % 2 ? A : B; g.fill(); }); ring(19, 159, '#efe4c8', '#17171c'); ring(95, 109, '#1f8a50', '#cf2a37'); ring(159, 171, '#1f8a50', '#cf2a37'); for (const [r, f] of [[19, '#1f8a50'], [8, '#cf2a37']] as const) { g.fillStyle = f; g.beginPath(); g.arc(c, c, r * k, 0, 7); g.fill(); } g.fillStyle = '#e8e4d8'; g.font = '600 30px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; N.forEach((n, i) => g.fillText(String(n), c + sin(i * PI / 10) * 200 * k, c - cos(i * PI / 10) * 200 * k)); }

export class Toys {
  tool: ToolId | null = null; readonly w: World; private h: Report; readonly hand = new T.Group(); private models = new Map<ToolId, T.Object3D>(); private bodies: Body[] = []; readonly puffs = new Puffs(130); readonly bits = new Bits(420); private down = false; private wait = 0; private kick = 0; private swing = 0; private power = 0; private item: Body | null = null; private lift: { b?: Body; p?: Person } | null = null; private ray: T.Mesh; private glass: T.Mesh[] = []; private cracks: T.Mesh[] = []; private crackT: T.Texture[]; private splats: T.InstancedMesh; private si = 0; private darts: { board: string; n: number; sum: number; l: T.Object3D[] } | null = null; private putt: { b: T.Mesh; v: T.Vector2; n: number; on: boolean } | null = null; hoops = 0; private hoopKey = 'hall'; targets: { o: T.Mesh; down: number; x: number; v: number }[] = []; round: { t: number; n: number; shots: number } | null = null; fight: { p: Person; hp: number; me: number; t: number; wind: number; box: [number, number] } | null = null; private bag = [0, 0, 0, 0]; private fling: { t: number; f: () => void }[] = []; sips = 0; mess = 0; private q0 = new T.Quaternion(); private stuck: T.Object3D[] = [];
  ammo={...magazines};
  inspecting=false;
  private reloadTime=0;
  private casingPool: {o:T.Mesh; v:T.Vector3; t:number}[]=[];
  private cut=false;
  private lit=false;
  private ash=0;private cutting=0;
  private lighterTime=0;
  private updateLabel(){
    const id=this.tool;
    if(isGun(id))this.h.held(TOOLS[id].l+' · '+(this.reloadTime?'Reloading':this.ammo[id]+' / '+magazines[id]));
    if(id==='cigar')this.h.held('Cigar · '+(!this.cut?'Cut the cap':!this.lit?'Light it':this.ash>=3?'Tap off ash':'Take a draw'));
  }
  inspect(){this.inspecting=!this.inspecting;this.down=false;if(!this.inspecting)this.hand.children[0]?.rotation.set(0,0,0);}
  reload(){
    if(!isGun(this.tool)||this.reloadTime||this.ammo[this.tool]===magazines[this.tool])return;
    this.reloadTime=1.05;this.down=false;this.inspecting=false;this.h.fx('click',this.w.pos);this.updateLabel();
  }
  private eject(){
    let c=this.casingPool.find(x=>x.t<=0);
    if(!c){
      if(this.casingPool.length>=32)return;
      const o=new T.Mesh(cy(.005,.005,.022,10),new T.MeshStandardMaterial({color:'#e7b864',metalness:.65,roughness:.22}));
      this.w.scene.add(o);this.casingPool.push(c={o,v:V(),t:0});
    }
    c.t=6;c.o.visible=true;
    c.o.position.copy(this.hand.children[0]!.getWorldPosition(V()));
    c.v.set(1+R(),1+R(),R()-.5).applyQuaternion(this.w.cam.quaternion);
  }
  constructor(w: World, h: Report) {
    this.w = w; this.h = h; w.off.push(()=>{this.smokeMap?.dispose();for(const q of this.wisps)q.mesh.material.dispose();}); w.scene.add(this.hand, this.puffs.o, this.bits.o); w.noMirror.push(this.hand, this.puffs.o); this.hand.traverse(o => { o.frustumCulled = false; }); this.ray = new T.Mesh(cy(.02, .035, 1, 10), new T.MeshBasicMaterial({ color: new T.Color('#ffb51a').multiplyScalar(1.5), transparent: true, opacity: .55, toneMapped: false, depthWrite: false })); this.ray.visible = false; w.scene.add(this.ray);
    w.scene.traverse(o => { if (o instanceof T.Mesh && o.userData.glass) this.glass.push(o); }); this.crackT = [0, 1, 2].map(() => pic(256, 256, g => { const cx = 90 + R() * 76, cyy = 90 + R() * 76, arms = Array.from({ length: 13 }, (_, i) => { const a = i / 13 * 6.283 + R() * .3; return Array.from({ length: 7 }, (_, k) => [cx + cos(a + (R() - .5) * .25) * k * 34, cyy + sin(a + (R() - .5) * .25) * k * 34] as const); }); for (let i = 0; i < 13; i++) { const a = arms[i]!, b = arms[(i + 1) % 13]!; for (let k = 0; k < 6; k++) { if (R() > .62 - k * .06) { g.fillStyle = R() > .3 ? 'rgba(2,3,6,.93)' : 'rgba(200,220,255,.16)'; g.beginPath(); g.moveTo(...a[k]!); g.lineTo(...a[k + 1]!); g.lineTo(...b[k + 1]!); g.lineTo(...b[k]!); g.fill(); } } g.strokeStyle = 'rgba(225,236,255,.85)'; g.lineWidth = 1.3; g.beginPath(); for (const p of a) g.lineTo(...p); for (const k of [1, 2, 4]) { g.moveTo(...a[k]!); g.lineTo(...b[k]!); } g.stroke(); } }));
    this.splats = new T.InstancedMesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: pic(128, 128, g => { g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 30, 0, 7); g.fill(); for (let i = 0; i < 26; i++) { const a = R() * 6.3, d = 24 + R() * 34; g.beginPath(); g.arc(64 + cos(a) * d, 64 + sin(a) * d, 2 + R() * 9, 0, 7); g.fill(); } }), transparent: true, alphaTest: .4, polygonOffset: true, polygonOffsetFactor: -4, side: T.DoubleSide }), 160); this.splats.frustumCulled = false; const c = new T.Color(); for (let i = 0; i < 160; i++) { this.splats.setMatrixAt(i, new T.Matrix4().makeScale(0, 0, 0)); this.splats.setColorAt(i, c); } w.scene.add(this.splats);
    // Props on the desks and next to them
    const spots: [number, number, number][] = []; for (const [i, [x, z]] of w.seats.entries()) { spots.push([x - .62, .82, z + .1], [x + .66, .82, z + .08]); if (i % 3 === 0) spots.push([x + 1.05, .16, z + .5]); } for (const [x, z] of [[18, -6.6], [23.4, -1.7], [30.4, 6.9], [37.2, -6.6], [30.4, -1.7], [18, 6.9]] as const) spots.push([x - 1.7, .82, z + .15], [x + 1.75, .82, z + .1], [x + 2.4, .16, z + .7]); spots.push([-8.9, 1.2, 26.8], [-7.2, .88, 26.9], [10.6, .86, 12.6], [10.3, .86, 14.4]);
    spots.forEach(([x, y, z], i) => { const k = y < .3 ? THINGS[4]! : THINGS[[0, 1, 2, 3, 5, 6, 7][i * 3 % 7]!]!, o = k.make(); o.position.set(x, y + k.r * .2, z); o.rotation.y = R() * 6; w.scene.add(o); const b: Body = { o, v: V(), w: V(), r: k.r, b: k.b, g: 1, life: Infinity, still: 9, s: k.s, l: k.l }; b.home = { p: o.position.clone(), q: o.quaternion.clone() }; this.bodies.push(b); w.hits.push({ o, l: () => this.lift || this.item === b ? '' : `Pick up the ${k.l}`, far: 3, run: () => this.grab(b) }); });
    for (const [i, id] of RACK.entries()) { const o = TOOLS[id].make(); o.scale.setScalar(1.15); o.position.set(29.42, i >= 6 ? 1.02 + (i - 6) * .55 : 2.22 - (i % 3) * .42, i >= 6 ? 23.3 : i < 3 ? 22.1 : 24.5); w.zones.range.add(o); const k = new T.Mesh(new T.BoxGeometry(.3, .36, .9), new T.MeshBasicMaterial({ visible: false })); k.position.copy(o.position); w.zones.range.add(k); w.hits.push({ o: k, r: 'range', far: 4, l: () => `Take the ${TOOLS[id].l.toLowerCase()}`, run: () => this.take(id) }); }
    for (let i = 0; i < 6; i++) { const red = i % 3 !== 1, o = clay([[bx(.42, .8, .1, .08), red ? '#d92b3a' : '#27b887', 0, .55, 0], [cy(.025, .025, .3), red ? '#7d1420' : '#0f6b4c', 0, 1.08, 0], [bx(.08, .1, .02), '#0a0c12', -.09, .66, .055], [bx(.08, .1, .02), '#0a0c12', .09, .66, .055], [bx(.2, .035, .02), '#0a0c12', 0, .45, .055], [cy(.03, .03, .3), '#39415a', 0, .08, 0]]); o.position.set(31.5 + i * 1.6, .1, 28.4 + (i % 3) * 1.1); o.rotation.y = PI; w.zones.range.add(o); o.userData.red = red; this.targets.push({ o, down: 0, x: o.position.x, v: (i % 2 ? 1 : -1) * (.35 + i * .08) }); }
    w.screens.darts!.paint(paintDarts); w.every.push((dt, t) => this.step(dt, t));
  }
  // ---- in the hand ----
  private placed=new Map<ToolId,T.Object3D>();
  collect(id?:ToolId){
    for(const [item,o] of this.placed){
      if(id&&item!==id)continue;
      this.w.hits=this.w.hits.filter(h=>h.o!==o);
      o.removeFromParent();this.placed.delete(item);
    }
  }
  placeHere(){
    const id=this.tool,w=this.w,o=this.hand.children[0];
    if(!id||!o)return;
    if(id==='item'){this.drop();return;}
    if(!this.models.has(id)||['putter','ball','dart','gloves'].includes(id)){this.h.note('Finish the game first');return;}
    const v=w.cam.getWorldDirection(V());v.y=0;v.normalize();
    const p=w.cam.position.clone().addScaledVector(v,.8);
    const desk=Math.abs(p.x)<1.48&&Math.abs(p.z-3.7)<.52;
    if(!desk&&!w.free(p.x,p.z)){this.h.note('Move closer to your desk or face a clear spot');return;}
    this.drop();
    const wrist=o.getObjectByName('wrist');if(wrist)wrist.visible=false;
    const fire=o.getObjectByName('fire');if(fire)fire.visible=false;
    const flash=o.getObjectByName('flash');if(flash)flash.visible=false;
    const height=id==='cigar'?.018:isGun(id)?.04:.064;
    o.rotation.set(0,w.yaw+Math.PI*.5,isGun(id)?Math.PI*.5:0,'YXZ');
    o.position.set(p.x,(desk?.77:0)+height,p.z);
    (desk?w.desktop:w.scene).add(o);this.placed.set(id,o);
    w.hits.push({o,l:()=>'Pick up '+TOOLS[id].l,run:()=>this.take(id)});
    this.h.note('Placed · pick up or recall from inventory');
  }
  take(id: ToolId | null, model?: T.Object3D): void { this.drop(); if (!id) return;this.collect(id); this.tool = id; let m = model ?? this.models.get(id); if (!m) { m = TOOLS[id].make();
      if(id!=='item'){const h=grip(id);if(h)m.add(h);}
      if(id==='cigar'){
        const lighter=clay([[bx(.038,.06,.02,.004),'#b68c49',0,0,0],[bx(.024,.018,.018),'#969897',0,.038,0],[bx(.035,.024,.021),'#d0a55c',-.03,.036,0,0,0,.65]]);
        lighter.name='lighter';lighter.position.set(0,-.08,-.08);
        const fire=new T.Mesh(sp(.009),new T.MeshBasicMaterial({color:'#ffbb32'}));fire.scale.y=2;fire.position.y=.065;lighter.add(fire);lighter.visible=false;m.add(lighter);
      }
      this.models.set(id, m); } m.traverse(o => { o.frustumCulled = false; }); m.traverse(o=>{if(o instanceof T.Mesh && o.material.name==='tailoring')o.material.color.set(suits[floorSave().suit??0]!);if(o instanceof T.Mesh && o.material.name==='watch')o.material.color.set(metals[floorSave().watch??0]!);});
    if(id==='coffee'||id==='whisky')this.sips=0;
    this.hand.clear(); this.hand.add(m);const fire=m.getObjectByName('fire');if(fire)fire.visible=true; if(id==='item'){let h=this.palm;if(!h)h=this.palm=grip('item')!;const q=new T.Group();q.add(m,h);this.hand.clear();this.hand.add(q);m.position.set(0,0,0);m=q;} m.position.set(...TOOLS[id].at); m.rotation.set(0, 0, 0); this.swing = 1; this.raise = 1; this.act = null; this.recoil = this.recoilV = 0; this.power = 0; this.w.aim = d => this.use(d); this.h.fx('click', this.w.pos, .5); this.h.held(`${id === 'item' ? this.item?.l ?? '' : TOOLS[id].l}. ${TOOLS[id].how}`); this.updateLabel(); if (id === 'dart') this.darts ??= { board: 'hall', n: 0, sum: 0, l: [] }; }
  drop(): void { if(this.w.game==='darts'||this.w.game==='hoop')this.w.game='';this.inspecting=false; this.cutting=this.reloadTime=this.lighterTime=0; if (this.lift) this.letGo(0); if (this.item) { const b = this.item; this.item = null; b.o.position.copy(this.ahead(.5)); this.w.scene.add(b.o); b.o.scale.setScalar(1); b.still = 0; b.v.set(0, 0, 0); } if (this.fight && this.tool === 'gloves') this.fight = null; this.tool = null; this.drawTime = this.wait = this.kick = 0; this.down = false; this.hand.clear(); this.w.aim = null; this.h.held(''); this.h.power(0); }
  private grab(b: Body): void { const o = b.o; this.take('item', o); this.item = b; o.rotation.set(0, .4, 0); o.position.set(0, max(-.02, b.r - .055), 0); this.h.held(`${b.l![0]!.toUpperCase()}${b.l!.slice(1)}. Click to throw`); }
  private palm?: T.Group; private raise = 0; private recoil = 0; private recoilV = 0; private swayX = 0; private swayY = 0; private yaw0 = 0; private pitch0 = 0; private side = 1; private trigger = 0;
  /** What the hand is doing right now, from 0 to 1. */
  private act: { k: 'sip' | 'punch' | 'swat'; u: number; d: number } | null = null;
  private dir = V(); private ahead(d: number): T.Vector3 { return this.w.cam.position.clone().addScaledVector(this.dir, d); }
  use(down: boolean): boolean {
    const t = this.tool; if (!t) return false; if(this.inspecting||this.reloadTime)return true; /* A finger taps once to start and once more to let go. */ if (!this.w.held && (t === 'ball' || t === 'putter' || t === 'grav')) { if (!down) return true; down = !this.down; } if (!down) { const was = this.down; this.down = false; if (!was) return true; if (t === 'ball' || t === 'putter') { if (this.power > .04) this.release(); this.power = 0; this.h.power(0); } if (t === 'grav' && this.lift) this.letGo(13); return true; }
    this.aimed(); if (this.down) return true; this.down = true;
    if (t !== 'racket') this.trip(t); // At once, so that even the shortest click counts
    if (t === 'dart') this.dart(); else if (t === 'item') { const b = this.item!; this.item = null; this.hand.clear(); this.w.scene.add(b.o); b.o.position.copy(this.ahead(.55)); b.v.copy(this.dir).multiplyScalar(12.5).add(V(this.w.vel.x, 1.4, this.w.vel.y)); b.w.set(R() * 9, R() * 9, R() * 9); b.still = 0; this.tool = null; this.w.aim = null; this.down = false; this.h.held(''); this.h.fx('whoosh', this.ahead(1), .8); } else if (t === 'cigar') this.puff(); else if (t === 'whisky' || t === 'coffee') { if (this.act) return true; this.act = { k: 'sip', u: 0, d: 1.35 }; this.sips++; this.h.fx('clink', this.w.pos, .4); if (this.sips % 4 === 0) { this.h.note(t === 'whisky' ? 'Empty glass. Another one is at the bar.' : 'Empty cup.'); setTimeout(() => { if (this.tool === t && this.sips===4) this.drop(); }, 1450); } } else if (t === 'grav') this.pull(); else if (t === 'ball' || t === 'putter') this.power = .01; else if (t === 'gloves' || t === 'racket') this.punch(); 
    return true;
  }
  /** Fires as soon as the tool is ready again. Single shots need a new click. */
  private trip(t: ToolId): void { const rate = TOOLS[t].rate; if (!rate || t === 'gloves' || this.wait > 0) return; this.wait = rate; this.fire(); if (['foam', 'horn', 'bull', 'pistol', 'shotgun', 'revolver', 'rifle'].includes(t)) this.down = false; }
  private aimed(): void { this.w.cam.updateMatrixWorld(); this.w.cam.getWorldDirection(this.dir); if (!this.w.held && this.w.shot.lengthSq()) { this.dir.copy(this.w.shot).normalize(); if (this.tool === 'dart') this.dir.add(V((R() - .5) * .024, (R() - .5) * .024, 0)).normalize(); } }
  private drawTime = 0;
  private wisps: { mesh:T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>; p:T.Vector3; v:T.Vector3; age:number; life:number; wide:boolean }[] = [];
  private smokeMap?: T.CanvasTexture;
  private smoke(p:T.Vector3,v:T.Vector3,wide=false) {
    this.smokeMap ??= pic(128,128,g=>{
      const a=g.createRadialGradient(64,64,0,64,64,64);
      a.addColorStop(0,'#e1e6ef'); a.addColorStop(.38,'#bec9d88a'); a.addColorStop(1,'#abb8c800');
      g.fillStyle=a;g.fillRect(0,0,128,128);
      g.globalCompositeOperation='destination-out';
      for(let i=0;i<56;i++){
        const x=R()*128,y=R()*128,r=R()*23+3,b=g.createRadialGradient(x,y,0,x,y,r);b.addColorStop(0,'#0009');b.addColorStop(1,'#0000');g.fillStyle=b;g.fillRect(x-r,y-r,2*r,2*r);
      }
    });
    let q=this.wisps.find(x=>x.age>=x.life);
    if(!q){
      if(this.wisps.length>=56)return;
      const mesh=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map:this.smokeMap,transparent:true,depthWrite:false,toneMapped:false}));
      this.w.scene.add(mesh);
      this.wisps.push(q={mesh,p,v,age:0,life:1,wide});
    }
    Object.assign(q,{p,v,age:0,life:wide?1.8:1.04,wide});q.mesh.visible=true;
  }
  private drift(dt:number,t:number) {
    for(const q of this.wisps){
      if(!q.mesh.visible)continue;
      q.age+=dt; const f=q.age/q.life;
      if(f>=1){q.mesh.visible=false;continue;}
      q.mesh.position.copy(q.p).addScaledVector(q.v,(1-Math.exp(-q.age*1.6))/1.6);
      q.mesh.position.y+=q.age*q.age*.105;
      q.mesh.position.x+=Math.sin(t*4-f*9)*f*.048;
      q.mesh.quaternion.copy(this.w.cam.quaternion);q.mesh.rotateZ(q.age*1.14+q.p.x*3);
      const size=q.wide?.058+f*.63:.013+f*.085;
      q.mesh.scale.set(size,size*(q.wide?1:2.1),1);
      q.mesh.material.opacity=(1-f)**1.6*(q.wide?.22:.35);
    }
  }
  puff(): void {
    if(this.drawTime>0||this.lighterTime||this.cutting)return;
    if(!this.cut){this.cut=true;this.cutting=.75;this.h.fx('click',this.w.pos);this.swing=1;this.updateLabel();return;}
    if(!this.lit){this.lit=true;this.lighterTime=1.45;this.h.fx('flick',this.w.pos);this.updateLabel();return;}
    if(this.ash>=3){this.ash=0;this.swing=1;const p=this.hand.children[0]?.getObjectByName('ember')?.getWorldPosition(V());if(p)this.bits.burst(P3(p),10,.12,['#b1aa9c','#59473a'],.004,.003,1,.6,1);this.updateLabel();return;}
    this.ash++;this.updateLabel();
    this.drawTime = 2.8;
    this.h.fx('puff',this.w.pos,.36);
  }
  private drawCigar(m: T.Object3D, dt:number, t:number) {
    const w=this.w, before=this.drawTime;
    this.drawTime=max(0,before-dt);
    const u=2.8-this.drawTime, smooth=(x:number)=>T.MathUtils.smoothstep(x,0,1);
    const pull=smooth(u/.65)*(1-smooth((u-1.28)/.68));
    const breathe=w.calm?0:sin(t*2.7)*.003;
    m.position.set(.13-.11*pull,-.124+.097*pull+breathe,-.31+.154*pull);
    m.rotation.set(.16-.33*pull,.42-.2*pull,.09);
    const ember=m.getObjectByName('ember') as T.Mesh<T.BufferGeometry,T.MeshBasicMaterial>;
    const lighter=m.getObjectByName('lighter')!;lighter.visible=this.lighterTime>0;
    this.lighterTime=max(0,this.lighterTime-dt);
    lighter.position.y=-.078-.2*(1-sin(this.lighterTime/1.45*PI));
    this.cutting=max(0,this.cutting-dt);
    const cutter=m.getObjectByName('cutter')!;cutter.visible=this.cutting>0;
    cutter.position.set(.13*(1-sin(this.cutting/.75*PI)),0,.077);
    m.getObjectByName('cap')!.visible=!this.cut||this.cutting>.39;
    const ash=m.getObjectByName('ash')!;ash.visible=this.lit;
    ash.position.z=-this.ash*.004;
    ember.visible=this.lit;
    if(!this.lit){(m.getObjectByName('fire') as T.PointLight).intensity=0;return;}
    ember.material.color.setRGB(.34+pull*2,.035+pull*.24,.004+pull*.02);
    (m.getObjectByName('fire') as T.PointLight).intensity=.004+.026*pull;
    if(R()<dt*24){
      const p=ember.getWorldPosition(V());
      this.smoke(p,V(.026*sin(t*4),.24,.02*cos(t*3)));
    }
    if(before>1.15 && this.drawTime<=1.15) this.h.fx('puff',w.pos,.72);
    if(u>1.65 && u<2.64 && R()<dt*28){
      const d=V(.07*sin(t*10),.075+.05*R(),-1.25+R()*.24).applyQuaternion(w.cam.quaternion);
      const p=V(0,-.045,-.26).applyQuaternion(w.cam.quaternion).add(w.cam.position);
      this.smoke(p,d,true);
    }
  }
  // ---- physical games ----
  private dartsMode=0;
  private left=301;
  private frameStart=301;
  private targetNumber=1;
  private rush=0;
  private total=0;
  private shots=0;
  private limit=0;
  startDarts(key: string): void { const d = this.w.props.boards[key], n = [sin(d.a), cos(d.a)] as const; for (const o of this.darts?.l ?? []) o.removeFromParent(); this.darts = { board: key, n: 0, sum: 0, l: [] }; this.w.glide(d.x + n[0]! * 2.45, d.z + n[1]! * 2.45, atan2(n[0]!, n[1]!), .03); this.take('dart');this.w.game='darts';this.frameStart=this.left;
    this.w.panels.darts={title:'Darts',state:()=>this.dartsMode===0?'High score · '+this.darts!.sum:this.dartsMode===1?'301 · '+this.left+' left · double out':'Around the clock · hit '+this.targetNumber,
    buttons:[['Mode',()=>{this.left=301;this.targetNumber=1;this.dartsMode=(this.dartsMode+1)%3;this.startDarts(key);}],['Restart',()=>{this.left=301;this.targetNumber=1;this.startDarts(key);}]]};
  }
  private dart(): void {
    const D=this.darts!;if(D.n>=3)return;const d = this.w.props.boards[D.board], n = V(sin(d.a), 0, cos(d.a)), c = V(d.x, 1.73, d.z).addScaledVector(n, .055), o = this.w.cam.position, k = this.dir.dot(n), s = c.clone().sub(o).dot(n) / k; this.down = false; if (!(s > 0) || s > 9) { this.h.note('Stand at the line and aim at the board'); return; } const hit = o.clone().addScaledVector(this.dir, s), side = V(-n.z, 0, n.x), x = -hit.clone().sub(c).dot(side) * 1000, y = (hit.y - c.y) * 1000 - 14, [pt, l] = dartPoints(x, y), m = TOOLS.dart.make(); m.quaternion.copy(this.w.cam.quaternion); hit.y -= .014; const a = this.ahead(.35); this.w.scene.add(m); m.position.copy(a); D.l.push(m); D.n++; D.sum += pt; const T0 = clock.value; this.h.fx('whoosh', a, .5); this.hand.visible = D.n < 3;
    const fly = (): void => { const q = min(1, (clock.value - T0) / .16); m.position.lerpVectors(a, hit, q); if (q < 1) this.fling.push({ t: 0, f: fly }); else { if(D!==this.darts||this.tool!=='dart')return;this.h.fx('dart', hit);
      if(this.dartsMode===1){
        const next=this.left-pt;
        if(!next&&(l.startsWith('Double')||l==='Bull')){this.h.trophy('darts');this.left=301;D.n=3;this.h.note('Checked out');}
        else if(next<2){this.left=this.frameStart;D.n=3;this.h.note('Bust · score restored');}
        else this.left=next;
      }else if(this.dartsMode===2&&Number(l.split(' ').at(-1))===this.targetNumber){
        if(++this.targetNumber===21){this.targetNumber=1;this.h.trophy('darts');this.h.note('All twenty numbers');}
      }
      if(!this.dartsMode) this.h.note(`${l}${D.n < 3 ? `. ${D.sum} so far` : `. ${D.sum} with three darts`}`); if (D.n >= 3) { if (!this.dartsMode&&record('darts', D.sum)) this.h.note(`${D.sum}. Your best round`); if (D.sum >= 100) this.h.trophy('darts'); this.fling.push({ t: 1.6, f: () => { this.hand.visible = true; if (this.darts === D && this.tool === 'dart') this.startDarts(D.board); } }); } } }; this.fling.push({ t: 0, f: fly });
  }
  startHoop(key: string): void { this.hoopKey = key; this.hoops = 0; const h = this.w.props.hoops[key], z = this.w.free(h.x, h.z - 4) ? h.z - 4 : h.z - 3; this.w.glide(h.x, z, PI, .3); this.take('ball');this.rush=this.limit=this.total=this.shots=0;this.w.game='hoop';
    this.w.panels.hoop={title:'Basketball',state:()=>this.rush?Math.ceil(this.rush)+'s · '+this.total+' made':this.limit?'Made '+this.total+' · shots '+this.shots+'/10':this.hoops+' in a row',
      buttons:[['60 seconds',()=>{this.total=this.shots=this.limit=0;this.rush=60;}],['Ten shots',()=>{this.total=this.shots=this.rush=0;this.limit=10;}],['Free',()=>this.startHoop(key)]]};
    this.h.note('Three baskets in a row are good. Five are a trophy.'); }
  startPutt(): void { this.w.glide(-4.3, 31.1, Q, -.42, 1.55); this.take('putter'); if (!this.putt) { const b = clay([[sp(.03), '#f7f7f2', 0, 0, 0]]); this.w.scene.add(b); this.putt = { b, v: new T.Vector2(), n: 0, on: false }; } this.putt.b.position.set(-5.3, .05, 31.1); this.putt.v.set(0, 0); this.putt.n = 0; this.putt.on = false; }
  private release(): void {
    if (this.tool === 'putter') { const p = this.putt!; if (p.on) return; p.v.set(this.dir.x, this.dir.z).normalize().multiplyScalar(.8 + this.power * 5.6); p.on = true; p.n++; this.swing = 1; this.h.fx('dart', p.b.position, .5); return; }
    if(this.limit&&this.shots>=this.limit){this.h.note('Round complete · '+this.total+' / 10');return;}
    this.shots++;
    const o = TOOLS.ball.make(); o.position.copy(this.ahead(.5)); this.w.scene.add(o); this.bodies.push({ o, v: this.arc(o.position), w: V(-6, 0, 0), r: .12, b: .72, g: 1, life: 9, still: 0, s: 'ball', hoop: true }); this.hand.visible = false; this.fling.push({ t: .7, f: () => { this.hand.visible = true; } });
  }
  /** Aimed at a basket, the mark on the bar is the right strength and the arc is a real one. Anywhere else it is a plain throw. */
  private arc(p: T.Vector3): T.Vector3 { const l = Object.values(this.w.props.hoops as Record<string, { x: number; y: number; z: number }>), h = l.find(o => hypot(o.x - p.x, o.z - p.z) < 11 && o.z > p.z); if (h) { const D = hypot(h.x - p.x, h.z - p.z), off = Math.atan2(this.dir.x, this.dir.z) - Math.atan2(h.x - p.x, h.z - p.z); if (D > .7 && abs(off) < .2 && this.dir.y > -.15) { const a = Math.max(.95, Math.atan2(h.y - p.y, D) + .5), v = Math.sqrt(9.8 * gravity.value * D * D / (2 * cos(a) ** 2 * (D * Math.tan(a) - h.y + p.y))) * (1 + (this.power - .54) * .5), k = Math.atan2(h.x - p.x, h.z - p.z) + off * .6; return V(sin(k) * cos(a) * v, sin(a) * v, cos(k) * cos(a) * v); } } return this.dir.clone().multiplyScalar(3.7 + this.power * 6).add(V(0, 2.1, 0)); }
  startFight(p: Person): void { this.take('gloves'); this.fight = { p, hp: 10, me: 5, t: 1.2, wind: 0, box: [1, 29.9] }; p.route = []; p.g.position.set(1, .5, 28.9); this.w.glide(1, 31, 0, -.05, 1.9); this.h.note('He raises his arms before he hits. Step back in time.'); this.h.fx('phone', p.g.position); }
  private punch(): void {
    this.down = false; if (this.wait > 0) return; this.wait = .24; this.side = -this.side; this.act = { k: this.tool === 'gloves' ? 'punch' : 'swat', u: 0, d: this.tool === 'gloves' ? .26 : .34 }; this.h.fx('whoosh', this.ahead(.6), .5); const f = this.fight, b = this.w.props.bag as T.Group, B = V(5, 2.1, 30.4); if (hypot(this.w.pos.x - 5, this.w.pos.z - 30.4) < 1.7) { this.hitBag(); void B; return; }
    let best: Person | null = null, d = 1.95; for (const p of this.w.people) { const dx = p.g.position.x - this.w.pos.x, dz = p.g.position.z - this.w.pos.z, q = hypot(dx, dz), l = hypot(this.dir.x, this.dir.z) || 1; if (!p.away && q < d && (q < .6 || (dx * this.dir.x + dz * this.dir.z) / q / l > .6)) { d = q; best = p; } } if (!best) return; void b; this.h.fx('thud', best.g.position); if (f && best === f.p) { f.hp--; best.mark('#f0a0a8'); best.b2(this.dir); if (f.hp <= 0) { this.h.note('Knockout. He says you cheated.'); this.h.trophy('fight'); record('fight', f.me); best.throwBy(this.dir.x * 3, 3, this.dir.z * 3); this.h.fx('cheer', best.g.position); this.drop(); } else this.h.note(`${f.hp} to go. You have ${f.me} left`); } else this.wound(best, best.g.position.clone().addScaledVector(V(this.dir.x, 0, this.dir.z).normalize(), -.3).setY(best.g.position.y + best.seat + .85), this.dir, this.tool === 'gloves' ? 1.1 : .8, 4.4, this.tool === 'gloves' ? 'glove' : 'newspaper');
  }
  hitBag(): void { const k = atan2(5 - this.w.pos.x, 30.4 - this.w.pos.z); this.bag[2]! += cos(k) * 2.6; this.bag[3]! -= sin(k) * 2.6; this.h.fx('thud', V(5, 2, 30.4), 1.1); }
  coin(): void { const c = this.w.props.coin as T.Mesh; if (!c || c.userData.t) return; const up = R() < .5, T0 = clock.value; c.userData.t = 1; this.h.fx('chip', c.position); const f = (): void => { const q = min(1, (clock.value - T0) / 1.15); c.position.y = 1 + sin(q * PI) * 1.1; c.rotation.x = .3 + q * PI * (up ? 10 : 11); if (q < 1) { this.fling.push({ t: 0, f }); return; } c.userData.t = 0; this.streak = up ? this.streak + 1 : 0; this.h.fx('clink', c.position); this.h.note(up ? `Heads. Long${this.streak > 1 ? `, ${this.streak} in a row` : ''}` : 'Tails. Short'); if (this.streak >= 3) this.h.trophy('coin'); }; this.fling.push({ t: 0, f }); } private streak = 0;
  // ---- wild things ----
  private spawn(o: T.Object3D, v: number, x: Partial<Body>): void { o.position.copy(this.ahead(.7)).add(V(.1, -.08, 0).applyQuaternion(this.w.cam.quaternion)); o.quaternion.copy(this.w.cam.quaternion); this.w.scene.add(o); this.bodies.push({ o, v: this.dir.clone().multiplyScalar(v), w: V(), r: .03, b: .3, g: .35, life: 7, still: 0, s: 'thud', ...x }); const s = this.bodies.filter(b => b.shot); if (s.length > 46) this.remove(s[0]!); }
  private remove(b: Body): void { b.gone = true; b.o.removeFromParent(); this.bodies = this.bodies.filter(x => x !== b); }
  private inCone(p: T.Vector3, far: number, wide: number): number { const d = p.clone().sub(this.w.cam.position), l = d.length(); return l < far && d.normalize().dot(this.dir) > wide && this.sees(p) ? 1 - l / far : 0; }
  private sees(p: T.Vector3): boolean { const a = this.w.cam.position, d = p.clone().sub(a), n = Math.ceil(d.length() / .3); for (let i = 1; i < n; i++) { const q = a.clone().addScaledVector(d, i / n); if (this.w.solid.some(b => (b[4] ?? H) > 2.6 && q.x > b[0] && q.x < b[2] && q.z > b[1] && q.z < b[3])) return false; } return true; }
  private fire(): void {
    const w = this.w, t = this.tool!, m = this.ahead(.75).add(V(.16, -.12, 0).applyQuaternion(w.cam.quaternion)); this.kick = t === 'bull' ? 1 : t === 'horn' ? .8 : .35; if (t === 'foam' || t === 'paint' || t === 'bull' || isGun(t)) { if (roomAt(w.pos.x, w.pos.z) === 'range' && this.round) this.round.shots++; }
    if (isGun(t)) {
      if(!this.ammo[t]){this.reload();return;}
      this.ammo[t]--; this.eject(); this.updateLabel();
      this.h.fx('shot',m,t==='pistol'?.65:.82);
      this.kick=t==='pistol'?.64:.39;
      if (!w.calm) w.shake=Math.max(w.shake,.009);
      this.recoilV+=t==='pistol'?3.1:t==='carbine'?1.9:t==='revolver'?4.6:5.4;this.trigger=1;if(!w.held||!w.calm)w.pitch=min(1.2,w.pitch+(t==='carbine'?.004:t==='pistol'?.008:.016));
      const origin=w.cam.position, aim=this.dir.clone(), pellets=t==='shotgun'?7:1; let met=false;
      for(let i=0;i<pellets;i++){
        const d=i?aim.clone().add(V((R()-.5)*.09,(R()-.5)*.09,(R()-.5)*.09)).normalize():aim, ray=new T.Raycaster(origin,d,0,45);
        const hit=ray.intersectObjects(this.targets.filter(q=>q.down<=0).map(q=>q.o),false)[0], who=this.inWay(d);
        if(who&&(!hit||who.l<hit.distance)){met=true;this.wound(who.p,who.at,d,{pistol:1,carbine:.75,revolver:2,rifle:3,shotgun:1}[t],t==='rifle'?6:t==='shotgun'?4.2:3.2,'shot');continue;}
        if(hit && w.here==='range'){this.knock(this.targets.find(q=>q.o===hit.object)!,hit.point);continue;}
        const point=!i&&w.here==='hall'?w.wreck(ray):null;
        if(point){this.bits.burst(P3(point),24,2.8,['#76ccff','#edf7ff']);this.h.wild(w.pos.x,w.pos.z,1);continue;}
        // Nobody there: sparks where the shot ends
        const q=origin.clone();for(let n=0;n<260;n++){q.addScaledVector(d,.12);if(this.wall(q,.02)){this.bits.burst(P3(q),i?4:9,1.5,['#ffe1a0','#ffb347','#8f9bb0'],.012,.012,6,.4,2);break;}}
      }
      if(!met)this.h.wild(w.pos.x,w.pos.z,.45);
      return;
    }
    if (t === 'foam') { const o = clay([[cy(.016, .016, .07, 10), '#ff7a1f', 0, 0, 0, Q], [sp(.018), '#2457d6', 0, 0, -.037]]); this.spawn(o, 25, { shot: t, b: .35 }); this.h.fx('pop', m); this.h.wild(w.pos.x, w.pos.z, .15); }
    else if (t === 'paint') { const c = ['#ff4fa3', '#33c2ff', '#ffd23f', '#3fe08a', '#ff7a1f'][Math.floor(R() * 5)]!, o = clay([[sp(.034), c, 0, 0, 0]]); this.dir.add(V((R() - .5) * .03, (R() - .5) * .03, (R() - .5) * .03)).normalize(); this.spawn(o, 27, { shot: t, col: c }); this.h.fx('pop', m, .6); this.h.wild(w.pos.x, w.pos.z, .12); }
    else if (t === 'money') { const c = [new T.Color('#8fd1a6'), new T.Color('#6fb98a'), new T.Color('#d7e8c8')]; for (let i = 0; i < 2; i++) this.bits.add(m.x, m.y, m.z, this.dir.x * 7 + (R() - .5) * 2, this.dir.y * 7 + 1 + R(), this.dir.z * 7 + (R() - .5) * 2, .16, .07, c[Math.floor(R() * 3)]!, 9, 2.4); this.h.fx('card', m, .6); for (const p of w.people) if (!p.joy && !p.thrown && this.inCone(p.g.position.clone().setY(1), 6, .9)) { p.joy = 2; this.h.say(p, ['Bonus season!', 'Is this taxable?', 'I love my job.'][Math.floor(R() * 3)]!); } }
    else if (t === 'freeze') { const a = new T.Color('#e9f8ff'), b = new T.Color('#69b8ee'), v = this.dir; this.puffs.add(m.x, m.y, m.z, v.x * 9 + (R() - .5), v.y * 9 + (R() - .5), v.z * 9 + (R() - .5), .7, a, b); this.h.fx('freeze', m, .3); for (const p of w.people) if (p.ice <= 0 && !p.away && this.inCone(p.g.position.clone().setY(1), 5.5, .95)) { p.ice = 8; this.h.fx('freeze', p.g.position); this.h.wild(p.g.position.x, p.g.position.z, .6); } }
    else if (t === 'foamer') { const a = new T.Color('#ffffff'), b = new T.Color('#c3cede'), v = this.dir; this.puffs.add(m.x, m.y, m.z, v.x * 6 + (R() - .5) * 1.4, v.y * 6 + (R() - .5) * 1.4, v.z * 6 + (R() - .5) * 1.4, 1.3, a, b); this.h.fx('puff', m, .35); for (const p of w.people) if (R() < .12 && this.inCone(p.g.position.clone().setY(1), 5, .9)) { p.mark('#f4f8ff'); this.h.hitBy(p, 'foam'); } if (w.props.fire?.visible && this.inCone(w.props.fire.getWorldPosition(V()), 4, .85)) { w.props.fire.visible = false; this.h.note('The fire is out'); } }
    else if (t === 'horn') { this.h.fx('horn', m); w.shake = max(w.shake, .03); for (let i = 0; i < 16; i++) { const a = i / 16 * 2 * PI, q = V(cos(a), sin(a), 0).applyQuaternion(w.cam.quaternion); this.puffs.add(m.x, m.y, m.z, this.dir.x * 9 + q.x * 3, this.dir.y * 9 + q.y * 3, this.dir.z * 9 + q.z * 3, .5, new T.Color('#fff3cf'), new T.Color('#c9a24a')); } for (const p of w.people) { const k = this.inCone(p.g.position.clone().setY(1), 8, .72); if (k && !p.away) { p.throwBy(this.dir.x * (4 + 7 * k), 3 + 3 * k, this.dir.z * (4 + 7 * k)); this.h.hitBy(p, 'horn'); } } for (const b of this.bodies) { const k = this.inCone(b.o.position, 8, .72); if (k) { b.still = 0; b.v.addScaledVector(this.dir, 6 + 9 * k).y += 2; } } this.h.wild(m.x, m.z, 2); }
    else if (t === 'bull') { const g = bull(); g.scale(.13, .13, .13); const o = new T.Mesh(g, w.kit.mats.brass); this.spawn(o, 17, { shot: t, r: .1, g: .5 }); const b = this.bodies.at(-1)!; b.o.rotateY(PI); b.w.set(0, 0, 7); this.puffs.cloud(P3(m), 6, 1.2, .8, '#ffe9b0', '#6a6f7a'); this.h.fx('pop', m, 1.3); w.shake = max(w.shake, .012); this.h.wild(w.pos.x, w.pos.z, 1); }
  }
  /** The first person a straight line from your eyes meets. */
  private inWay(d: T.Vector3, far = 45): { p: Person; at: T.Vector3; l: number } | null {
    const o = this.w.cam.position; let best: { p: Person; at: T.Vector3; l: number } | null = null, near = far; for (const p of this.w.people) {
      if (p.away || !p.g.visible) continue; const g = p.g.position, flat = p.thrown && p.thrown.down > 0, r = flat ? .6 : .36 * (p.look.fat ?? 1), dx = o.x - g.x, dz = o.z - g.z, a = d.x * d.x + d.z * d.z; if (a < 1e-5) continue; const b = dx * d.x + dz * d.z, c = dx * dx + dz * dz - r * r, q = b * b - a * c; if (q < 0) continue; const l = max(0, (-b - Math.sqrt(q)) / a); if (-b < 0 && c > 0 || l >= near) continue;
      const at = o.clone().addScaledVector(d, l), h = at.y - g.y - (p.thrown ? 0 : p.seat); if (h < 0 || h > (flat ? .75 : 1.42) || !this.sees(at)) continue; near = l; best = { p, at, l }; } return best; }
  /** A hit on a candle: wax flies, it staggers, and in the end it falls over. It gets up again by itself. */
  private wound(p: Person, at: T.Vector3, d: T.Vector3, power: number, push: number, by: string): void {
    this.bits.burst(P3(at), 16, 2.1, [p.look.c, '#fff4dc', p.look.c], .022, .02, 7, .7, 3); p.mark(by === 'shot' ? '#15171d' : '#f0a0a8', at); this.h.fx('thud', at, by === 'shot' ? .7 : 1);
    document.querySelector('.floordot')?.animate([{ scale: 3.4, background: '#ff3b47' }, { scale: 1, background: '#ffffffb3' }], { duration: 260, easing: 'ease-out' });
    const flat = V(d.x, 0, d.z).normalize(); if (p.strike(flat, power)) { p.throwBy(flat.x * push, 2.4 + push * .22, flat.z * push); this.bits.burst(P3(at), 20, 2.8, [p.look.c, '#fff4dc'], .03, .03, 7, .9, 3); } this.h.hitBy(p, by); this.h.wild(p.g.position.x, p.g.position.z, p.thrown ? 1.5 : .8);
  }
  private boom(p: T.Vector3): void {
    const w = this.w, a = P3(p); this.puffs.cloud(a, 16, 4.6, .8, '#fff2b0', '#ff7a18'); this.fling.push({ t: .12, f: () => this.puffs.cloud(a, 12, 2.2, 1.3, '#3a3d47', '#1b1d24') }); this.bits.burst(a, 90, 5, ['#ffd23f', '#d8a63a', '#fff1c0', w.ink.accent], .04, .06, 5, 1.6, 5); this.h.fx('boom', p); const far = p.distanceTo(w.cam.position); w.shake = max(w.shake, .09 / (1 + far * .25)); if (far < 2.6) w.dip = .5;
    for (const q of w.people) { if (q.away) continue; const d = q.g.position.clone().setY(1).sub(p), l = d.length(); if (l < 4.6) { const k = (1 - l / 5) * 9; d.normalize(); q.throwBy(d.x * k, 3 + k * .5, d.z * k); if (l < 3) q.sooty = 1; this.h.hitBy(q, 'bull'); } }
    for (const b of this.bodies) { const d = b.o.position.clone().sub(p), l = d.length(); if (l < 5 && b.o.parent === w.scene) { b.still = 0; b.v.addScaledVector(d.normalize(), (1 - l / 5) * 11).y += 3; b.w.set(R() * 9, R() * 9, R() * 9); } } for (const g of this.glass) if (g.getWorldPosition(V()).distanceTo(p) < 3.2) this.crack(g, p); this.mess += 3; this.h.wild(p.x, p.z, 3);
  }
  private crack(g: T.Mesh, at: T.Vector3): void { if (this.cracks.some(c => c.parent === g)) return; const q = (g.geometry as T.PlaneGeometry).parameters; if (!q?.width) return; const o = new T.Mesh(new T.PlaneGeometry(q.width, q.height), new T.MeshBasicMaterial({ map: this.crackT[Math.floor(R() * 3)]!, transparent: true, toneMapped: false })); o.position.z = .006; if (R() > .5) o.rotation.z = PI; g.add(o); this.cracks.push(o); if (this.cracks.length > 60) this.cracks.shift()!.removeFromParent(); this.bits.burst(P3(at), 34, 1.6, ['#dfeaff', '#8fa8cc', '#1a2233'], .035, .05, 5, .25, 2); this.h.fx('glass', at); this.mess++; this.h.wild(at.x, at.z, 1.2); }
  get broken(): number { return this.cracks.length; }
  private splat(p: T.Vector3, n: T.Vector3, c: string): void { const s = .16 + R() * .2, i = this.si = (this.si + 1) % 160; this.splats.setMatrixAt(i, new T.Matrix4().compose(p.clone().addScaledVector(n, .012 + R() * .004), new T.Quaternion().setFromUnitVectors(V(0, 0, 1), n).multiply(new T.Quaternion().setFromAxisAngle(V(0, 0, 1), R() * 6)), V(s, s, s))); this.splats.setColorAt(i, new T.Color(c)); this.splats.instanceMatrix.needsUpdate = true; this.splats.instanceColor!.needsUpdate = true; this.h.fx('splat', p, .8); this.mess += .2; }
  private pull(): void { let best: { b?: Body; p?: Person } | null = null, k = .93; const see = (p: T.Vector3, x: { b?: Body; p?: Person }): void => { const d = p.clone().sub(this.w.cam.position), l = d.length(), q = d.normalize().dot(this.dir); if (l < 11 && q > k && this.sees(p)) { k = q; best = x; } }; for (const b of this.bodies) if (b.o.parent === this.w.scene) see(b.o.position, { b }); for (const p of this.w.people) if (!p.away) see(p.g.position.clone().setY(1 + p.seat), { p }); this.lift = best; this.h.fx('hum', this.w.pos, best ? 1 : .3); if ((best as { p?: Person } | null)?.p) this.h.say((best as any).p, ['Put me down!', 'I can see my desk from here!', 'This is not in my contract!'][Math.floor(R() * 3)]!); }
  private letGo(v: number): void { const l = this.lift; this.lift = null; this.ray.visible = false; if (!l) return; this.aimed(); const d = this.dir; if (l.b) { l.b.v.copy(d).multiplyScalar(v); l.b.still = 0; } if (l.p) { l.p.throwBy(d.x * v, d.y * v + 1.5, d.z * v); if (v) { this.h.hitBy(l.p, 'grav'); this.h.wild(this.w.pos.x, this.w.pos.z, 1.4); } } if (v) this.h.fx('whoosh', this.ahead(1.5)); }
  // ---- everything back ----
  reset(): void { this.collect();this.drop(); this.ammo={...magazines};this.cut=this.lit=false;this.ash=0;for(const c of this.casingPool){c.t=0;c.o.visible=false;} for (const b of [...this.bodies]) if (b.home) { b.o.position.copy(b.home.p); b.o.quaternion.copy(b.home.q); b.v.set(0, 0, 0); b.still = 9; if (b.o.parent !== this.w.scene) this.w.scene.add(b.o); } else this.remove(b); for (const c of this.cracks) { c.removeFromParent(); c.geometry.dispose(); (c.material as T.Material).dispose(); } this.cracks = []; const z = new T.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < 160; i++) this.splats.setMatrixAt(i, z); this.splats.instanceMatrix.needsUpdate = true; this.bits.clear(); for (const p of this.w.people) p.heal(); for (const t of this.targets) t.down = 0; for (const o of [...this.stuck, ...this.darts?.l ?? []]) o.removeFromParent(); this.stuck = []; this.darts = null; this.putt?.b.position.set(-5.3, .05, 31.1); this.mess = 0; if (this.w.props.fire) this.w.props.fire.visible = true; }
  // ---- every frame ----
  private step(dt: number, t: number): void {
    if(this.tool==='ball'&&this.rush>0){
      this.rush=max(0,this.rush-dt);
      if(!this.rush){record('rush',this.total);this.h.note('Time · '+this.total+' baskets');}
    }
    const w = this.w; if (!dt) return; const f = this.fling; this.fling = []; for (const x of f) { x.t -= dt; if (x.t <= 0) x.f(); else this.fling.push(x); } this.drift(dt,t); this.aimed(); this.hand.position.copy(w.cam.position); this.hand.quaternion.copy(w.cam.quaternion); this.hand.visible = w.view === 'walk' && (this.hand.visible || !['dart', 'ball'].includes(this.tool ?? '')); this.wait -= dt; this.kick *= Math.exp(-dt * 12); this.swing *= Math.exp(-dt * 6);
    const m = this.hand.children[0], T0 = this.tool; if (m && T0) this.pose(m, T0, dt, t);
    if (this.down && T0) this.trip(T0); if (this.down && (T0 === 'ball' || T0 === 'putter')) { this.power = min(1, this.power + dt / 1.05); this.h.power(this.power, T0 === 'ball'); } if (T0 === 'dart' && !w.calm && !w.fly) { w.yaw += cos(t * 1.7) * .02 * dt; w.pitch += sin(t * 2.3) * .017 * dt; }
    if (m && T0 === 'cigar') this.drawCigar(m,dt,t);
    if (m && isGun(T0)) {
      m.getObjectByName('slide')!.position.z=min(.034,max(0,this.recoil)*.5);
      const mag=m.getObjectByName('magazine')!;
      mag.position.y=this.reloadTime?-.18*sin(PI*this.reloadTime/1.05):0;
      mag.position.z=-mag.position.y*.24;
      m.getObjectByName('flash')!.visible=!w.calm && this.kick>(T0==='pistol'?.38:.23);
    }
    if(m && (T0==='coffee'||T0==='whisky')){
      const liquid=m.getObjectByName('liquid')!,fill=max(.015,1-this.sips/4);
      liquid.scale.y=fill;liquid.position.y=-.034+.0335*fill;
      for(const q of m.children)if(q.name==='ice'){q.position.y=-.022+.05*fill+sin(t*3)*.002;q.rotation.z=this.swing*.7;}
    }
    if(m && this.reloadTime>0){
      this.reloadTime=max(0,this.reloadTime-dt);const k=sin(this.reloadTime/1.05*PI);
      m.rotation.z+=k*.5;m.rotation.x+=k*.28;m.position.y-=k*.03;
      if(!this.reloadTime&&isGun(T0)){this.ammo[T0]=magazines[T0];this.h.fx('click',w.pos);this.updateLabel();}
    }
    if(m && this.inspecting){m.rotation.set(.12,.75+sin(t*1.3)*.75,.1+.25*sin(t*.9));m.position.set(.05,-.06,isGun(T0)?(T0==='pistol'||T0==='revolver'?-.46:-.8):-.4);}
    for(const c of this.casingPool)if(c.t>0){
      c.t-=dt;c.o.visible=c.t>0;if(c.o.position.y<=.01&&c.v.y===0)continue;
      c.v.y-=9.81*dt;c.o.position.addScaledVector(c.v,dt);c.o.rotation.x+=dt*16;
      if(c.o.position.y<.01){c.o.position.y=.01;c.o.rotation.x=Q;c.v.set(0,0,0);this.h.fx('clink',c.o.position,.22);}
    }
    // Lifted by the gravity gun
    if (this.lift) { const { b, p } = this.lift, aim = this.ahead(2.4), o = b ? b.o.position : p!.g.position; if (p) { aim.y = max(.05, aim.y - .8); if (!p.thrown) p.throwBy(0, 0, 0); p.thrown!.down = 0; p.thrown!.w = 1.3; } const v = aim.clone().sub(o).multiplyScalar(9); if (v.length() > 14) v.setLength(14); if (b) { b.v.copy(v); b.still = 0; b.w.set(1, 2, 0); } else { p!.thrown!.x = v.x; p!.thrown!.y = v.y + 11 * dt * gravity.value; p!.thrown!.z = v.z; } const A = this.ahead(.62).add(V(.2, -.17, 0).applyQuaternion(w.cam.quaternion)), B = o.clone().add(V(0, p ? .7 : 0, 0)), L = A.distanceTo(B); this.ray.visible = true; this.ray.position.copy(A).lerp(B, .5); this.ray.scale.set(1 + .3 * sin(t * 30), L, 1 + .3 * sin(t * 30)); this.ray.quaternion.setFromUnitVectors(V(0, 1, 0), B.sub(A).normalize()); } else this.ray.visible = false;
    for (const b of [...this.bodies]) this.move(b, dt); if (w.n % 9 === 0) for (const b of this.bodies) if (b.home && b.o.parent === w.scene) b.o.visible = w.view === 'over' || w.seen.has(roomAt(b.o.position.x, b.o.position.z) ?? w.here); this.bits.step(dt, gravity.value);
    this.range(dt); this.sport(dt); if (this.fight) this.box(dt); const g = w.props.bag as T.Group | undefined; if (g) { const B = this.bag; for (const i of [0, 1]) { B[i + 2]! -= (B[i]! * 9 + B[i + 2]! * .9) * dt; B[i]! += B[i + 2]! * dt; } g.rotation.x = B[0]!; g.rotation.z = B[1]!; }
  }
  /** Where the thing in your hand is: it comes up when taken, lags behind your look, sways with your steps and kicks back like a spring. */
  private pose(m: T.Object3D, id: ToolId, dt: number, t: number): void {
    const w = this.w, still = w.calm, ease = (x: number): number => x * x * (3 - 2 * x), a = TOOLS[id].at; this.raise = max(0, this.raise - dt / .34); const up = this.raise ** 2.4;
    const turn = (x: number): number => atan2(sin(x), cos(x)), dy = turn(w.yaw - this.yaw0) / max(dt, .004), dp = (w.pitch - this.pitch0) / max(dt, .004), k = 1 - Math.exp(-dt * 9), lim = (v: number): number => max(-1, min(1, v)); this.yaw0 = w.yaw; this.pitch0 = w.pitch; this.swayX += ((still ? 0 : lim(dy / 5)) - this.swayX) * k; this.swayY += ((still ? 0 : lim(dp / 5)) - this.swayY) * k;
    for (let n = 0; n < 3; n++) { const h = dt / 3; this.recoilV += (-210 * this.recoil - 21 * this.recoilV) * h; this.recoil += this.recoilV * h; } this.trigger *= Math.exp(-dt * 14);
    const q = still ? 0 : sin(w.bob * 1.65) * .006, q2 = still ? 0 : -abs(cos(w.bob * 1.65)) * .007, br = still ? 0 : sin(t * 1.7) * .0016, r = this.recoil;
    m.position.set(a[0] + q + this.swayX * .022, a[1] + q2 + br - up * .3 - this.swayY * .016 + r * .05, a[2] + r * .42 + up * .06 + (id === 'ball' ? this.power * .1 : 0)); m.rotation.set(r * .9 - up * .7 + this.swayY * .05, this.swayX * .09 + (isGun(id) ? .06 : 0), this.swayX * .05);
    if (id === 'putter') m.rotation.x += this.power * .7 - this.swing * .8; if (id === 'freeze' || id === 'grav') m.rotation.z += this.down ? sin(t * 40) * .008 : 0;
    const x = this.act; let open = 0; if (x) { x.u += dt / x.d; if (x.u >= 1) this.act = null; else if (x.k === 'sip') { const s = ease(min(1, x.u / .32)) * (1 - ease(max(0, (x.u - .68) / .32))), tip = ease(max(0, min(1, (x.u - .2) / .25))) * (1 - ease(max(0, min(1, (x.u - .6) / .2)))); m.position.lerp(this.tmp.set(.012, -.085, -.2), s); m.rotation.x += tip * .95; m.rotation.z += s * .12; } else if (x.k === 'swat') { const s = x.u < .3 ? -ease(x.u / .3) * .5 : x.u < .55 ? -.5 + ease((x.u - .3) / .25) * 1.8 : 1.3 * (1 - ease((x.u - .55) / .45)); m.rotation.x -= s * .85; m.rotation.z += s * .5; m.position.x -= max(0, s) * .09; m.position.z -= max(0, s) * .1; } }
    if (id === 'gloves') for (const s of [-1, 1]) { const g = m.getObjectByName(s < 0 ? 'gloveL' : 'gloveR')!, on = this.act?.k === 'punch' && s === this.side, u = on ? this.act!.u : 1, hit = on ? u < .35 ? ease(u / .35) : 1 - ease((u - .35) / .65) : 0; g.position.set(s * (.155 - .11 * hit), .0 + (s > 0 ? -.012 : .008) + .09 * hit, (s > 0 ? .03 : -.02) - .33 * hit); g.rotation.set(-.12 + .1 * hit, s * (.34 - .2 * hit), -s * (.25 - 1.1 * hit)); }
    const wrist = m.getObjectByName('wrist'); if (wrist) { wrist.visible = true; const re = this.reloadTime ? sin(this.reloadTime / 1.05 * PI) : 0, R1 = wrist.getObjectByName('right'), L1 = wrist.getObjectByName('left'); if (R1) bend(R1, this.trigger, id === 'ball' ? this.power * .2 : open); if (L1 && id !== 'putter') { const o = L1.userData.home as T.Vector3; L1.position.copy(o).lerp(this.tmp2.set(0, -.2, -.09), re); bend(L1, 0, re * .5); } }
  }
  private move(b: Body, dt: number): void {
    if (b.o.parent !== this.w.scene || b.still > .6 && !b.shot) return; b.life -= dt; if (b.life <= 0) { this.remove(b); return; } const p = b.o.position, v = b.v; v.y -= 9.8 * b.g * gravity.value * dt; const n = Math.ceil(v.length() * dt / .11) || 1, h = dt / n; let hit = false;
    for (let i = 0; i < n; i++) {
      const was = p.clone(); p.addScaledVector(v, h); if (b.hoop) this.rim(b, was); const fast = v.length();
      if (fast > 3.5) { for (const q of this.w.people) { const g = q.g.position; if (q.away || p.y > g.y + q.seat + 1.45 || p.y < g.y + q.seat || hypot(p.x - g.x, p.z - g.z) > .4 + b.r) continue; if (this.struck(q, b)) return; }
        for (const g of this.glass) { const c = g.getWorldPosition(this.tmp); if (abs(p.y - c.y) > 2 || c.distanceToSquared(p) > 30) continue; const s = (g.geometry as T.PlaneGeometry).parameters, a = g.worldToLocal(this.tmp2.copy(p)), z0 = a.z; if (abs(a.x) > s.width / 2 || abs(a.y) > s.height / 2 || z0 > b.r + .02 || z0 < -.12) continue; if (g.worldToLocal(this.tmp2.copy(was)).z < -.05) continue; if (b.shot === 'foam' || b.shot === 'paint' || b.hoop) break; if (fast > 6) { this.crack(g, p.clone()); if (b.shot === 'bull') { this.boom(p.clone()); this.remove(b); return; } } break; } }
      const N = this.wall(p, b.r); if (!N) continue; const d = v.dot(N); if (d >= 0) continue; if (b.shot === 'paint') { this.splat(p.clone().addScaledVector(N, -b.r), N, b.col!); this.remove(b); return; } if (b.shot === 'bull') { this.boom(p.clone()); this.remove(b); return; } if (this.target(b)) return;
      if (-d > .9) this.h.fx(b.s, p, min(1, -d / 7)); v.addScaledVector(N, -d * (1 + b.b)); const slip = v.clone().addScaledVector(N, -v.dot(N)); v.addScaledVector(slip, -min(1, b.hoop ? .05 : .16)); b.w.multiplyScalar(.8); if (N.y > .5 && abs(v.y) < .5) { v.y = 0; hit = true; }
    }
    if (hit) { v.x *= Math.exp(-dt * 2.4); v.z *= Math.exp(-dt * 2.4); if (v.length() < .12) b.still += dt; b.w.multiplyScalar(Math.exp(-dt * 5)); } const w = b.w.length(); if (b.shot === 'foam' && v.length() > 1) b.o.quaternion.setFromUnitVectors(this.tmp.set(0, 0, -1), this.tmp2.copy(v).normalize()); else if (w > .05) b.o.quaternion.premultiply(this.q0.setFromAxisAngle(this.tmp.copy(b.w).normalize(), w * dt)); if (this.target(b)) return;
  }
  private tmp = V(); private tmp2 = V();
  /** The way out of whatever a ball has run into. */
  private wall(p: T.Vector3, r: number): T.Vector3 | null { if (p.y < r) { p.y = r; return V(0, 1, 0); } if (p.y > H - r - .1) { p.y = H - r - .1; return V(0, -1, 0); } for (const [q, a, b, n] of [['x', X0, X1, 0], ['z', Z0, Z1, 2]] as const) { if (p[q] < a + r) { p[q] = a + r; return n ? V(0, 0, 1) : V(1, 0, 0); } if (p[q] > b - r) { p[q] = b - r; return n ? V(0, 0, -1) : V(-1, 0, 0); } }
    for (const b of this.w.solid) { const h = b[4] ?? H; if (p.y > h + r || p.x < b[0] - r || p.x > b[2] + r || p.z < b[1] - r || p.z > b[3] + r) continue; const l = [p.x - b[0] + r, b[2] + r - p.x, p.z - b[1] + r, b[3] + r - p.z, h < H ? h + r - p.y : 9], i = l.indexOf(min(...l)); if (i === 0) p.x -= l[0]!; else if (i === 1) p.x += l[1]!; else if (i === 2) p.z -= l[2]!; else if (i === 3) p.z += l[3]!; else p.y += l[4]!; return i < 2 ? V(i ? 1 : -1, 0, 0) : i < 4 ? V(0, 0, i > 2 ? 1 : -1) : V(0, 1, 0); } return null; }
  private struck(q: Person, b: Body): boolean { const v = b.v, k = b.shot; this.h.fx(k === 'paint' ? 'splat' : 'thud', b.o.position, .7); if (k === 'paint') { q.mark(b.col!, b.o.position); this.h.hitBy(q, 'paint'); this.remove(b); return true; } if (k === 'bull') { this.boom(b.o.position.clone()); this.remove(b); return true; } this.h.hitBy(q, k === 'foam' ? 'foam' : b.l ?? 'ball'); if (k === 'foam') q.hit2 = .6; else if (v.length() > 7) { this.bits.burst(P3(b.o.position), 14, 2, [q.look.c, '#fff4dc'], .022, .02, 7, .7, 3); q.mark('#f0a0a8', b.o.position); if (q.strike(v.clone().setY(0).normalize(), 2)) q.throwBy(v.x * .35, 2.4, v.z * .35); } const N = b.o.position.clone().sub(q.g.position).setY(.2).normalize(); v.reflect(N).multiplyScalar(.3); b.o.position.addScaledVector(N, .12); this.h.wild(q.g.position.x, q.g.position.z, k === 'foam' ? .5 : 1); return false; }
  // The red ring of the basket
  private rim(b: Body, was: T.Vector3): void { const h = (this.w.props.hoops as Record<string, { x: number; y: number; z: number; net: T.Mesh }>), p = b.o.position; for (const k in h) { const o = h[k]!, dx = p.x - o.x, dz = p.z - o.z, d = hypot(dx, dz); if (d > 1.2 || abs(p.y - o.y) > 1.2) continue; if (abs(dx) < .66 && p.y > o.y + .03 && p.y < o.y + .85 && p.z > o.z + .295 - b.r && b.v.z > 0) { p.z = o.z + .295 - b.r; b.v.z *= -.62; this.h.fx('ball', p, .8); } if (was.y > o.y && p.y <= o.y && d < .2 && b.v.y < 0) { this.hoops++;this.total++;if(this.limit)record('ten',this.total);record('hoop', this.hoops); this.h.fx('swish', p); o.net.scale.set(.8, 1.35, .8); this.fling.push({ t: .22, f: () => o.net.scale.set(1, 1, 1) }); this.h.note(`${this.hoops} in a row`); if (this.hoops === 3) this.h.fx('cheer', p); if (this.hoops === 5) this.h.trophy('hoop'); b.hoop = false; return; } const c = V(o.x + dx / (d || 1) * .225, o.y, o.z + dz / (d || 1) * .225), e = p.clone().sub(c), l = e.length(); if (l < b.r + .012 && l > 0) { e.divideScalar(l); p.copy(c).addScaledVector(e, b.r + .013); const q = b.v.dot(e); if (q < 0) { b.v.addScaledVector(e, -q * 1.42); this.h.fx('clink', p, .5); } } } if (p.y < .2 && b.hoop) { b.hoop = false; this.hoops = 0; } void this.hoopKey; }
  private sport(dt: number): void { const p = this.putt; if (!p?.on) return; const b = p.b.position, v = p.v, s = v.length(), k = max(0, s - .95 * dt); if (s) v.multiplyScalar(k / s); v.y += sin((b.x + 9) * .9) * .22 * dt; b.x += v.x * dt; b.z += v.y * dt; p.b.rotation.z += v.x * dt * 20; if (b.z < 30.62 || b.z > 31.58) { v.y *= -.6; b.z = max(30.62, min(31.58, b.z)); } if (b.x < -13 || b.x > -3.8) { v.x *= -.5; b.x = max(-13, min(-3.8, b.x)); } if (hypot(b.x + 12.3, b.z - 31.1) < .085 && k < 2.6) { p.on = false; b.set(-12.3, -.02, 31.1); this.h.fx('clink', b); this.h.note(p.n === 1 ? 'Hole in one' : `In with ${p.n} putts`); if (p.n === 1) this.h.trophy('putt'); const best = floorSave().best.putt; if (!best || p.n < best) record('putt', best ? 0 : p.n); this.fling.push({ t: 1.4, f: () => { if (this.tool === 'putter') this.startPutt(); } }); } else if (k < .02) { p.on = false; if (this.tool === 'putter' && !this.w.keys.size) { const d = V(-12.3 - b.x, 0, 31.1 - b.z).normalize(); this.w.glide(b.x - d.x, b.z - d.z, atan2(-d.x, -d.z), -.42, 1.55); } } }
  private range(dt: number): void { for (const t of this.targets) { if (t.down > 0) { t.down -= dt; if (t.down <= 0) { t.x = 31.4 + R() * 8.8; t.o.position.x = t.x; } } const a = t.down > 0 ? -Q : 0; t.o.rotation.x += (a - t.o.rotation.x) * min(1, dt * 14); if (t.down <= 0 && this.round) { t.x += t.v * dt * 1.6; if (t.x < 31.2 || t.x > 40.4) t.v *= -1; t.o.position.x = t.x; } } const r = this.round; if (r) { r.t -= dt; if (r.t <= 0) { this.round = null; record('range', r.n); this.h.note(`${r.n} points in 30 seconds`); if (r.n >= 15) this.h.trophy('range'); this.h.fx('win', V(41, 2, 23)); } } }
  private knock(t: Toys['targets'][number], p: T.Vector3) { t.down = 1 + R(); this.round ??= { t: 30, n: 0, shots: 1 }; const red = t.o.userData.red; this.round.n = max(0, this.round.n + (red ? 1 : -2)); this.h.fx(red ? 'clink' : 'lose', p); this.puffs.cloud(P3(p), 4, 1, .5, red ? '#ffd0c8' : '#c8ffe6', red ? '#c92a3a' : '#20a87a');  }
  private target(b: Body): boolean { const p = b.o.position; if (p.z < 27.5 || p.x < 29.3 || b.v.lengthSq() < 9) return false; for (const t of this.targets) { const o = t.o.position; if (t.down > 0 || abs(p.x - o.x) > .24 + b.r || p.y < .15 || p.y > 1.35 || abs(p.z - o.z) > .3) continue; this.knock(t,p); if (b.shot === 'bull') this.boom(p.clone()); if (b.shot) { this.remove(b); return true; } } return false; }
  private box(dt: number): void { const f = this.fight!, p = f.p, P = p.g.position, dx = this.w.pos.x - P.x, dz = this.w.pos.z - P.z, d = hypot(dx, dz); if (this.w.fly) f.t = 1; else if (hypot(this.w.pos.x - 1, this.w.pos.z - 29.9) > 4) { this.drop(); return; } p.turn = atan2(dx, dz); f.t -= dt; if (f.wind > 0) { f.wind -= dt; p.joy = .1; if (f.wind <= 0) { this.h.fx('whoosh', P); if (d < 1.55) { f.me--; this.w.shake = .05; this.w.dip = .5; this.h.fx('thud', this.w.pos, 1.2); this.h.note(f.me > 0 ? `Ouch. ${f.me} left` : 'You are down. It was the spread.'); if (f.me <= 0) this.drop(); } f.t = .8 + R() * 1.4; } } else if (f.t <= 0) f.wind = .62; else if (d > 1.15) { P.x += dx / d * 1.5 * dt; P.z += dz / d * 1.5 * dt; } P.x = max(-.8, min(2.8, P.x)); P.z = max(28.4, min(31.4, P.z)); }
}
