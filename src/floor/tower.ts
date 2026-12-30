import {swimClub} from './swim';
import * as T from 'three';
import type {World,Hit} from './world';
import {keep} from './save';
export const levels=['Garage','Reception','Café','Swimming pool','Gym & washroom','Gallery','Penthouse','Helipad'] as const;
export type Level=typeof levels[number];
const art=Object.values(import.meta.glob<string>('../art/land-*-s.webp',{eager:true,import:'default'}));
const brass=0xcb9b59, ebony=0x171b26,oak=0x774531,ivory=0xf5ebd7,teal=0x145057;
export class Tower {
 scene=new T.Scene();
 hits:Hit[]=[];
 blocks:number[][]=[];
 updates:((t:number)=>void)[]=[];
 textures=new Set<T.Texture>();
 target?:T.WebGLRenderTarget;
 w:World;level:Level;
 furniture=new Map<T.Object3D,{parts:T.Object3D[];block:number[];key:string}>();
 drag?:{parts:T.Object3D[];block:number[];key:string};
 begin(v:T.Vector2){this.w.ray.setFromCamera(v,this.w.cam);const picked=this.w.ray.intersectObjects(this.scene.children,false)[0];this.drag=picked?this.furniture.get(picked.object):undefined;}
 moveSeat(v:T.Vector2){
   if(!this.drag)return false;
   this.w.ray.setFromCamera(v,this.w.cam);
   const p=this.w.ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),-.45),new T.Vector3());
   if(p)this.place(this.drag,p.x,p.z);return true;
 }
 place(seat:NonNullable<Tower['drag']>,x:number,z:number){
   if(!Number.isFinite(x+z)||Math.abs(x)>8.9||z<-.15||z>5.1)return;
   if(this.blocks.some(b=>b!==seat.block&&x>b[0]!-.52&&x<b[2]!+.52&&z>b[1]!-.55&&z<b[3]!+.55))return;
   const a=seat.parts[0]!.position,dx=x-a.x,dz=z-a.z;
   seat.parts.forEach(o=>{o.position.x+=dx;o.position.z+=dz;});
   seat.block.forEach((value,i)=>seat.block[i]=value+(i%2?dz:dx));
 }
 end(){
   if(!this.drag)return;
   const p=this.drag.parts[0]!.position;
   try{localStorage.setItem(this.drag.key,JSON.stringify([p.x,p.z]));}catch{}
   this.drag=undefined;
 }
 constructor(w:World,level:Level){this.w=w;this.level=level;
 const s=this.scene, roof=level==='Helipad',garage=level==='Garage';
 s.background=new T.Color(0x101931);s.fog=new T.FogExp2(0x17243b,.013);
 s.environment=w.scene.environment;s.environmentIntensity=.45;
 s.add(new T.HemisphereLight(0xfff1de,0xabadce,1.3));
 const light=new T.DirectionalLight(0xffe6c6,1.4);light.position.set(-6,10,3);s.add(light);
 const geo=new T.BoxGeometry(),mats=new Map<number,T.Material>();
 const box=(x:number,y:number,z:number,a:number,b:number,c:number,color:number|T.Material,solid=false)=>{
 if(typeof color==='number'&&!mats.has(color))mats.set(color,new T.MeshStandardMaterial({color,roughness:.43,metalness:color===brass?.65:.08}));
 const m=new T.Mesh(geo,typeof color==='number'?mats.get(color)!:color);s.add(m);m.position.set(x,y,z);m.scale.set(a,b,c);
 if(solid)this.blocks.push([x-a/2-.24,z-c/2-.24,x+a/2+.24,z+c/2+.24]);return m;};
 const act=(o:T.Object3D,label:string,run:()=>void)=>this.hits.push({o,l:()=>label,run});
 const sign=(text:string,x:number,y:number,z:number,width:number)=>{
 const c=document.createElement('canvas');c.width=1024;c.height=144;const g=c.getContext('2d')!;g.fillStyle='#111828';g.fillRect(0,0,1024,144);g.fillStyle='#f7d8a3';g.font='500 74px Georgia';g.textAlign='center';g.fillText(text,512,96,956);
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;this.textures.add(map);
 return box(x,y,z,width,width*.14,.06,new T.MeshBasicMaterial({map}));};
 const glow=new T.MeshBasicMaterial({color:0xffe3af});
 if(level==='Swimming pool')this.updates.push(swimClub(w,s));else{
 box(0,-.105,0,20,.21,16,roof||garage?0x465269:0x483537);
 for(let i=-9;i<10;i++)box(i,.002,0,.014,.003,16,0x252229);
 }
 if(!roof){
 box(0,4.1,0,20,.2,16,ebony);box(0,2,8,20,4,.2,ebony);
 for(const x of [-9,-4,4,9])box(x,3.98,0,.086,.04,15,glow);
 for(const side of [-1,1]){for(let i=-8;i<=8;i+=2)box(side*10,2,i,.18,4,.12,brass);
 box(side*9.96,.42,0,.12,.84,16,ebony);}
 box(0,2,-8,20,4,.12,garage?0x3e4655:ebony);
 for(let i=-9;i<=9;i++)box(i,2,-7.91,.025,4,.04,brass);
 }else for(const side of [-1,1]){box(0,.92,side*8,20,.08,.08,brass);box(10*side,.92,0,.08,.08,16,brass);
 for(let i=-8;i<=8;i+=2){box(10*side,.46,i,.05,.92,.05,ebony);box(i,.46,side*8,.05,.92,.05,ebony);}}
 if(!garage){
 const city=new T.InstancedMesh(geo,new T.MeshStandardMaterial({color:0x1e2d48}),70),windows=new T.InstancedMesh(geo,glow,1400);
 for(let i=0;i<70;i++){const a=i*2.4,r=22+i%7*4,x=Math.sin(a)*r,z=Math.cos(a)*r,y=10*Math.sin(i*12.7);
 city.setMatrixAt(i,new T.Matrix4().makeScale(5,45,5).setPosition(x,y-22.5,z));
 for(let j=0;j<20;j++)windows.setMatrixAt(20*i+j,new T.Matrix4().makeScale(5.04,.16,5.04).setPosition(x,y-j*1.16-.6,z));}
 s.add(city,windows);}
 sign(level,0,3.17,-7.8,4.1);
 const lift=box(7,1.54,-7.6,2.4,3.08,.44,brass,true);box(7,1.5,-7.36,.032,3,.02,ebony);
 act(lift,'Lift',()=>w.openLift());act(sign('Lift',7,3.42,-7.5,2),'Lift',()=>w.openLift());
 const note=w.notice;
 const seat=(x:number,z:number)=>{
   const a=box(x,.45,z,1.12,.34,.89,teal,true);
   const parts=[a,box(x,.91,z+.4,1.12,.85,.18,teal),box(x,.2,z,.86,.4,.7,ebony)];
   const data={parts,block:this.blocks.at(-1)!,key:'mog.seat.'+level+'.'+x+'.'+z};
   try{const pos=JSON.parse(localStorage.getItem(data.key)??'null');if(Array.isArray(pos))this.place(data,+pos[0],+pos[1]);}catch{}
   for(const o of parts){this.furniture.set(o,data);act(o,'Sit · drag to move',()=>w.glide(a.position.x,a.position.z-.1,0,-.08,1.06));}
 };
 if(level==='Penthouse'||level==='Café'){
 for(const x of [-4,0,4]){box(x,.78,-1,3.4,.15,1.55,oak,true);box(x,.36,-1,1.9,.72,.72,ebony);for(const d of [-.8,.8])seat(x+d,.41);
 for(let j=0;j<3;j++)box(x+j*.6-.6,.89,-.6,.41,.035,.28,ivory);}
 if(level==='Penthouse'){const monitor=box(0,1.71,-7.74,5,2.44,.15,new T.MeshBasicMaterial({map:w.screens.m0!.t}));act(monitor,'Open the market wall',()=>w.go('markets'));}
 else{box(0,.57,-6,9,1.14,1.2,oak,true);for(const [i,l] of ['Espresso','Lunch','Water'].entries()){
 const x=(i-1)*2.6;const buy=()=>{keep(v=>{if(v.cash<10){note('Need 10 chips');return;}v.cash-=10;w.fast=30;note(l+' · speed boost for 30 s');});};
 act(sign(l+' · 10',x,1.92,-6,2.2),'Order '+l,buy);act(box(x,1.33,-5.7,.34,.38,.34,ivory),'Order '+l,buy);}}}
 if(level==='Gallery'){
 for(let i=0;i<5;i++){const x=-6.5+i*2.8;
 const map=new T.TextureLoader().load(art[i%art.length]!);map.colorSpace=T.SRGBColorSpace;this.textures.add(map);
 box(x,1.73,-7.66,2.63,1.86,.13,brass);const o=box(x,1.73,-7.57,2.5,1.74,.07,new T.MeshBasicMaterial({map}));act(o,'Study artwork',()=>w.glide(x,-5.48,0,.05));}
 for(const i of [-5,-4,4,5])seat(i*1.14,0);}
 if(garage){for(let i=-2;i<=2;i++){const x=i*3.4;box(x-1.6,.01,-3,.07,.02,6,ivory);
 const car=box(x,.61,-3,2,.75,4.4,[teal,oak,ivory,ebony,brass][i+2]!,true);box(x,1.17,-3,1.82,.58,2.6,0x0d1523);
 for(const d of [-1,1]){box(x+d*.66,.74,-.77,.57,.13,.04,glow);for(const f of [-1,1])box(x+d,.35,-3+f*1.4,.25,.7,.7,ebony);}
 act(car,'Horn',()=>w.sound.fx('horn',[x,.6,-3]));}}
 if(level==='Gym & washroom'){
 box(3,1.6,-4,.14,3.2,7,teal,true);sign('Washroom',5,2.5,-7.7,2.6);
 const tap=box(5,1,-6,2,.22,1,ivory,true);const water=box(5,1.27,-6,.05,.34,.05,0x87ceeb);water.visible=false;box(5,1.5,-6,.09,.1,.76,brass);act(tap,'Tap',()=>water.visible=!water.visible);
 for(const x of [-6,-3,0]){box(x,.32,-3,1,.62,2.8,teal,true);let start=-2,n=0;
 const bar=box(x,1.23,-3,2.3,.09,.09,brass);const weights=[-.99,.99].map(d=>box(x+d,1.23,-3,.22,.62,.62,ebony));
 const press=()=>{const t=performance.now()/1000;if(t-start<1)return;start=t;note('Bench press · '+ ++n+' reps');};
 for(const o of [bar,...weights])act(o,'Bench press',press);this.updates.push(t=>{for(const o of [bar,...weights])o.position.y=1.23+.6*Math.sin(Math.PI*Math.min(1,t-start));});}}
 if(level==='Reception'||level==='Gym & washroom'){
 const mirror=level!=='Reception',target=this.target=new T.WebGLRenderTarget(512,288),cam=new T.PerspectiveCamera(65,16/9,.1,90);
 const screen=box(mirror?5:0,1.82,-7.68,mirror?2:4,mirror?1.12:2.24,.1,new T.MeshBasicMaterial({map:target.texture}));
 let next=0,angle=0;if(!mirror){box(0,.58,-3,6,1.16,1.5,oak,true);sign('Security',0,.66,-2.21,2.4);act(screen,'Change security camera',()=>angle=1-angle);}
 this.updates.push(t=>{if(t<next)return;next=t+.25;
 if(mirror){cam.position.copy(w.pos);cam.position.z=-15.3-w.pos.z;cam.lookAt(5,1.82,-7.6);}
 else{cam.position.set(angle?7:-7,3.8,angle?-16:6);cam.lookAt(0,1,angle?4:-12);}
 screen.visible=false;w.r.setRenderTarget(target);w.r.render(mirror?s:w.scene,cam);w.r.setRenderTarget(null);screen.visible=true;});}
 if(roof){for(const x of [-1.1,1.1])box(x,.015,0,.42,.03,4,ivory);box(0,.015,0,2,.03,.43,ivory);
 const ring=new T.Mesh(new T.RingGeometry(3.2,3.45,64),glow);ring.rotation.x=-Math.PI/2;ring.position.y=.024;s.add(ring);
 const hull=box(-5,1.35,-3,2,1.66,3.8,teal,true);box(-5,1.5,-.98,1.8,.94,.33,ebony);box(-5,1.42,-6,.36,.38,3.1,teal);
 const rotor=box(-5,2.58,-3,7,.055,.21,ebony);box(-5,2.3,-3,.15,.6,.15,brass);let active=false;act(hull,'Rotor power',()=>active=!active);this.updates.push(t=>{if(active)rotor.rotation.y=t*13;});}
 }
 move(dx:number,dz:number){const p=this.w.pos;
 const free=(x:number,z:number)=>Math.abs(x)<9.6&&Math.abs(z)<7.5&&!this.blocks.some(([a,b,c,d])=>x>a!&&x<c!&&z>b!&&z<d!);
 const inside=!free(p.x,p.z);if(free(p.x+dx,p.z)||(inside&&Math.abs(p.x+dx)<9.6))p.x+=dx;if(free(p.x,p.z+dz)||(inside&&Math.abs(p.z+dz)<7.5))p.z+=dz;return true;}
 cast(ray:T.Raycaster){const x=ray.intersectObjects(this.scene.children,false)[0];if(!x)return null;
 const h=this.hits.find(v=>v.o===x.object)??{o:x.object,l:()=>'',run:()=>{}};
 return {h,p:x.point,uv:x.uv};}
 dispose(){this.target?.dispose();this.textures.forEach(t=>t.dispose());this.scene.traverse(o=>{if(o instanceof T.Mesh){o.geometry.dispose();o.material.dispose();if(o instanceof T.InstancedMesh)o.dispose();}});}
}
