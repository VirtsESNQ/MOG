import {drive} from './driving';
import {reach} from './social';
import {Play} from './Play';
import {Tower,type Level} from './tower';
import { buildClub, clubStations, clubView, type GamePanel } from './club.ts';
import { chessTable } from './chess.ts';
import { traderWidth } from './broadcast.ts';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { Look } from '../ui/moods.tsx';
import { Person, px } from './people.ts';
import { U, bake, room } from './light.ts';
import { DOOR, ROOMS, WALLS, X0, X1, Z0, Z1, parts, roomAt, roomOf, Sight, wallBlocks, type Block, type RoomId } from './plan.ts';
import { PLACES, SCREENS, furnish } from './rooms.ts';
import { Post } from './post.ts';
import { Holo, Paper, Sparks, clock, dust, rain, steam, traffic, type Bit } from './fx.ts';
import { RoomSound } from './sound.ts';
import type { G, Ink, Zone } from './screens.ts';
/** The Trading Floor: a room at night that is built once from simple solids, joined by material so that it stays light enough for a phone. Metres, north is -z. */
const { PI, sin, cos, tan, max, min, abs, hypot, atan2 } = Math, HW = 14, HD = 10, H = 5, LAMPS = roomOf('hall').lamps.map(l => [l.x, l.z] as const);
export type Station = { id: string; l: string; /** Shown in the bar below. */ bar?: boolean; eye?: number; at: [number, number]; look: [number, number, number]; w?: number; h?: number };
/** Where to stand. `w` and `h` are what should be seen in full from there. */
export const STATIONS: Station[] = [
  { id: 'start', l: 'Overlook', at: [0, 9], look: [0, 2, -10], w: 17, h: 5 }, { id: 'broadcast', l: 'Live TV', at: [0, -13], look: [0, 2.5, Z0], w: 27, h: 5 }, { id: 'traders', l: 'Traders', bar: true, at: [0,-23.35], look: [0,3.7,-15], w: 16, h: 2.6 }, { id: 'chess', l: 'Chess', at: [0, -9], look: [0, .85, -10], w: 1.55, h: 1.55 }, { id: 'gallery', l: 'Six more charts', at: [0, -10], look: [0, 3.83, -15], w: 18, h: 2 }, { id: 'markets', l: 'Markets', at: [0, -5.7], look: [0, 2.55, Z0], w: 9, h: 3.6 }, { id: 'desk', l: 'Your desk', at: [0, 5.5], look: [0, 1.15, 3.7], w: 2.6, h: 1.3 }, { id: 'trades', l: 'Trades', at: [9, -18.3], look: [14, 2.3, -18.3], w: 5, h: 3 }, { id: 'equity', l: 'Results', at: [9.6, -7.2], look: [14, 2.3, -7.2], w: 5, h: 3 }, { id: 'calendar', l: 'Calendar', at: [9.6, -2.2], look: [14, 2.3, -2.2], w: 5, h: 3 }, { id: 'review', l: 'Chart Review', at: [9.6, 7.2], look: [14, 2.3, 7.2], w: 5, h: 3 },
  { id: 'people', l: 'Feelings', at: [.2, -8], look: [-5, 1.1, -2.6], w: 8, h: 3 }, { id: 'news', l: 'News', at: [9, -12.6], look: [14, 2.3, -12.6], w: 5, h: 3 }, { id: 'board', l: 'Trade of the day', at: [6.4, 6.6], look: [6.4, 1.95, 10], w: 4.2, h: 2.4 }, { id: 'wrapped', l: 'Wrapped', at: [-3.1, 6.9], look: [-3.1, 1.75, 10], w: 1.9, h: 2.8 }, { id: 'bar', l: 'Coffee', at: [-8.6, 5.6], look: [-8.6, 1.5, 10], w: 6, h: 3 },
  ...clubStations, ...PLACES];
export type Hit = { o: T.Object3D; r?: RoomId; off?: boolean; l: (uv?: T.Vector2) => string; run: (uv?: T.Vector2) => void; /** Farther away than this, a tap walks to the station first. */ far?: number; st?: string };
const smallGPU=typeof navigator!=='undefined'&&navigator.maxTouchPoints>0&&Math.min(screen.width,screen.height)<700;
const tabletGPU=typeof navigator!=='undefined'&&navigator.maxTouchPoints>0&&!smallGPU;
export class Screen {
  readonly c=document.createElement('canvas');
  readonly t:T.CanvasTexture;
  zones:Zone[]=[];
  width:number;height:number;
  scale:number;
  constructor(w:number,h:number){
    this.width=w;this.height=h;
    this.scale=smallGPU?(w<600?.75:.5):tabletGPU?.8:1;
    this.resize(w);this.t=new T.CanvasTexture(this.c);this.t.colorSpace=T.SRGBColorSpace;
    this.t.anisotropy=smallGPU?2:8;
    if(smallGPU){this.t.generateMipmaps=false;this.t.minFilter=T.LinearFilter;}
  }
  resize(width:number){
    this.width=width;
    this.c.width=Math.round(width*this.scale);this.c.height=Math.round(this.height*this.scale);
  }
  paint(f:(g:G,w:number,h:number)=>Zone[]|void):void{
    const g=this.c.getContext('2d')!;g.save();g.scale(this.c.width/this.width,this.c.height/this.height);
    g.clearRect(0,0,this.width,this.height);this.zones=f(g,this.width,this.height)??[];g.restore();this.t.needsUpdate=true;
  }
  at(uv?:T.Vector2):Zone|undefined{
    if(!uv)return this.zones[0];const x=uv.x*this.width,y=(1-uv.y)*this.height;
    return [...this.zones].reverse().find(z=>x>=z.x&&x<=z.x+z.w&&y>=z.y&&y<=z.y+z.h);
  }
}
export const pic = (w: number, h: number, f: (g: G) => void): T.CanvasTexture => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')!); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; return t; };
let seed = 7; export const rnd = (): number => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
export type Hooks = { label: (s: string) => void; view: (v: 'walk' | 'over') => void; moved: () => void; keys: (on: boolean) => void; act: (id: string) => void; person: (p: Person) => void; /** The mouse is held and looks around, or it cannot be held here. */ hold: (v: 'on' | 'off' | 'no') => void };
/** The tools the rooms are built with. */
export type Kit = { w: World; S: T.Scene; Z: Record<RoomId, T.Group>; geo: Record<string, T.BufferGeometry[]>; mats: Record<string, T.Material>; std: (c: string, rough?: number, metal?: number, x?: T.MeshStandardMaterialParameters) => T.Material; lit: (c: T.ColorRepresentation, k?: number) => T.Material; put: (m: string, g: T.BufferGeometry, x: number, y: number, z: number, ry?: number, rx?: number, rz?: number) => void; box: (m: string, w: number, h: number, d: number, x: number, y: number, z: number, ry?: number) => void; soft: (m: string, w: number, h: number, d: number, x: number, y: number, z: number, ry?: number, r?: number) => void; rod: (m: string, r0: number, r1: number, h: number, x: number, y: number, z: number, n?: number) => void; local: (x: number, z: number, a: number) => (dx: number, dz: number) => [number, number];
  plane: (w: number, h: number, m: T.Material, x: number, y: number, z: number, ry: number, into?: T.Object3D) => T.Mesh; show: (id: string, w: number, h: number, x: number, y: number, z: number, ry: number, frame?: string) => T.Mesh; zoned: (id: string, o: T.Mesh, far?: number) => void; act: (o: T.Object3D, l: string, id: string, far?: number) => void; desk: (x: number, z: number, a: number, tx: [string, string], own?: boolean) => T.Mesh[]; monitor: (x: number, y: number, z: number, a: number, id: string, w?: number) => T.Mesh; chair: (x: number, z: number, a: number, m?: string) => void; ground: (x0: number, z0: number, x1: number, z1: number, per: number, y?: number) => T.PlaneGeometry; group: (id: RoomId, f: () => void) => void; /** Things that hang from the ceiling and vanish in the overview. */ up: (f: () => void) => void; rug: T.Texture; AC: T.Color };
export type Gfx = 'auto' | 'high' | 'light';
export class World {
  readonly r: T.WebGLRenderer; readonly scene = new T.Scene(); readonly cam = new T.PerspectiveCamera(66, 1, .05, 260); readonly people: Person[] = []; readonly screens: Record<string, Screen>; readonly me: Person;
  view: 'walk' | 'over' = 'walk'; calm = matchMedia('(prefers-reduced-motion:reduce)').matches; paused = false; held = false; stick: [number, number] = [0, 0]; fast = 0;
  hits: Hit[] = []; solid: Block[] = [...wallBlocks()]; readonly zones = Object.fromEntries(ROOMS.map(r => [r.id, new T.Group()])) as Record<RoomId, T.Group>; readonly roofs: T.Object3D[] = []; readonly eyes = new Sight(); readonly seen = new Set<RoomId>(['hall']); seenAt = new Map<RoomId, number>(); here: RoomId = 'hall'; into: RoomId = 'hall'; readonly every: ((dt: number, t: number) => void)[] = []; day = 0; kit!: Kit; shaded = new T.Vector2(99, 99); locked = false; readonly walls = new T.Group(); rate = 1; /** Something in front of everything else, such as the phone. */ top: Hit | null = null; /** Space does something else than jump. */ space: (() => boolean) | null = null; wake?: () => void; /** Where the last tap or click pointed. */ readonly shot = new T.Vector3(); shake = 0; floaty = 1; readonly props: Record<string, any> = {}; aim: ((down: boolean) => boolean) | null = null;  keys = new Set<string>(); pos = new T.Vector3(0, 1.62, 9); yaw = 0; pitch = 0; vel = new T.Vector2(); fly: { p: T.Vector3; q: [number, number]; p0: T.Vector3; q0: [number, number]; t: number; d: number } | null = null; walk: T.Vector2 | null = null; stuck = 0;
  roof = new T.Group(); city = new T.Group(); glow = new T.Group(); belt!: T.MeshBasicMaterial; bell!: T.Group; swing = 0; frame = 0; last = 0; slow = 0; ratio = 1; on = true; n = 0; ray = new T.Raycaster(); ring: T.Mesh; hot: Hit | null = null; paper = new Paper(900); sparks = new Sparks(); post: Post | null = null; wet!: T.Mesh; waveAt = -99; cheer: [Person, number][] = []; dip = 0; lean = 0; sun!: T.DirectionalLight; stoneM!: T.MeshStandardMaterial; frameO = new T.Group(); gfxWant: Gfx = 'auto'; poor = 0; before = 0; fixed = false; times = new Float32Array(60); best = 1; readonly sound = new RoomSound(); readonly holo = new Holo(); speed = 1; ink: Ink; h: Hooks; cv: HTMLCanvasElement; overAt = { x: 0, z: 0, d: 27, a: -.5 }; bob = 0; step = 0; byKeys = false; no = false; freed = 0; again = false; over: T.Vector2 | null = null; up = 0; air = 0; wide = 0; fov = 66; eye = 1.62; rise = 1.62;
  foot(land: boolean): void { const { x, z } = this.pos; this.sound.step(!(abs(x) < 9 && z > -7.4 && z < 4.6), this.vel.length() > 5, land ? 1 : 0); }
  broadcasts: T.Mesh[] = [];
  blockedFeeds=new Map<number,()=>void>();
  projectTV = new Map<number, () => void>();
  deskFocus?: (o: T.Mesh, id: string) => void;
  panels: Record<string, GamePanel> = {};
  game = '';
  wrecks=new Map<T.Object3D,T.Quaternion>();
  repair(){for(const [o,q] of this.wrecks){o.quaternion.copy(q);o.visible=true;}this.wrecks.clear();}
  wreck(ray:T.Raycaster){
    const hit=ray.intersectObjects(this.hits.filter(h=>h.o.userData.glass||h.o.userData.furnishing).map(h=>h.o),false).find(h=>h.object.visible);
    if(!hit||hit.distance>8)return;
    const o=hit.object;if(!this.wrecks.has(o))this.wrecks.set(o,o.quaternion.clone());
    if(o.userData.glass)o.visible=false;else o.rotateX(.47);
    this.sound.fx('glass',hit.point.toArray());
    this.notice('Damaged · ring the bell to restore');return hit.point;
  }
  readonly desktop=new T.Group();
  standing=false; seatOffset=0;
  play:Play;
  tower?:Tower;
  openLift=()=>{};
  notice=(_s:string)=>{};
  visit(level?:Level){
    this.tower?.dispose();this.tower=undefined;if(this.play.mode!=='Walk')this.play.start('Walk');
    this.vel.set(0,0);this.walk=this.fly=null;this.game='';this.ring.visible=false;this.setHot(null,'');
    this.pos.set(0,1.62,level?6:9);this.yaw=0;this.pitch=level?-.1:0;this.rise=this.eye=1.62;
    if(level){this.show('walk');this.tower=new Tower(this,level);this.notice(level);}
    this.sound.fx('door',[0,1,6]);
  }
  clubResets: (()=>void)[] = [];
  resetChess?: () => void;
  tick: (dt: number) => void = () => 0;
  constructor(cv: HTMLCanvasElement, ink: Ink, look: Look, h: Hooks) {
    this.cv = cv; this.ink = ink; this.h = h; const r = this.r = new T.WebGLRenderer({ canvas: cv, alpha: true, antialias: !smallGPU, powerPreference: 'high-performance' }); r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 1; r.shadowMap.enabled = true; r.shadowMap.type = T.PCFShadowMap; this.ratio = this.best = min(smallGPU?1.25:tabletGPU?1.5:2, devicePixelRatio || 1);
    const pm = new T.PMREMGenerator(r); this.scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; this.scene.environmentIntensity = .2; pm.dispose(); this.scene.background = new T.Color('#04060c'); this.cam.rotation.order = 'YXZ';
    this.screens = { broadcast0: new Screen(1280, 720), broadcast1: new Screen(1280, 720), broadcast2: new Screen(1280,720), broadcast3: new Screen(1280,720), countdown: new Screen(1200, 140), news: new Screen(1200, 720), trades: new Screen(1200, 720), equity: new Screen(1200, 720), calendar: new Screen(1200, 720), review: new Screen(1200, 720), board: new Screen(1200, 640), wrapped: new Screen(560, 996), band: new Screen(4096, 64), holo: new Screen(768, 128) }; for (let i = 0; i < 12; i++) this.screens['m' + i] = new Screen(800, 450); for (const [k, [w, h]] of Object.entries(SCREENS)) this.screens[k] = new Screen(w, h);
    seed = 7; this.build(); this.me = new Person('You', look); this.me.g.visible = false; this.scene.add(this.me.g);
    this.ring = new T.Mesh(new T.RingGeometry(.2, .26, 40), new T.MeshBasicMaterial({ color: ink.accent, transparent: true, opacity: .8, depthWrite: false, toneMapped: false })); this.ring.rotation.x = -PI / 2; this.ring.visible = false; this.scene.add(this.ring); this.play=new Play(this);this.brackets(); this.size(); this.listen(); this.frame = requestAnimationFrame(this.run);
  }
  // ---- building ----
  build(): void {
    const { accent } = this.ink, S = this.scene, Z = this.zones, geo: Record<string, T.BufferGeometry[]> = {}, AC = new T.Color(accent), mats: Record<string, T.Material> = {}, M4 = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), one = new T.Vector3(1, 1, 1);
    const std = (c: string, rough = .7, metal = 0, x: T.MeshStandardMaterialParameters = {}): T.Material => room(new T.MeshStandardMaterial({ color: c, roughness: rough, metalness: metal, ...x })), lit = (c: T.ColorRepresentation, k = 1): T.Material => new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), toneMapped: false });
    const wood = pic(256, 256, g => { g.fillStyle = '#9a6238'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 170; i++) { g.strokeStyle = `rgba(${rnd() > .5 ? '58,30,12' : '196,134,84'},${.05 + rnd() * .13})`; g.lineWidth = .6 + rnd() * 2.4; const y = rnd() * 256, a = rnd() * 9; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(80, y + a, 170, y - a, 256, y); g.stroke(); } });
    const rug = pic(256, 256, g => { const a = AC.clone().multiplyScalar(.2).lerp(new T.Color('#1a2130'), .62), b = a.clone().multiplyScalar(.82); for (let i = 0; i < 4; i++) { g.fillStyle = '#' + ((i + (i >> 1)) % 2 ? a : b).getHexString(); g.fillRect((i & 1) * 128, (i >> 1) * 128, 128, 128); } for (let i = 0; i < 5200; i++) { g.fillStyle = `rgba(${rnd() > .5 ? '255,255,255' : '0,0,0'},.05)`; g.fillRect(rnd() * 256, rnd() * 256, 2, 2); } });
    const marble = pic(512, 512, g => { g.fillStyle = '#3a4150'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 70; i++) { const x = rnd() * 512, y = rnd() * 512, q = 40 + rnd() * 110, k = g.createRadialGradient(x, y, 0, x, y, q); k.addColorStop(0, `rgba(${rnd() > .5 ? '96,106,126' : '20,24,33'},.2)`); k.addColorStop(1, 'transparent'); g.fillStyle = k; for (const dx of [-512, 0, 512]) for (const dy of [-512, 0, 512]) { g.setTransform(1, 0, 0, 1, dx, dy); g.fillRect(x - q, y - q, q * 2, q * 2); } } g.setTransform(1, 0, 0, 1, 0, 0); for (let i = 0; i < 9; i++) { let x = rnd() * 512, y = rnd() * 512, a = rnd() * 6.3; g.strokeStyle = `rgba(190,200,220,${.07 + rnd() * .14})`; g.lineWidth = .6 + rnd() * 1.3; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 16; k++) { a += (rnd() - .5) * .9; x += cos(a) * 16; y += sin(a) * 16; g.lineTo(x, y); } g.stroke(); } g.fillStyle = 'rgba(8,10,15,.75)'; for (const v of [0, 256]) { g.fillRect(v, 0, 1.6, 512); g.fillRect(0, v, 512, 1.6); } });
    const keysT = pic(256, 96, g => { g.fillStyle = '#0b0e15'; g.fillRect(0, 0, 256, 96); for (let y = 0; y < 5; y++) for (let x = 0; x < 15; x++) { if (y === 4 && x > 3 && x < 10) continue; g.fillStyle = y === 0 && x === 0 || x === 14 && y === 2 ? '#' + AC.getHexString() : rnd() > .9 ? '#3a4254' : '#262c3a'; g.beginPath(); g.roundRect(5 + x * 16.6, 5 + y * 17.6, 14, 15, 3); g.fill(); } g.fillStyle = '#262c3a'; g.beginPath(); g.roundRect(5 + 4 * 16.6, 5 + 4 * 17.6, 97, 15, 3); g.fill(); });
    const stone = pic(256, 256, g => { g.fillStyle = '#5c6472'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 90; i++) { const x = rnd() * 256, y = rnd() * 256, q = 14 + rnd() * 40, k = g.createRadialGradient(x, y, 0, x, y, q); k.addColorStop(0, `rgba(${rnd() > .5 ? '150,160,178' : '34,40,52'},.1)`); k.addColorStop(1, 'transparent'); g.fillStyle = k; g.fillRect(x - q, y - q, q * 2, q * 2); } g.strokeStyle = 'rgba(18,22,30,.6)'; g.lineWidth = 1.5; g.strokeRect(0, 0, 256, 256); });
    Object.assign(mats, { dark: std('#171c28', .55, .25), black: std('#0a0d14', .4, .3), wall: std('#4a5468', .92), wood: std('#ffffff', .5, 0, { map: wood }), slat: std('#9c8f86', .7, 0, { map: wood }), metal: std('#8f9bb0', .3, .85), soft: std('#232a3a', .95), white: std('#eef1f6', .55), leaf: std('#2f7d4c', .75), couch: room(new T.MeshStandardMaterial({ color: AC.clone().multiplyScalar(.42).lerp(new T.Color('#1c2540'), .5), roughness: .95 })), glowA: lit(accent, 1.7), strip: lit('#fff2dc', 2.6), top: std('#5b6475', .3), cup: std('#' + AC.clone().multiplyScalar(.7).getHexString(), .45), keys: std('#ffffff', .6, 0, { map: keysT }), leather: std('#151a26', .42, .05), gold: std('#caa04f', .32, .9), rugM: std('#ffffff', .96, 0, { map: rug }), stone: room(new T.MeshStandardMaterial({ color: '#ffffff', roughness: .3, metalness: 0, map: marble }), true), brass: std('#e0ad4e', .25, .95), paper: lit('#dfe4ee') });
    const liftParts=this.desktop,rolling=new T.Group(),drawers=[new T.Group(),new T.Group()];
    let part:T.Group|null=null;
    const put = (m: string, g: T.BufferGeometry, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0): void => { const a = g.index ? g.toNonIndexed() : g.clone(); a.applyMatrix4(M4.compose(new T.Vector3(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), one)); for (const k of Object.keys(a.attributes)) if (!['position', 'normal', 'uv'].includes(k)) a.deleteAttribute(k); if(part){
      const o=new T.Mesh(a,mats[m]);o.castShadow=o.receiveShadow=true;part.add(o);
    }else (geo[m] ??= []).push(a); };
    const box = (m: string, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0): void => put(m, new T.BoxGeometry(w, h, d), x, y, z, ry), soft = (m: string, w: number, h: number, d: number, x: number, y: number, z: number, ry = 0, r = .03): void => put(m, new RoundedBoxGeometry(w, h, d, min(w, h, d) < .13 && r < .045 ? 1 : 2, min(r, w / 2.01, h / 2.01, d / 2.01)), x, y, z, ry), rod = (m: string, r0: number, r1: number, h: number, x: number, y: number, z: number, n = 18): void => put(m, new T.CylinderGeometry(r0, r1, h, n), x, y, z);
    /** Places parts of a piece of furniture that is turned by `a`. */
    const local = (x: number, z: number, a: number) => (dx: number, dz: number): [number, number] => [x + dx * cos(a) + dz * sin(a), z - dx * sin(a) + dz * cos(a)];
    const plane = (w: number, h: number, m: T.Material, x: number, y: number, z: number, ry: number, into: T.Object3D = this.glow): T.Mesh => { const o = new T.Mesh(new T.PlaneGeometry(w, h), m); o.position.set(x, y, z); o.rotation.y = ry; into.add(o); return o; };
    const show = (id: string, w: number, h: number, x: number, y: number, z: number, ry: number, frame = 'black'): T.Mesh => { const nx = sin(ry), nz = cos(ry); soft(frame, w + .14, h + .14, .1, x - nx * .06, y, z - nz * .06, ry); const o = plane(w, h, new T.MeshBasicMaterial({ map: this.screens[id]!.t, toneMapped: false }), x, y, z, ry); o.userData.glass = true; o.userData.symbol = id; return o; };
    const zoned = (id: string, o: T.Mesh, far = 9): void => { const s = this.screens[id]!; this.hits.push({ o, far, st: id, l: uv => s.at(uv)?.l ?? '', run: uv => s.at(uv)?.run() }); }, act = (o: T.Object3D, l: string, id: string, far = 5): void => { this.hits.push({ o, far, l: () => l, run: () => this.h.act(id) }); };
    // Floor: polished stone lets a mirrored copy of everything that glows shine through, carpet in the middle.
    this.stoneM = mats.stone as T.MeshStandardMaterial; stone.dispose(); const ground = (x0: number, z0: number, x1: number, z1: number, per: number, y = 0): T.PlaneGeometry => { const g = new T.PlaneGeometry(x1 - x0, z1 - z0), p = g.attributes.position!, u = g.attributes.uv!; g.rotateX(-PI / 2); g.translate((x0 + x1) / 2, y, (z0 + z1) / 2); for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / per, -p.getZ(i) / per); return g; }; const fl = new T.Mesh(ground(-14, Z0, 14.2, 10.2, 4), mats.stone); this.noMirror.push(fl); fl.receiveShadow = true; fl.renderOrder = 1; Z.hall.add(fl); const cp = new T.Mesh(ground(-9, -7.4, 9, 4.6, 4, .012), mats.rugM); cp.receiveShadow = true; Z.hall.add(cp); for (const [w, d, x, z] of [[18.3, .05, 0, -7.55], [18.3, .05, 0, 4.75], [.05, 12.3, -9.13, -1.4], [.05, 12.3, 9.13, -1.4]] as const) box('gold', w, .012, d, x, .012, z); this.hits.push({ o: fl, l: () => '', run: () => 0 }, { o: cp, l: () => '', run: () => 0 });
    // Walls
    box('wall', HW * 2, H, .3, 0, H / 2, Z0 - .25); for (let i = 0; i < 74; i++) { const x = -HW + .2 + i * .378; if (abs(x) > 4.7 && abs(abs(x) - 9.1) > 2.6) box('slat', .16, H, .12, x, H / 2, Z0 - .04); } for (let i = 0; i < Math.ceil((HD - Z0) / .378); i++) { const z = Z0 + .2 + i * .378; if (z < .5 || z > 4.5) box('slat', .12, H, .16, HW + .04, H / 2, z); }
    box('dark', HW * 2, .16, .16, 0, .08, Z0 - .02); box('dark', .16, .16, .6 - Z0, HW + .02, .08, (.6 + Z0) / 2); box('dark', .16, .16, 5.6, HW + .02, .08, 7.2); this.wet = rain(Z1 - Z0, H); this.wet.rotation.y = PI / 2; this.wet.position.set(-HW + .03, H / 2, (Z0 + Z1) / 2); this.wet.visible = false; S.add(this.wet);
    // West side: windows over the city
    box('dark', .3, .5, Z1 - Z0, -HW - .1, .25, (Z0 + Z1) / 2); box('dark', .3, .34, Z1 - Z0, -HW - .1, H - .17, (Z0 + Z1) / 2); for (let i = 0; i <= Math.ceil((Z1 - Z0) / 3.3333); i++) box('dark', .3, H, .16, -HW - .1, H / 2, min(Z1, Z0 + i * 3.3333)); this.town();
    // Ceiling and the wall nearest to the viewer, taken away in the overview
    const roof: Record<string, T.BufferGeometry[]> = {}, swap = (f: () => void): void => { const keep = { ...geo }; for (const k of Object.keys(geo)) delete geo[k]; f(); for (const k of Object.keys(geo)) { (roof[k] ??= []).push(...geo[k]!); delete geo[k]; } Object.assign(geo, keep); };
    swap(() => { for (let i = 22; i < 74; i++) { const x = -HW + .2 + i * .378; if (x < -1.7 || x > 3.5) box('slat', .16, H, .12, x, H / 2, HD + .04); } box('black', X1 - X0 + .6, .2, Z1 - Z0 + .6, (X0 + X1) / 2, H + .1, (Z0 + Z1) / 2); for (let i = 0; i < 11; i++) box('dark', .16, .34, HD - Z0, -12.5 + i * 2.5, H - .17, (HD + Z0) / 2); for (const y of [H - .3]) for (const x of [-11.2, 11.2]) { put('metal', new T.CylinderGeometry(.17, .17, HD - Z0, 18), x, y, (HD + Z0) / 2, 0, PI / 2); for (let k = 0; k < 7; k++) put('dark', new T.CylinderGeometry(.19, .19, .05, 18), x, y, -8.4 + k * 2.8, 0, PI / 2); } for (const [x, z] of LAMPS) { for (const s of [-1, 1]) rod('metal', .006, .006, .4, x + s * 1.3, H - .2, z, 6); box('black', 3.3, .09, .2, x, H - .42, z); box('strip', 3.2, .03, .12, x, H - .48, z); } });
    // Market wall
    box('black', 9.3, 3.7, .12, 0, 2.55, Z0 - .02); for (let i = 0; i < 6; i++) { const x = (i % 3 - 1) * 3.02, y = i < 3 ? 3.42 : 1.7, o = show('m' + i, 2.9, 1.63, x, y, Z0 + .12, 0); this.hits.push({ o, far: 14, l: () => 'Open this chart', run: () => this.h.act('m' + i) }); } box('glowA', 9.4, .05, .06, 0, .66, Z0 + .06); box('glowA', 9.4, .05, .06, 0, 4.44, Z0 + .06);
    for (const [i, x] of [-9, 9].entries()) {
      const o = show('broadcast' + i, 7.2, 4.05, x, 2.5, Z0 + .15, 0, 'brass');
      this.broadcasts.push(o);
      act(o, 'Tune live TV', 'broadcast' + i, 48);
      box('glowA', 7.2, .035, .05, x, .32, Z0 + .06);
    }
    for(const [i,side] of [-1,1].entries()){
      const x=side*11.7,z=-18.7,a=-side*1.25;
      const o=show('broadcast'+(i+2),7.2,4.05,x,2.52,z,a,'brass');
      this.broadcasts.push(o);
      act(o,'Tune live TV','broadcast'+(i+2),48);
      for(const end of [-1,1])rod('metal',.045,.045,5,x+Math.cos(a)*3.58*end,2.5,z-Math.sin(a)*3.58*end,12);
      for(let j=-3.6;j<3.6;j+=.45){
        const px=x+Math.cos(a)*j,pz=z-Math.sin(a)*j;
        this.solid.push([px-.11,pz-.22,px+.11,pz+.22,4.56]);
      }
    }
    show('countdown', 5.3, .62, 0, .34, Z0 + .16, 0);
    for (let i = 0; i < 6; i++) {
      const x = (i - 2.5) * 3.04;
      for (const dx of [-1, 1]) rod('metal', .018, .018, .8, x + dx, 4.7, -15, 8);
      for (const a of (smallGPU || tabletGPU ? [0, PI] : [0])) {
        const id = 'm' + (i + 6), o = show(id, 2.88, 1.62, x, 3.83, -15 + cos(a) * .12, a);
        o.userData.symbol = id;
        this.hits.push({o, l: () => 'Inspect chart', run: () => this.deskFocus?.(o, id)});
      }
    }
    // The reverse side of the overhead chart bank faces the market wall.
    if (!smallGPU && !tabletGPU) for (let i = 4; i < 8; i++) {
      const x = (5.5-i)*4, id = 'broadcast'+i, label = 'station'+i;
      this.screens[id] = new Screen(1280,720);
      this.screens[label] = new Screen(960,72);
      const o = show(id,traderWidth,traderWidth*9/16,x,3.45,-15.12,PI,'brass');
      o.userData.tvWidth = traderWidth;
      this.broadcasts.push(o);
      act(o,'Tune live TV',id,48);
      show(label,traderWidth,.285,x,2.13,-15.12,PI);
    }
    zoned('news', show('news', 4.6, 2.76, HW - .12, 2.35, -12.6, -PI / 2)); zoned('trades', show('trades', 4.6, 2.76, HW - .12, 2.35, -18.3, -PI / 2)); zoned('equity', show('equity', 4.6, 2.76, HW - .12, 2.35, -7.2, -PI / 2)); zoned('calendar', show('calendar', 4.6, 2.76, HW - .12, 2.35, -2.2, -PI / 2)); zoned('review', show('review', 4.6, 2.76, HW - .12, 2.35, 7.2, -PI / 2)); for (const z of [-18.3, -12.6, -7.2, -2.2, 7.2]) box('glowA', .05, .04, 4.6, HW - .06, .82, z); 
    const bd = plane(3.9, 2.08, new T.MeshStandardMaterial({ map: this.screens.board!.t, roughness: .4, emissive: '#ffffff', emissiveMap: this.screens.board!.t, emissiveIntensity: .32 }), 6.4, 1.95, HD - .1, PI, S); soft('metal', 4.05, 2.22, .06, 6.4, 1.95, HD - .06); box('metal', 3.4, .04, .12, 6.4, .86, HD - .14); for (let i = 0; i < 3; i++) put('glowA', new T.CylinderGeometry(.016, .016, .16, 8), 5.6 + i * .24, .9, HD - .15, 0, 0, PI / 2); zoned('board', bd, 7);
    zoned('wrapped', show('wrapped', 1.42, 2.53, -3.1, 1.75, HD - .12, PI), 7);
    // Entrance with the name above it
    const sign = pic(512, 128, g => { g.fillStyle = '#05070c'; g.fillRect(0, 0, 512, 128); g.fillStyle = '#eef2fa'; g.translate(118, 34); g.transform(1, 0, -.21, 1, 10, 0); for (const d of ['M0 56V0h15l17 25v25L15 25v31zM70 56V0H55L37 27v25l18-27v31z', 'M80 10 90 0h38l10 10v36l-10 10H90L80 46zm15 5v26h28V15z', 'M148 10 158 0h48v14h-43v28h28v-9h-14V21h29v25l-10 10h-38l-10-10z']) g.fill(new Path2D(d), 'evenodd'); }); { const sm = new T.MeshBasicMaterial({ map: sign, toneMapped: false }); plane(3, .75, sm, .9, 3.72, HD + .02, PI); soft('black', 3.1, .85, .34, .9, 3.72, HD + .2); plane(3, .75, sm, .9, 3.72, HD + .39, 0, Z.street); for (const x of [-1.68, 3.48]) soft('brass', .1, DOOR, .34, x, DOOR / 2, HD + .2, 0, .02); soft('brass', 5.26, .1, .34, .9, DOOR + .02, HD + .2, 0, .02); }
    // Ticker band above the desks
    const bt = this.screens.band!.t; bt.wrapS = T.RepeatWrapping; this.belt = new T.MeshBasicMaterial({ map: bt, toneMapped: false }); const side = (w: number, x: number, z: number, ry: number): void => { const o = plane(w, .4, this.belt, x, 4.08, z, ry), uv = o.geometry.attributes.uv!; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * w / 25.6); }; swap(() => 0); const BX = 8.6, BZ = 4.6; for (const [w, x, z, a] of [[BX * 2, 0, -1.4 - BZ, 0], [BX * 2, 0, -1.4 + BZ, 0], [BZ * 2, -BX, -1.4, PI / 2], [BZ * 2, BX, -1.4, PI / 2]] as const) { soft('black', w + .14, .52, .1, x, 4.08, z, a); soft('glowA', w + .1, .018, .05, x, 3.81, z, a, .005); soft('metal', w + .16, .03, .13, x, 4.355, z, a, .01); side(w, x + sin(a) * .06, z + cos(a) * .06, a); side(w, x - sin(a) * .06, z - cos(a) * .06, a + PI); } for (const x of [-BX, 0, BX]) for (const z of [-1.4 - BZ, -1.4 + BZ]) rod('metal', .012, .012, .7, x, 4.65, z, 6);
    // Pillars
    for (const [x, z] of [[-10.4, -4], [-10.4, 3], [10.9, -4.7], [10.9, 5]] as const) { soft('dark', .5, H, .5, x, H / 2, z, 0, .05); for (const s of [-1, 1]) { box('strip', .03, 3.6, .03, x + s * .255, 2.3, z); } this.solid.push([x - .25, z - .25, x + .25, z + .25]); }
    // Desks
    const monitor = (x: number, y: number, z: number, a: number, id: string, w = .78): T.Mesh => { const f = local(x, z, a), h = w * .5625; soft('black', w + .04, h + .04, .045, x, y, z, a, .02); const [bx, bz] = f(0, -.05), [sx, sz] = f(0, .026); rod('metal', .022, .022, .3, bx, y - h / 2 - .06, bz, 8); soft('metal', .26, .018, .18, bx, y - h / 2 - .2, bz, a); const o = plane(w, h, new T.MeshBasicMaterial({ map: this.screens[id]!.t, toneMapped: false }), sx, y, sz, a, this.into === 'hall' ? this.glow : this.zones[this.into]); o.userData.glass = true; o.userData.symbol = id; return o; };
    const desk = (x: number, z: number, a: number, tx: [string, string], own = false): T.Mesh[] => {
      const f = local(x, z, a), W = own ? 3 : 1.9, at = (m: string, w: number, h: number, d: number, dx: number, y: number, dz: number, da = 0, r = .02): void => { const [X, Z] = f(dx, dz); soft(m, w, h, d, X, y, Z, a + da, r); }; if(own)part=liftParts;at('wood', W, .055, .86, 0, .74, 0);part=null;at('dark', .06, .72, .78, -W / 2 + .08, .36, 0); at('dark', .42, .6, .7, W / 2 - .28, .4, 0); at('dark', W - .3, .34, .03, 0, .5, -.38);
      if(own)part=liftParts;at('black', .47, .02, .17, -.05, .778, .22); { const [X, Z] = f(-.05, .22), k = new T.PlaneGeometry(.45, .155); k.rotateX(-PI / 2); put('keys', k, X, .7895, Z, a); } at('soft', .24, .004, .2, .36, .77, .22, 0, .001); at('leather', .062, .03, .105, .36, .787, .22, .1, .014); for (const [n, y] of [[0, .62], [1, .42]] as const) { if(own)part=drawers[n]!;const d=.7; at('wood', .4, .17, .02, W / 2 - .28, y, d / 2 + .005); at('metal', .14, .012, .02, W / 2 - .28, y + .05, d / 2 + .025 + n * 0); } part=null;at('black', .2, .4, .42, -W / 2 + .26, .24, -.05); at('glowA', .008, .3, .008, -W / 2 + .33, .26, .165, 0, .002); if(own)part=liftParts;at('paper', .22, .006, .3, own ? 1.12 : -.66, .772, .16, .25, .002); at('paper', .22, .006, .3, own ? 1.16 : -.6, .778, .19, -.12, .002); { const [X, Z] = f(own ? -1.1 : .68, .2); rod('cup', .042, .036, .1, X, .82, Z, 14); }
      if(own)part=rolling;{ const c = own ? .5 : .78, ca = own ? a - .75 : a, f = own ? local(x - 1.25, z + .75, ca) : local(x, z, a), at = (m: string, w: number, h: number, d: number, dx: number, y: number, dz: number, da = 0, r = .02): void => { const [X, Z] = f(dx, dz); soft(m, w, h, d, X, y, Z, ca + da, r); }; at('leather', .56, .11, .54, 0, .5, c, 0, .05); at('leather', .52, .3, .1, 0, .76, c + .29, 0, .05); at('leather', .54, .34, .09, 0, 1.06, c + .33, 0, .045); at('leather', .3, .15, .08, 0, 1.31, c + .35, 0, .035); for (const s of [-1, 1]) { at('metal', .03, .22, .03, s * .3, .6, c + .06, 0, .01); at('leather', .07, .035, .3, s * .3, .72, c + .02, 0, .015); } at('metal', .06, .5, .03, 0, .74, c + .36, 0, .01); { const [X, Z] = f(0, c); rod('metal', .035, .035, .34, X, .3, Z, 10); for (let k = 0; k < 5; k++) { const q = k * 1.2566; put('metal', new RoundedBoxGeometry(.05, .035, .3, 2, .015), X + sin(q) * .16, .09, Z + cos(q) * .16, q); put('black', new T.SphereGeometry(.035, 10, 8), X + sin(q) * .3, .036, Z + cos(q) * .3); } } }
      this.solid.push([x - max(abs(cos(a)) * W / 2, abs(sin(a)) * .5) - .1, z - max(abs(sin(a)) * W / 2, abs(cos(a)) * .5) - .1, x + max(abs(cos(a)) * W / 2, abs(sin(a)) * .5) + .1, z + max(abs(sin(a)) * W / 2, abs(cos(a)) * .5) + .1]); if(own)part=liftParts;const mon = (dx: number, da: number, id: string, w: number, dz = -.2): T.Mesh => { const [X, Z] = f(dx, dz); return monitor(X, .98 + w * .28, Z, a + da, id, w); }; return own ? [mon(-.98, .32, 'm0', .92, -.1), mon(0, 0, 'm1', .98), mon(.98, -.32, 'm2', .92, -.1)] : [mon(-.42, .16, tx[0], .66), mon(.34, -.16, tx[1], .66)];
    };
    const connect = (o: T.Mesh) => this.hits.push({o, l: () => 'Use monitor', run: () => this.deskFocus?.(o, o.userData.symbol)});
    this.seats.forEach(([x, z, a], i) => desk(x, z, a, ['m' + i % 6, 'm' + (i + 2) % 6]).forEach(connect));
    const ownScreens=desk(0,3.7,0,['',''],true);part=null;ownScreens.forEach(connect);
    Z.hall.add(liftParts,rolling,...drawers);
    for(const x of [-1.42,1.22]){
      const leg=new T.Mesh(new T.BoxGeometry(.046,.45,.43),mats.metal);leg.position.set(x,.49,3.7);liftParts.add(leg);
    }
    const switcher=new T.Mesh(new T.BoxGeometry(.22,.05,.06),mats.glowA);switcher.position.set(.66,.716,4.14);liftParts.add(switcher);
    this.hits.push({o:switcher,l:()=>this.standing?'Lower desk':'Raise desk',run:()=>{this.standing=!this.standing;}});
    const open=[false,false];
    drawers.forEach((g,i)=>{
      const tray=new T.Mesh(new T.BoxGeometry(.37,.036,.34),mats.wood);tray.position.set(1.22,.55-.2*i,3.87);g.add(tray);
      const item=new T.Mesh(new T.CylinderGeometry(.026,.026,.22,14),mats.leather);item.position.set(1.22,.6-.2*i,3.93);item.rotation.z=1.57;g.add(item);
      for(const o of g.children)o.userData.furnishing=true;for(const o of g.children)this.hits.push({o,l:()=>open[i]?'Close drawer':'Open drawer',run:()=>{open[i]=!open[i];this.sound.fx('click',[1,.6,4]);}});
    });
    this.hits.push({o:rolling.children[0]!,l:()=>'Sit at desk',run:()=>{this.seatOffset=1.25;this.glide(0,4.86,0,-.12,this.standing?1.69:1.28);}});
    this.clubResets.push(()=>{this.standing=false;this.seatOffset=0;open.fill(false);});
    const base=ownScreens.map(o=>o.position.y);
    this.every.push(dt=>{
      const k=1-Math.exp(-7*dt);
      liftParts.position.y+=((this.standing?.4:0)-liftParts.position.y)*k;
      rolling.position.x+=(this.seatOffset-rolling.position.x)*k;
      drawers.forEach((g,i)=>g.position.z+=((open[i]?.32:0)-g.position.z)*k);
      ownScreens.forEach((o,i)=>o.position.y=base[i]!+liftParts.position.y);
    });
    for (const [row, z] of [-9.5, -13.1, -16.9, -20.4].entries()) {
      for (const [col, x] of [-9, -6.8, -3.4, 3.4, 6.8, 9].entries()) {
        const i = (row * 3 + col) % 12;
        desk(x, z, 0, ['m' + i, 'm' + (i + 6) % 12]).forEach(connect);
      }
    }
    { const nb = new T.Mesh(new RoundedBoxGeometry(.34, .05, .26, 2, .015), mats.glowA); nb.position.set(-.62, .8, 3.98); nb.rotation.y = .25; S.add(nb); act(nb, 'Your journal. Close the day', 'journal', 4); put('paper', new T.BoxGeometry(.31, .012, .235), -.62, .832, 3.98, .25); const tray = new T.Mesh(new RoundedBoxGeometry(.4, .09, .3, 2, .02), new T.MeshStandardMaterial({ color: '#20c997', roughness: .5 })); tray.position.set(.66, .81, 3.96); tray.rotation.y = -.2; S.add(tray); act(tray, 'Inbox. Add trades or a CSV', 'add', 4); put('paper', new T.BoxGeometry(.3, .02, .21), .66, .865, 3.96, -.2); }
    // The lamp on your desk and the headset beside it
    { const X = 1.42, Z = 3.42; rod('gold', .09, .1, .02, X, .78, Z, 24); put('gold', new T.CylinderGeometry(.009, .009, .42, 8), X + .03, .98, Z, 0, 0, -.15); put('gold', new T.CylinderGeometry(.009, .009, .34, 8), X + .02, 1.24, Z + .13, 0, .85, 0); put('leather', new T.CylinderGeometry(.035, .1, .11, 24, 1, true), X - .02, 1.31, Z + .3, 0, .25, 0); put('strip', new T.SphereGeometry(.04, 14, 10), X - .02, 1.275, Z + .3); put('leather', new T.TorusGeometry(.09, .011, 8, 28, PI), -1.32, .79, 3.86, .4, PI / 2); for (const s of [-1, 1]) put('leather', new T.CylinderGeometry(.036, .036, .03, 18), -1.32 + s * .085, .79, 3.86 - s * .035); }
    // Your last trade as a model of light over a round table
    { const X = 0, Z = -1.9; put('leather', new T.CylinderGeometry(.92, .8, .1, 56), X, .05, Z); put('dark', new T.CylinderGeometry(.5, .72, .62, 48), X, .4, Z); put('gold', new T.TorusGeometry(1.06, .018, 10, 80), X, .755, Z, 0, PI / 2); put('leather', new T.CylinderGeometry(1.06, .9, .09, 64), X, .72, Z); put('glowA', new T.TorusGeometry(.93, .008, 8, 80), X, .769, Z, 0, PI / 2); put('glowA', new T.TorusGeometry(.8, .012, 8, 64), X, .105, Z, 0, PI / 2); for (let i = 0; i < 24; i++) { const q = i / 24 * PI * 2; put('gold', new T.BoxGeometry(.008, .004, i % 6 ? .04 : .09), X + sin(q) * .86, .767, Z + cos(q) * .86, q); } this.holo.g.position.set(X, .84, Z); S.add(this.holo.g); const pl = this.plate = new T.Mesh(new T.PlaneGeometry(1.2, .2), new T.MeshBasicMaterial({ map: this.screens.holo!.t, transparent: true, depthWrite: false, toneMapped: false })); pl.position.set(X, 1.86, Z); S.add(pl); const hb = new T.Mesh(new T.CylinderGeometry(1.05, 1.05, 1.2, 20), new T.MeshBasicMaterial({ visible: false })); hb.position.set(X, 1.25, Z); S.add(hb); act(hb, 'Open this trade', 'holo', 7); this.solid.push([X - .85, Z - .85, X + .85, Z + .85]); }
    // Bell beside the news
    { const g = this.bell = new T.Group(), prof = [[0, .02], [.05, .02], [.07, -.005], [.125, -.03], [.15, -.08], [.158, -.09], [.158, -.105], [.15, -.115], [.165, -.2], [.19, -.29], [.2, -.3], [.2, -.315], [.21, -.335], [.26, -.4], [.3, -.44], [.31, -.455], [.305, -.47], [.285, -.465], [.24, -.4], [.18, -.3], [.13, -.1], [0, -.05]].map(([x, y]) => new T.Vector2(x, y)), b = new T.Mesh(new T.LatheGeometry(prof, 64), room(new T.MeshStandardMaterial({ color: '#f0b850', roughness: .2, metalness: 1, side: T.DoubleSide, envMapIntensity: 5 }))), k = new T.Mesh(new T.SphereGeometry(.05, 14, 10), b.material); k.position.y = -.44; g.add(b, k); g.position.set(-5.6, 1.78, -8.2); S.add(g); for (const s of [-1, 1]) soft('wood', .08, 1.9, .1, -5.6 + s * .46, .95, -8.2); soft('wood', 1.05, .09, .12, -5.6, 1.88, -8.2); soft('wood', 1.25, .1, .62, -5.6, .05, -8.2); soft('wood', 1.1, .06, .5, -5.6, .13, -8.2); soft('gold', 1.13, .018, .53, -5.6, .165, -8.2, 0, .005); for (const s of [-1, 1]) { put('gold', new T.SphereGeometry(.055, 18, 14), -5.6 + s * .46, 1.96, -8.2); rod('gold', .06, .06, .05, -5.6 + s * .46, .19, -8.2); put('wood', new T.BoxGeometry(.05, .42, .05), -5.6 + s * .33, 1.74, -8.2, 0, 0, s * .8); } put('gold', new T.TorusGeometry(.05, .014, 10, 24), -5.6, 1.82, -8.2); rod('gold', .006, .006, .62, -5.6, 1.02, -8.06, 8); put('gold', new T.SphereGeometry(.026, 12, 10), -5.6, .7, -8.06); soft('gold', .5, .13, .02, -5.6, .34, -7.935, 0, .005); soft('wood', .62, .22, .04, -5.6, .34, -7.96, 0, .01); const hb = new T.Mesh(new T.BoxGeometry(.9, 1.1, .5), new T.MeshBasicMaterial({ visible: false })); hb.position.set(-5.6, 1.5, -8.2); S.add(hb); act(hb, 'Ring the bell', 'bell', 6); this.solid.push([-6.2, -8.5, -5, -7.9]); }
    // Bar with coffee
    soft('wood', 6, 1, .8, -9.8, .5, 8.5); soft('top', 6.1, .06, .92, -9.8, 1.03, 8.5); this.solid.push([-12.9, 8, -6.7, 10]); for (const y of [2, 2.65]) { soft('wood', 5.6, .05, .32, -9.8, y, HD - .06); for (let i = 0; i < 17; i++) { const x = -12.4 + i * .32; if (rnd() > .25) rod(['white', 'cup', 'brass', 'dark'][Math.floor(rnd() * 4)]!, .055, .05, .12 + rnd() * .14, x, y + .1, HD - .08, 12); } } for (const x of [-11.4, -9.8, -8.2]) { rod('black', .008, .008, 1.7, x, 4.1, 8.4, 6); put('leather', new T.ConeGeometry(.24, .2, 24, 1, true), x, 3.2, 8.4); rod('strip', .06, .06, .03, x, 3.12, 8.4, 12); } for (let i = 0; i < 4; i++) { const x = -12 + i * 1.45; rod('soft', .2, .2, .07, x, .76, 7.5, 20); rod('metal', .025, .025, .72, x, .38, 7.5, 8); rod('metal', .2, .22, .03, x, .02, 7.5, 20); }
    { const m = new T.Mesh(new RoundedBoxGeometry(.62, .52, .42, 3, .05), mats.metal); m.position.set(-8.4, 1.33, 8.55); S.add(m); act(m, 'Get a coffee', 'coffee', 5); box('black', .5, .2, .06, -8.4, 1.34, 8.33); rod('white', .045, .038, .08, -8.4, 1.12, 8.3, 14); { const p = steam(.26, .5); p.position.set(-8.4, 1.4, 8.3); S.add(p); const q = steam(.12, .26); q.position.set(-1.1, .97, 3.9); S.add(q); this.noMirror.push(p, q); } box('metal', .56, .03, .3, -8.4, 1.075, 8.42); for (let i = 0; i < 3; i++) rod('white', .036, .03, .06, -8.58 + i * .1, 1.63, 8.5, 14); put('gold', new T.CylinderGeometry(.022, .022, .03, 14), -8.2, 1.48, 8.32, 0, PI / 2); put('gold', new T.CylinderGeometry(.022, .022, .03, 14), -8.12, 1.48, 8.32, 0, PI / 2); }
    // Lounge at the windows, plants, trophies
    for (const [x, z, a] of [[-12.4, 0, PI / 2], [-12.4, -3.2, PI / 2]] as const) { const f = local(x, z, a), at = (w: number, h: number, d: number, dx: number, y: number, dz: number): void => { const [X, Z] = f(dx, dz); soft('couch', w, h, d, X, y, Z, a, .09); }; at(2.2, .4, .85, 0, .28, 0); at(2.2, .55, .24, 0, .58, -.36); at(.24, .32, .85, -1, .52, 0); at(.24, .32, .85, 1, .52, 0); this.solid.push([x - .5, z - 1.1, x + .5, z + 1.1]); } soft('wood', .7, .05, .7, -11.1, .42, -1.6, 0, .02); rod('metal', .03, .03, .4, -11.1, .2, -1.6, 8);
    for (const [x, z, s] of [[-13, -8.8, 1.2], [12.9, -9.3, .8], [4, 9.3, .8], [-5.4, -9.3, .001]] as const) { if (s < .1) continue; rod('white', .24 * s, .17 * s, .42 * s, x, .21 * s, z, 22); for (let i = 0; i < 17; i++) { const a = i * 2.4, l = (.62 + rnd() * .5) * s, g = new T.PlaneGeometry(.15 * s, l, 1, 5), p = g.attributes.position!; for (let k = 0; k < p.count; k++) { const t = p.getY(k) / l + .5; p.setX(k, p.getX(k) * sin(PI * min(.98, t * .9 + .08)) * 1.5); p.setZ(k, t * t * .42 * s); p.setY(k, t * l * .95); } g.computeVertexNormals(); put('leaf', g, x, .4 * s, z, a, .12); } this.solid.push([x - .25, z - .25, x + .25, z + .25]); }
    { const o = new T.Group(); [[.12, .5], [.16, .72], [.12, .42]].forEach(([r, h], i) => { const b = new T.Mesh(new T.CylinderGeometry(.13, .15, .1, 24), mats.black), c = new T.Mesh(new RoundedBoxGeometry(r! * 1.5, h!, r! * 1.3, 3, .04), mats.brass), w = new T.Mesh(new T.CylinderGeometry(.02, .02, .16, 8), mats.brass); b.position.set((i - 1) * .55, .05, 0); c.position.set((i - 1) * .55, .1 + h! / 2, 0); w.position.set((i - 1) * .55, .17 + h!, 0); o.add(b, c, w); }); o.position.set(10.6, 1.06, 9.35); S.add(o); soft('dark', 2.1, 1.05, .6, 10.6, .52, 9.35); box('glowA', 2, .03, .02, 10.6, .98, 9.04); const hb = new T.Mesh(new T.BoxGeometry(2, 1.1, .6), new T.MeshBasicMaterial({ visible: false })); hb.position.set(10.6, 1.5, 9.35); S.add(hb); act(hb, 'Your records', 'records', 6); this.solid.push([9.5, 9, 11.7, 10]); }
    const join = (src: Record<string, T.BufferGeometry[]>, into: T.Object3D): void => { for (const [k, l] of Object.entries(src)) { const o = new T.Mesh(mergeGeometries(l)!, mats[k]!);l.length=0; o.castShadow = !['glowA', 'strip', 'paper'].includes(k) && !k.startsWith('l_') && into !== this.roof && !into.userData.roof; o.receiveShadow = true; if (['glowA', 'strip'].includes(k)) (into === this.roof ? into : this.glow).add(o); else into.add(o); } };
    join(roof, this.roof); join(geo, Z.hall); for (const k of Object.keys(geo)) delete geo[k]; Z.hall.add(this.glow); this.roof.userData.roof = true; this.roofs.push(this.roof); S.add(this.roof, ...Object.values(Z)); const mir = new T.Group(), copy = (g: T.Object3D): void => { for (const c of g.children) if (c instanceof T.Mesh && (c.material as T.Material).type === 'MeshBasicMaterial') mir.add(c.clone()); }; copy(this.glow); copy(this.roof); mir.scale.y = -1; Z.hall.add(mir); this.mirror = mir;
    this.noMirror.push(cp, mir); 
    // All walls between the rooms, whole beside an opening and hung above it
    for (const w of WALLS) { const put1 = (a: number, b: number, y0: number, y1: number, m: string, d = .2): void => { const L = b - a, m0 = (a + b) / 2; if (w.dir === 'x') box(m, d, y1 - y0, L, w.at, (y0 + y1) / 2, m0); else box(m, L, y1 - y0, d, m0, (y0 + y1) / 2, w.at); }; if (w.glass) { for (const { a, b } of parts(w)) { put1(a, b, 0, .3, 'dark'); put1(a, b, 3.4, H, 'wall'); for (let x = a; x <= b + .01; x += (b - a) / 6) put1(max(a, x - .03), min(b, x + .03), .3, 3.4, 'metal', .08); } continue; } for (const { a, b } of parts(w)) put1(a, b, 0, H, 'wall'); for (const [a, b] of w.gaps) { put1(a, b, DOOR, H, 'wall'); if (!(w.at === 10.2 && w.from < 0)) { for (const x of [a, b]) put1(x - .05, x + .05, 0, DOOR + .05, 'brass', .3); put1(a, b, DOOR - .05, DOOR + .05, 'brass', .3); } } }
    { const g = this.walls; join(geo, g); for (const k of Object.keys(geo)) delete geo[k]; S.add(g); for (const o of g.children) this.hits.push({ o, l: () => '', run: () => 0 }); }
    const group = (id: RoomId, f: () => void): void => { this.into = id; for (const k of Object.keys(geo)) delete geo[k]; for (const k of Object.keys(roof)) delete roof[k]; const n = this.hits.length; f(); join(geo, Z[id]); const u = new T.Group(); u.userData.roof = true; join(roof, u); Z[id].add(u); this.roofs.push(u); for (const h of this.hits.slice(n)) h.r = id; for (const k of Object.keys(geo)) delete geo[k]; };
    const chair = (x: number, z: number, a: number, m = 'leather'): void => { const f = local(x, z, a), at = (k: string, w: number, h: number, d: number, dx: number, y: number, dz: number, r = .04): void => { const [X, Q1] = f(dx, dz); soft(k, w, h, d, X, y, Q1, a, r); }; at(m, .56, .12, .54, 0, .48, 0, .05); at(m, .54, .6, .1, 0, .84, .27, .05); at('metal', .05, .38, .05, 0, .26, 0, .01); for (let k = 0; k < 2; k++) at('metal', k ? .5 : .06, .04, k ? .06 : .5, 0, .06, 0, .015); };
    this.kit = { w: this, S, Z, geo, mats, std, lit, put, box, soft, rod, local, plane: (w, h, m, x, y, z, ry, into = Z[this.into]) => plane(w, h, m, x, y, z, ry, into), show: (id, w, h, x, y, z, ry, frame) => { const o = show(id, w, h, x, y, z, ry, frame); Z[this.into].add(o); return o; }, zoned, act, desk, monitor, chair, ground, group, up: f => swap(f), rug, AC };
    this.into = 'hall'; chessTable(this); join(geo, Z.hall); for (const k of Object.keys(geo)) delete geo[k]; furnish(this.kit); buildClub(this); this.into = 'hall'; bake(this.solid.filter(b => (b[4] ?? 1) < H), AC, this.day); U.tint.value.set('#ffb51a'); S.add(new T.HemisphereLight('#aebfff', '#2a2f3c', .22)); const sun = this.sun = new T.DirectionalLight('#ffe9cd', 1.05); sun.position.set(3.5, 11, 5); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 17, bottom: -17, near: 1, far: 40 }); sun.shadow.mapSize.setScalar(smallGPU?512:tabletGPU?1024:2048); sun.shadow.bias = -.0004; sun.shadow.normalBias = .03; sun.shadow.radius = 5; S.add(sun, sun.target); this.r.shadowMap.autoUpdate = false; this.r.shadowMap.needsUpdate = true;
    const du = dust(); this.noMirror.push(du, this.sparks.o); this.sparks.o.position.set(-5.6, 1.4, -8.2); S.add(du, this.paper.o, this.sparks.o);
  }
  noMirror: T.Object3D[] = []; plate!: T.Mesh;
  mirror!: T.Group;
  /** x, z and turn of the traders' desks. */
  readonly seats: [number, number, number][] = [[-3.2, -5.3, -.62], [3.2, -5.3, .62], [-6.6, -3.2, -.62], [6.6, -3.2, .62], [-3.4, -1.7, -.62], [3.4, -1.7, .62], [-6.8, .6, -.62], [6.8, .6, .62]];
  blink: T.PointsMaterial | null = null;
  town(): void {
    const win = pic(128, 256, g => { g.fillStyle = '#0a1020'; g.fillRect(0, 0, 128, 256); for (let y = 0; y < 32; y++) for (let x = 0; x < 12; x++) { const k = rnd(); g.fillStyle = k > .8 ? ['#d9b572', '#e8cf9c', '#93a9d6'][Math.floor(rnd() * 3)]! : k > .5 ? '#1b2742' : '#0e1628'; g.fillRect(5 + x * 10, 4 + y * 8, 6, 5); } }), g = new T.BoxGeometry(1, 1, 1), l: T.BufferGeometry[] = [], tops: T.Vector3[] = [];
    for (let i = 0; i < 170; i++) { const x = -48 - rnd() ** 1.3 * 105, z = (rnd() - .5) * 190, w = 7 + rnd() * 9, h = 15 + rnd() ** 1.6 * 34 + (-48 - x) * .12 + (abs(z + 12) < 26 && x > -80 ? 16 * rnd() : 0), b = g.clone(), uv = b.attributes.uv!; const ox = rnd(), oy = rnd(); for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * w / 9 + Math.round(ox * 12) / 12, uv.getY(k) * h / 24 + Math.round(oy * 32) / 32); b.applyMatrix4(new T.Matrix4().compose(new T.Vector3(x, h / 2 - 26, z), new T.Quaternion(), new T.Vector3(w, h, w))); { const n = b.attributes.position!.count, col = new Float32Array(n * 3), f = max(.22, 1.25 + x / 110), far = [.2, .25, .42]; for (let k = 0; k < n; k++) for (let q = 0; q < 3; q++) col[k * 3 + q] = f + far[q]! * (1 - f) * .5; b.setAttribute('color', new T.BufferAttribute(col, 3)); } if (h > 40) { const m = new T.BoxGeometry(.5, 7, .5); m.applyMatrix4(new T.Matrix4().makeTranslation(x, h - 22.5, z)); m.setAttribute('color', new T.BufferAttribute(new Float32Array(m.attributes.position!.count * 3).fill(.3), 3)); l.push(m); tops.push(new T.Vector3(x + .4, h - 18.8, z)); } l.push(b); }
    const c = new T.Mesh(mergeGeometries(l)!, new T.MeshBasicMaterial({ map: win, vertexColors: true, toneMapped: false, fog: false })), sky = new T.Mesh(new T.PlaneGeometry(420, 130), new T.MeshBasicMaterial({ toneMapped: false, map: pic(4, 256, q => { const k = q.createLinearGradient(0, 0, 0, 256); k.addColorStop(0, '#05070f'); k.addColorStop(.55, '#111a35'); k.addColorStop(.78, '#33406b'); k.addColorStop(1, '#8a6a6e'); q.fillStyle = k; q.fillRect(0, 0, 4, 256); }) })); sky.position.set(-150, 26, 0); sky.rotation.y = PI / 2; const red = new T.Points(new T.BufferGeometry().setFromPoints(tops), new T.PointsMaterial({ color: new T.Color('#ff3b30').multiplyScalar(2.4), size: 3.4, sizeAttenuation: false, toneMapped: false, transparent: true, depthWrite: false })); this.blink = red.material as T.PointsMaterial; this.city.add(c, sky, traffic(), red); this.scene.add(this.city);
  }
  /** Seats the traders. The first ones get the desks near the middle, two of them walk around. */
  staff(l: { name: string; look: Look; roam?: boolean }[]): void {
    const stay = this.people.filter(p => p.g.userData.staff); for (const p of this.people) if (!stay.includes(p)) this.scene.remove(p.g); this.hits = this.hits.filter(h => !h.o.userData.person || stay.some(p => p.hit === h.o)); this.people.length = 0; this.people.push(...stay); let s = 0; const ways: [number, number, number][][] = [[[-8.4, 7.1, 0], [-11, 3.4, -PI / 2], [-9.1, -7.2, PI], [-4.4, 6.9, 0]], [[9.4, -7.2, PI], [12, -2.2, PI / 2], [8.4, 6.8, 0], [1.6, 7.4, PI]]];
    for (const m of l) { const p = new Person(m.name, m.look), w = m.roam ? ways.shift() : undefined; if (w) { p.path = w; p.g.position.set(w[0]![0], 0, w[0]![1]); p.face = w[0]![2]; } else { const q = this.seats[s++]; if (!q) continue; const [x, z, a] = q; p.g.position.set(x + sin(a) * .78, 0, z + cos(a) * .78); p.seat = .54; p.face = a + PI; p.g.rotation.y = p.face; } this.people.push(p); this.scene.add(p.g); p.hit.userData.person = true; this.hits.push({ o: p.hit, far: 12, l: () => `Talk to ${p.name}`, run: () => this.h.person(p) }); }
  }
  /** Red last day: rain on the windows. */
  set weather(v: boolean) { this.wet.visible = this.sound.wetDay = v; }
  /** Full picture or the light one. `auto` starts full and steps down for good when the device cannot keep up. */
  set gfx(v: Gfx) { this.gfxWant = v; this.poor = this.before = 0; this.fixed = false; this.ratio = this.best; this.full(v !== 'light'); }
  /** Fewer pixels, then the light picture, when a device cannot keep up. A device that is held at 30 pictures a second, as in low power mode, gains nothing from that, so it gets the full picture back. */
  adapt(s: number): void {
    if (this.fixed || s < .0195) return; const cap = (x: number): boolean => x > .0315 && x < .0348; if (!this.before) this.before = s;
    if (this.poor >= 3 && cap(s) && cap(this.before)) { this.fixed = true; this.ratio = this.best; this.full(this.gfxWant !== 'light'); return; }
    this.poor++; if (this.ratio > 1 || this.poor < 3) { this.ratio = max(.75, min(this.ratio, this.r.getPixelRatio()) * .85); this.size(); } else if (this.gfxWant === 'auto' && this.post) this.full(false); else this.fixed = true;
  }
  full(v: boolean): void { if(smallGPU&&this.gfxWant==='auto')v=false; if (v && !this.post) { try { this.post = new Post(this.r); } catch { this.post = null; } } else if (!v && this.post) { this.post.dispose(); this.post = null; this.r.setRenderTarget(null); } const on = !!this.post; U.mk.value = on ? 1 : 0; this.r.toneMappingExposure = on ? 1 : 1.5; this.stoneM.transparent = !on; this.stoneM.opacity = on ? 1 : .84; this.stoneM.needsUpdate = true; this.mirror.visible = !on && this.view === 'walk'; this.size(); }
  get rich(): boolean { return !!this.post; }
  /** Four corners round the thing you look at. */
  brackets(): void { const m = new T.MeshBasicMaterial({ color: new T.Color(this.ink.accent).multiplyScalar(1.6), toneMapped: false, transparent: true, depthTest: false }); for (let i = 0; i < 8; i++) { const o = new T.Mesh(new T.PlaneGeometry(1, 1), m); o.renderOrder = 9; this.frameO.add(o); } this.frameO.visible = false; this.noMirror.push(this.frameO); this.scene.add(this.frameO); }
  frameOn(o: T.Object3D | null): void { const g = o instanceof T.Mesh && o.geometry instanceof T.PlaneGeometry && !(o.geometry.parameters.height > 4) ? o.geometry.parameters : null; if (!g || this.view === 'over') { this.frameO.visible = false; return; } const { width: w, height: h } = g, l = min(.22, min(w, h) * .2), k = max(.008, min(.022, w * .01)), e = .035; this.frameO.children.forEach((c, i) => { const sx = i & 1 ? 1 : -1, sy = i & 2 ? 1 : -1; if (i < 4) { c.scale.set(l, k, 1); c.position.set(sx * (w / 2 + e - l / 2), sy * (h / 2 + e), .02); } else { c.scale.set(k, l, 1); c.position.set(sx * (w / 2 + e), sy * (h / 2 + e - l / 2), .02); } }); o!.updateWorldMatrix(true, false); o!.matrixWorld.decompose(this.frameO.position, this.frameO.quaternion, this.frameO.scale); this.frameO.visible = true; }
  /** The trade on the round table. */
  model(b: Bit[], line: Parameters<Holo['set']>[1]): void { this.holo.set(b, line, this.ink.up, this.ink.down); this.plate.visible = b.length > 2; }
  // ---- moving ----
  size(): void { const w = this.cv.clientWidth, h = this.cv.clientHeight; if (!w || !h) return; const q = min(this.ratio, Math.sqrt(3.2e6 / (w * h))); this.r.setPixelRatio(q); this.r.setSize(w, h, false); px.value = max(1, Math.round(1.7 * q)); this.post?.size(this.r.domElement.width, this.r.domElement.height); this.cam.aspect = w / h; this.cam.fov = this.fov = w < h ? 74 : 66; this.cam.updateProjectionMatrix(); }
  look(yaw: number, pitch: number): void { if (this.fly && this.held) return; this.fly = null; this.yaw -= yaw; this.pitch = max(-1.35, min(1.35, this.pitch - pitch)); }
  listen(): void {
    const c = this.cv; let down: { x: number; y: number; m: boolean; ox: number; oz: number; lx: number; ly: number } | null = null, id = -1; const at = (e: PointerEvent): T.Vector2 => { const b = c.getBoundingClientRect(); return new T.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); };
    const on = (k: string, f: (e: any) => void, t: EventTarget = c, o?: AddEventListenerOptions): void => { t.addEventListener(k, f, o); this.off.push(() => t.removeEventListener(k, f, o)); };
    // A held mouse: every movement looks around, a click uses what is in the middle. Single jumps some mice report are cut.
    on('pointerlockchange', () => { const v = document.pointerLockElement === c; if (v === this.held) return; this.held = v; this.freed = performance.now(); this.over = null; this.walk = null; this.ring.visible = false; if (v) { (document.activeElement as HTMLElement | null)?.blur?.(); this.keyed(false); } else this.setHot(null); this.h.hold(v ? 'on' : 'off'); }, document);
    on('mousemove', (e: MouseEvent) => { if (!this.held || this.paused) return; const j = (v: number): number => max(-160, min(160, v || 0)) * .0022 * this.speed; this.look(j(e.movementX), j(e.movementY)); }, document); on('mousedown', (e: MouseEvent) => { if (this.held && !this.paused && e.button === 0) { e.preventDefault(); if (this.top || !this.aim?.(true)) this.press(); } }, document); on('mouseup', (e: MouseEvent) => { if (e.button === 0) this.aim?.(false); }, document);
    // A free pointer or a finger: dragging looks, the same way round as the mouse does.
    on('pointerdown', (e: PointerEvent) => { if (this.held || id !== -1) return; id = e.pointerId;this.tower?.begin(at(e)); c.setPointerCapture(id); down = { x: e.clientX, y: e.clientY, m: false, ox: this.overAt.x, oz: this.overAt.z, lx: 0, ly: 0 }; });
    on('pointermove', (e: PointerEvent) => { if (this.held) return; if (!down) { if (e.pointerType === 'mouse') { this.over = at(e); this.keyed(false); } return; } if (e.pointerId !== id) return; if(this.tower?.drag){if(hypot(e.clientX-down.x,e.clientY-down.y)>6){down.m=true;this.tower.moveSeat(at(e));}return;}const dx = e.clientX - down.x, dy = e.clientY - down.y; if (!down.m) { if (hypot(dx, dy) < 7) return; down.m = true; down.lx = e.clientX; down.ly = e.clientY; this.setHot(null); } if (this.view === 'over') { const k = this.overAt.d / this.cv.clientHeight * 1.1, a = this.overAt.a; this.overAt.x = max(X0, min(X1, down.ox - (dx * cos(a) + dy * sin(a) * 1.3) * k)); this.overAt.z = max(Z0, min(Z1, down.oz - (-dx * sin(a) + dy * cos(a) * 1.3) * k)); return; } const k = e.pointerType === 'mouse' ? .004 : 2.6 / min(c.clientWidth, c.clientHeight); this.look((e.clientX - down.lx) * k, (e.clientY - down.ly) * k * .8); down.lx = e.clientX; down.ly = e.clientY; });
    const up = (e: PointerEvent): void => { if (e.pointerId !== id) return; this.tower?.end();const d = down; down = null; id = -1; if (d && !d.m && e.type === 'pointerup') this.tap(at(e), e.pointerType === 'mouse'); }; on('pointerup', up); on('pointercancel', up); on('pointerleave', () => { this.over = null; if (!down && !this.byKeys && !this.held) this.setHot(null); });
    on('wheel', (e: WheelEvent) => { e.preventDefault(); if (this.view === 'over') this.overAt.d = max(9, min(64, this.overAt.d + e.deltaY * .02)); else if (!this.held) this.look(max(-60, min(60, e.deltaX)) * .0022, max(-60, min(60, e.deltaY)) * .0016); }, c, { passive: false });
    const busy = (e: KeyboardEvent): boolean => this.paused || e.metaKey || e.ctrlKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName);
    on('keydown', (e: KeyboardEvent) => {
      // While Command is down the Mac does not tell when other keys are let go.
      if (e.key === 'Meta') this.keys.clear(); if (busy(e)) return; const k = e.key.toLowerCase(), walk = this.view === 'walk';
      if(this.game==='foos'&&'rftgujik'.split('').includes(k)){this.keys.add(k);e.preventDefault();return;}
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift'].includes(k)) { if (k === 'shift') { this.keys.add(k); return; } e.preventDefault(); this.keys.add(k); if (walk) { this.fly = null; if (!e.repeat && !this.held) { this.keyed(true); void this.hold(); } } }
      else if (k === ' ' && walk && (e.target as HTMLElement).tagName !== 'BUTTON') { e.preventDefault(); if (this.space?.()) return; if (!this.air && !this.up && !this.calm) this.up = 3.5; }
      else if (k === 'e' && !e.repeat && walk) this.press(); else if (k === 'v' && !e.repeat) { this.show(walk ? 'over' : 'walk'); void this.hold(); }
    }, window); on('keyup', (e: KeyboardEvent) => { if (e.key === 'Meta') this.keys.clear(); this.keys.delete(e.key.toLowerCase()); }, window); on('blur', () => this.keys.clear(), window);
    const ro = new ResizeObserver(() => this.size()); ro.observe(c); this.off.push(() => ro.disconnect()); on('visibilitychange', () => { this.last = 0; }, document);
  }
  /** Holds the mouse, so that it looks around without a button. Not every window allows that, and not at every moment. */
  async hold(): Promise<boolean> {
    if (this.held) return true; if (this.no || this.paused || this.view !== 'walk' || !this.cv.requestPointerLock || !matchMedia('(any-pointer:fine)').matches) return false;
    const ok = await new Promise<boolean>(res => { const d = document, end = (v: boolean): void => { clearTimeout(t); d.removeEventListener('pointerlockchange', a); d.removeEventListener('pointerlockerror', b); res(v); }, a = (): void => end(d.pointerLockElement === this.cv), b = (): void => end(false), t = setTimeout(b, 600); d.addEventListener('pointerlockchange', a); d.addEventListener('pointerlockerror', b); try { void Promise.resolve(this.cv.requestPointerLock() as unknown).catch(b); } catch { b(); } });
    if (ok && (!this.on || this.paused)) { document.exitPointerLock(); return false; } if (!ok && !this.freed && this.on) { this.no = true; this.h.hold('no'); } return ok;
  }
  /** True while the mouse is held and for a moment after, so that the Esc that frees it does nothing else. */
  release(): boolean { const v = this.held || performance.now() - this.freed < 250 && !!this.freed; if (this.held) document.exitPointerLock(); return v; }
  /** Something lies on top of the room. The mouse is free for it and held again afterwards. */
  pause(v: boolean): void { if (v === this.paused) return; if (v) { this.again = this.held; this.keys.clear(); this.paused = true; this.sound.hold(true); this.over = null; if (this.held) document.exitPointerLock(); } else { this.paused = false; this.sound.hold(false); this.last = 0; if (this.again) void this.hold(); this.again = false; } }
  press(): void { const v = new T.Vector2(0, 0), x = this.cast(v); if (x && x.h.l(x.uv)) x.h.run(x.uv); }
  /** With the keyboard the middle of the picture points at things, with the mouse the pointer does. */
  keyed(v: boolean): void { if (this.byKeys === v) return; this.byKeys = v; this.h.keys(v); if (v) this.h.moved(); }
  off: (() => void)[] = [];
  cast(v: T.Vector2): { h: Hit; uv: T.Vector2 | undefined; p: T.Vector3 } | null { this.ray.setFromCamera(v, this.cam); if(this.tower)return this.tower.cast(this.ray); if (this.top) { const y = this.ray.intersectObject(this.top.o, false)[0]; return y ? { h: this.top, uv: y.uv, p: y.point } : null; } const x = this.ray.intersectObjects(this.hits.filter(h => !h.off && (!h.r || this.view === 'over' || this.seen.has(h.r))).map(h => h.o), false)[0]; if (!x) return null; const h = this.hits.find(y => y.o === x.object)!; return { h, uv: x.uv, p: x.point }; }
  setHot(h: Hit | null, l = ''): void { if (this.hot !== h) this.frameOn(h?.o ?? null); this.hot = h; this.cv.style.cursor = l ? 'pointer' : 'default'; this.h.label(l); }
  point(v: T.Vector2, near = 99): void { const x = this.cast(v), l = x && x.p.distanceTo(this.cam.position) < near ? x.h.l(x.uv) : ''; this.setHot(l ? x!.h : null, l); }
  /** A tap on a thing uses it when it is near and walks there first when it is not. A tap on the floor walks to that spot. */
  tap(v: T.Vector2, mouse = false): void {
    if (this.view === 'walk' && this.aim && !this.top) { this.ray.setFromCamera(v, this.cam); this.shot.copy(this.ray.ray.direction); if (this.aim(true)) { const f = this.aim; setTimeout(() => f(false), 260); return; } } const x = this.cast(v); if (this.view === 'over') { if (x) { this.show('walk'); this.glide(x.p.x, x.p.z + 2.2, 0, 0); if (mouse) void this.hold(); } return; } const l = x ? x.h.l(x.uv) : '';
    if (!x || !l) { const step = (): void => { if (!x || abs(x.p.y) > .1) return; this.walk = new T.Vector2(x.p.x, x.p.z); this.stuck = 0; this.fly = null; this.ring.position.set(x.p.x, .03, x.p.z); this.ring.visible = true; }; if (mouse) void this.hold().then(ok => { if (!ok) step(); }); else step(); return; }
    if (x.h.st && x.p.distanceTo(this.cam.position) > x.h.far!) this.go(x.h.st); else x.h.run(x.uv);
  }
  free(x: number, z: number): boolean { const r = .3; return x > X0 + .5 && x < X1 - .5 && z > Z0 + .5 && z < Z1 - .4 && !this.solid.some(b => x > b[0] - r && x < b[2] + r && z > b[1] - r && z < b[3] + r); }
  move(dx: number, dz: number): boolean { if(this.tower)return this.tower.move(dx,dz);
    if(this.play.mode==='Drone'&&abs(this.pos.x)<13.7&&this.pos.z<9.7){this.pos.x=max(-13.65,min(13.65,this.pos.x+dx));this.pos.z=max(-23.6,min(9.6,this.pos.z+dz));return true;} const p = this.pos, was = !this.free(p.x, p.z), a = was || this.free(p.x + dx, p.z); if (a && p.x + dx > X0 + .4 && p.x + dx < X1 - .4) p.x += dx; const b = was || this.free(p.x, p.z + dz); if (b && p.z + dz > Z0 + .4 && p.z + dz < Z1 - .3) p.z += dz; return a || b; }
  glide(x: number, z: number, yaw: number, pitch: number, eye = 1.62): void { this.rise = eye; this.vel.set(0, 0); const q0: [number, number] = [this.yaw, this.pitch], d = atan2(sin(yaw - this.yaw), cos(yaw - this.yaw)), p = new T.Vector3(max(X0 + .6, min(X1 - .6, x)), 1.62, max(Z0 + .6, min(Z1 - .5, z))); this.walk = null; this.ring.visible = false; if (this.calm) { this.pos.copy(p); this.yaw += d; this.pitch = pitch; return; } this.fly = { p, q: [this.yaw + d, pitch], p0: this.pos.clone(), q0, t: 0, d: min(1.7, .55 + this.pos.distanceTo(p) * .09) }; }
  /** Glides to a station and stands so that it is seen in full, whatever the shape of the window. */
  go(id: string): void { if(this.tower)this.visit(); const s = STATIONS.find(x => x.id === id); if (!s) return; if (this.view === 'over') this.show('walk');
    if(id==='desk'){this.seatOffset=1.25;this.game='';this.glide(0,4.99,0,-.078,this.standing?1.7:1.32);const status=reach(id);if(status)this.notice(status);return;}
    const message=reach(id);if(message)this.notice(message);
    this.game = this.panels[id] ? id : '';
    if (clubView(this,id)) return;
    if (id === 'poker') {
      const eye = max(3, .8 + 1.25 / (tan(this.fov * PI / 360) * this.cam.aspect));
      this.glide(-6.6, 6.45, 0, -atan2(eye - .8, 1.15), eye); return;
    }
    if (id === 'chess') {
      const eye = max(2.7, .85 + 1.14 / (tan(this.fov * PI / 360) * this.cam.aspect));
      this.glide(0, -9.14, 0, -atan2(eye - .85, .86), eye); return;
    }
    if (id === 'traders') { this.glide(0,-23.35,PI,.08,2.7); return; }
    if (id === 'broadcast') { this.glide(0, -5.2, 0, .13, 1.55); return; }
    const [lx, ly, lz] = s.look, dx = s.at[0] - lx, dz = s.at[1] - lz, n = hypot(dx, dz) || 1, t = tan(this.fov * PI / 360), need = max((s.h ?? 2) / 2 / t, (s.w ?? 3) / 2 / (t * this.cam.aspect)) * 1.12, d = id === 'desk' || id === 'start' || s.w === 1 && s.h === 1 ? n : max(1.6, min(id === 'people' ? n : 12.4, need)); const x = lx + dx / n * d, z = lz + dz / n * d; const eye = s.eye ? s.eye : id === 'start' ? 2.1 : id === 'desk' ? 1.5 : id === 'people' ? 1.75 : max(1.62, ly); this.glide(x, z, atan2(dx, dz), id === 'start' ? -.02 : atan2(ly - eye, d), eye); }
  show(v: 'walk' | 'over'): void { if(this.tower)this.visit(); if (this.view === v) return; this.view = v; this.walk = null; this.ring.visible = false; const o = v === 'over'; for (const q of this.roofs) q.visible = !o; this.city.visible = !o; this.reveal(true); this.mirror.visible = !o && !this.post; this.noDust(!o); this.me.g.visible = o; if (o) { if (this.held) document.exitPointerLock(); this.up = this.air = 0; this.overAt = { x: this.pos.x, z: this.pos.z, d: this.cam.aspect < 1 ? 40 : 30, a: -.35 }; this.me.g.position.set(this.pos.x, 0, this.pos.z); this.me.g.rotation.y = this.me.face = this.yaw + PI; } this.setHot(null); this.h.view(v); }
  save(): { x: number; z: number; yaw: number; pitch: number } { return { x: this.pos.x, z: this.pos.z, yaw: this.yaw, pitch: this.pitch }; }
  load(s: ReturnType<World['save']>): void { this.pos.set(s.x, 1.62, s.z); this.yaw = s.yaw; this.pitch = s.pitch; }
  /** The bell: strokes and sparks, a ring of light that runs through the room, and traders who cheer when it reaches them. */
  ringBell(): void { const at: [number, number, number] = [-5.6, 1.5, -8.2]; this.swing = max(3, this.sound.ring(at)); for (const p of this.people) this.cheer.push([p, clock.value + .15 + hypot(p.g.position.x - at[0], p.g.position.z - at[2]) / 9]); if (this.calm) return; this.waveAt = clock.value; U.wave.value.set(at[0], at[2], 0, 1); this.sparks.hit(); this.dip = .5; this.paper.burst([[at[0], 2, at[2] + .2], ...this.people.map((p): [number, number, number] => [p.g.position.x, 1.5 + p.seat, p.g.position.z])], [this.ink.up, this.ink.accent, '#ffb51a', '#f4f1e6', '#f4f1e6'], this.seats.map(([x, z]) => [x - 1, z - .6, x + 1, z + .6])); }
  noDust(v: boolean): void { this.scene.traverse(o => { if (o instanceof T.Points && o.parent === this.scene) o.visible = v; }); }
  /** Where something in the room is on the screen, in pixels. Null when it is behind you. */
  spot(x: number, y: number, z: number): [number, number, number] | null { const v = new T.Vector3(x, y, z), d = v.distanceTo(this.cam.position); v.project(this.cam); return v.z > 1 || abs(v.x) > 1.15 || abs(v.y) > 1.15 ? null : [(v.x + 1) / 2 * this.cv.clientWidth, (1 - v.y) / 2 * this.cv.clientHeight, d]; }
  toward(p: Person): void { p.turn = this.view === 'over' ? null : atan2(this.pos.x - p.g.position.x, this.pos.z - p.g.position.z); }
  get where(): { x: number; z: number } { return this.pos; }
  run = (now: number): void => {
    if (!this.on) return; this.frame = requestAnimationFrame(this.run); if (document.hidden) return; this.n++; if (this.paused && this.n % 6) return; const raw = this.last ? (now - this.last) / 1000 : .016, dt = max(0, min(.1, raw)), t = now / 1000; this.last = now;
    // A slow device gets fewer pixels instead of fewer pictures.
    if (!this.paused && raw < .25) { this.slow = this.slow * .96 + raw * .04; this.times[this.n % 60] = raw; if (this.n % 60 === 0 && this.n > 60) this.adapt([...this.times].sort((a, b) => a - b)[30]!); }
    if (this.view === 'walk') {
      const K = (a: string, b = a): number => this.keys.has(a) || this.keys.has(b) ? 1 : 0, thumb = !!(this.stick[0] || this.stick[1]), f = K('w', 'arrowup') - K('s', 'arrowdown') - this.stick[1], s = K('d') - K('a') + this.stick[0]; this.yaw -= (K('arrowright') - K('arrowleft')) * 2.2 * dt;
      if (this.n % 3 === 0) { if (this.held || this.byKeys) this.point(new T.Vector2(0, 0), this.held ? 99 : 7); else if (this.over) { this.point(this.over); this.over = null; } } if (f || s) { if(this.play.mode==='Tour')this.play.start('Walk'); this.game='';this.fly = null; this.walk = null; this.ring.visible = false; }
      if (this.fly) { const m = this.fly; m.t = min(1, m.t + dt / m.d); const e = m.t < .5 ? 4 * m.t ** 3 : 1 - (-2 * m.t + 2) ** 3 / 2; this.pos.lerpVectors(m.p0, m.p, e); this.yaw = m.q0[0] + (m.q[0] - m.q0[0]) * e; this.pitch = m.q0[1] + (m.q[1] - m.q0[1]) * e; if (m.t >= 1) this.fly = null; }
      const n = max(1, hypot(f, s)), run = this.keys.has('shift'), sp = (thumb ? 5.4 : run ? 7.4 : 4.5) * (this.fast > 0 ? 1.5 : 1); this.fast = max(0, this.fast - dt); let vx = (-sin(this.yaw) * f + cos(this.yaw) * s) / n * sp, vz = (-cos(this.yaw) * f - sin(this.yaw) * s) / n * sp;
      if (this.walk) { const dx = this.walk.x - this.pos.x, dz = this.walk.y - this.pos.z, d = hypot(dx, dz); if (d < .15 || this.stuck > .5) { this.walk = null; this.ring.visible = false; } else { vx = dx / d * min(4.5, d * 5); vz = dz / d * min(4.5, d * 5); } }
      // Up to speed within a tenth of a second and stopped just as fast, whatever the frame rate.
      const k = 1 - Math.exp(-dt * 20),ride=this.play.mode;
      if((ride==='RC car'||ride==='Cleaner'||ride==='Chair race')&&!this.walk&&!this.fly){
        const next=drive(ride,this.vel.x,this.vel.y,this.yaw,f,s,dt*this.rate);
        this.yaw=next.angle;this.vel.set(next.x,next.z);
      }else{this.vel.x += (vx - this.vel.x) * k; this.vel.y += (vz - this.vel.y) * k;} const v = this.vel.length(); if (v > .3 && !this.fly) this.rise = 1.62; this.eye += (this.rise - this.eye) * (this.calm ? 1 : 1 - Math.exp(-dt * 6)); if (this.up || this.air) { this.air += this.up * dt; this.up -= 11 * this.floaty * dt; if (this.air <= 0) { this.dip = min(.5, -this.up * .1); this.air = this.up = 0; this.foot(true); } }
      if (v > .02) { const ox = this.pos.x, oz = this.pos.z, q = Math.ceil(v * dt / .15); for (let i = 0; i < q; i++) this.move(this.vel.x * dt / q, this.vel.y * dt / q); const went = hypot(this.pos.x - ox, this.pos.z - oz);
      if(this.play.rig.children.length&&v>1&&went<v*dt*.3){this.vel.multiplyScalar(-.31);this.sound.fx('thud',[ox,.1,oz],.5);this.shake=this.calm?0:.014;} this.stuck = went < v * dt * .25 ? this.stuck + dt : 0; if (!this.air) this.bob += went; if (this.bob - this.step > 1.9) { this.step = this.bob; this.foot(false); } }
      this.wide += ((run && v > 5 && !this.calm ? 6 : 0) - this.wide) * (1 - Math.exp(-dt * 8)); if (abs(this.cam.fov - this.fov - this.wide) > .02) { this.cam.fov = this.fov + this.wide; this.cam.updateProjectionMatrix(); }
      this.cam.position.set(this.pos.x, this.eye + this.air + (this.calm ? 0 : sin(this.bob * 3.3) * .012 * min(1, v / 3) - this.dip * .16), this.pos.z); this.lean += ((this.calm ? 0 : -s * min(1, v / 4) * .008) - this.lean) * k * .5; this.cam.rotation.set(this.pitch, this.yaw, this.lean); if (this.shake > .001 && !this.calm) { this.cam.rotation.x += (Math.random() - .5) * this.shake; this.cam.rotation.y += (Math.random() - .5) * this.shake; } this.shake *= Math.exp(-dt * 5); this.dip *= Math.exp(-dt * 7); this.sound.hear(this.pos.x, this.eye, this.pos.z, this.yaw, this.pitch);
    } else { const o = this.overAt, a = o.a, e = 1.02; this.cam.position.set(o.x + sin(a) * cos(e) * o.d, sin(e) * o.d, o.z + cos(a) * cos(e) * o.d); this.cam.lookAt(o.x, 0, o.z); this.me.update(t, dt, this.calm); }
    if(this.tower){this.projectTV.forEach(f=>f());this.tower.updates.forEach(f=>f(t));this.r.render(this.tower.scene,this.cam);return;}
    if (this.ring.visible) this.ring.scale.setScalar(1 + .12 * sin(t * 6)); for (const p of this.people) p.update(clock.value, dt * this.rate, this.calm); if (!this.calm) { this.screens.band!.t.offset.x = (t * .012) % 1;  }
    this.swing = max(0, this.swing - dt); this.bell.rotation.z = sin(t * 9) * .3 * min(1, this.swing * .7);
    const sd = dt * this.rate; if (!this.paused) clock.value += sd; this.holo.update(this.calm); this.plate.rotation.y = atan2(this.cam.position.x - this.plate.position.x, this.cam.position.z - this.plate.position.z); if (this.blink) this.blink.opacity = .25 + .75 * max(0, sin(t * 2.4)) ** 2; if (this.paper.age > 34) this.paper.o.visible = false;
    if (this.cheer.length) this.cheer = this.cheer.filter(([p, at]) => { if (clock.value < at) return true; p.joy = 2.6 + Math.random(); if (Math.random() > .4) this.sound.talk([p.g.position.x, 1.3, p.g.position.z], p.name, 3, .5); return false; });
    { const q = clock.value - this.waveAt, w = U.wave.value; w.z = q * 9; w.w = q > 4 ? 0 : Math.exp(-q * .75); if (this.post) this.post.kick = this.calm ? 0 : max(0, 1 - q * 2.2); }
    this.sound.live(this.people.filter(p => p.seat).map(p => ({ name: p.name, p: [p.g.position.x, 1.3, p.g.position.z] as [number, number, number], sleeps: p.look.x === 'zzz' })));
    this.play.tick(this.paused?0:sd,t);this.reveal(); for (const f of this.every) f(this.paused ? 0 : dt * this.rate, clock.value); this.tick(dt); for (const project of this.projectTV.values()) project(); if (this.post) { this.cam.updateMatrixWorld(); this.post.render(this.scene, this.cam, this.dull(), this.view === 'walk' && ['hall', 'street', 'vault'].some(r => this.zones[r as RoomId].visible)); } else this.r.render(this.scene, this.cam);this.play.capture();
  };
  /** What the shiny floor leaves out: rooms you are not in and people too far away to show up in it. */
  dull(): T.Object3D[] { const { x, z } = this.pos; return [...this.noMirror, ...ROOMS.filter(r => r.id !== this.here).map(r => this.zones[r.id]), ...this.people.filter(p => hypot(p.g.position.x - x, p.g.position.z - z) > 8).map(p => p.g)]; }
  /** Draws only the rooms that can be seen from this one, and moves the shadows along. */
  reveal(force = false): void { const o = this.view === 'over', now = performance.now(), at = roomAt(this.pos.x, this.pos.z) ?? this.here; if (at !== this.here || force) { this.here = at; this.sound.room = roomOf(at).echo; }
    if (force || this.n % 5 === 0) { for (const r of this.eyes.from(this.pos.x, this.pos.z)) this.seenAt.set(r, now); let more = force; for (const r of ROOMS) { const v = r.id === at || now - (this.seenAt.get(r.id) ?? -9e9) < 900; if (v !== this.seen.has(r.id)) { more ||= v; if (v) this.seen.add(r.id); else this.seen.delete(r.id); } this.zones[r.id].visible = o || v; } this.city.visible = !o && (['hall', 'lounge', 'office'] as RoomId[]).some(r => this.seen.has(r)); if (more) force = true; }
    const c = o ? this.overAt : this.pos, x = Math.round(c.x / 5) * 5, z = Math.round(c.z / 5) * 5; if (force || x !== this.shaded.x || z !== this.shaded.y) { this.shaded.set(x, z); this.sun.position.set(x + 3.5, 11, z + 5); this.sun.target.position.set(x, 0, z); this.r.shadowMap.needsUpdate = true; } for (const p of this.people) { const r = roomAt(p.g.position.x, p.g.position.z) ?? at; p.g.visible = !p.away && (o || this.seen.has(r) && (r === at || hypot(p.g.position.x - c.x, p.g.position.z - c.z) < 24)); } }
  dispose(): void { this.tower?.dispose(); this.on = false; this.sound.dispose(); this.post?.dispose(); if (this.held) document.exitPointerLock(); cancelAnimationFrame(this.frame); for (const f of this.off) f(); this.scene.traverse(o => { if (o instanceof T.Mesh) { if (!o.userData.person) o.geometry.dispose(); } }); for (const s of Object.values(this.screens)) s.t.dispose(); this.scene.environment?.dispose(); this.r.dispose(); }
}
