import * as T from 'three';
import type {World} from './world';
import {record,keep} from './save';
import {useState} from 'react';
const modes=['Walk','Drone','Miniature','RC car','Chair race','Cleaner','Floor is lava','Prop hunt','Hide and seek','Tour'] as const;
type Mode=typeof modes[number];
const skies=['Clear','Rain','Storm','Fog','Snow','Sprinklers'] as const;
type Sky=typeof skies[number];
const tour=['start','gallery','news','chess','desk','poker','bar','cinema','markets'];
const checkpoints=[[0,6],[5,6],[9,6],[9,1],[9,-5],[9,-8.5],[3,-8.5]] as const;
const {sin,cos,hypot}=Math;
export class Play {
 w:World;mode:Mode='Walk';sky:Sky='Clear';age=0;index=0;progress=0;
 trash=new T.Group();found=0;
 rig=new T.Group();marker=new T.Group();pool=new T.Group();snow:T.Points;flash=new T.PointLight(0xc9dcff,0,45);
 geo=new T.BoxGeometry(); mats=new Map<number,T.MeshStandardMaterial>();
 hidden?:T.Object3D; next=0;throwables:{o:T.Object3D;v:T.Vector3;age:number;plane:boolean}[]=[];
 lava:T.Mesh;shot=false;jet:T.Group;tree=new T.Group();blinds=new T.Group();
 box(g:T.Group,x:number,y:number,z:number,a:number,b:number,c:number,color:number){
 if(!this.mats.has(color))this.mats.set(color,new T.MeshStandardMaterial({color,roughness:.48,metalness:.25}));
 const o=new T.Mesh(this.geo,this.mats.get(color));o.position.set(x,y,z);o.scale.set(a,b,c);g.add(o);return o;}
 constructor(w:World){
 this.w=w;const s=w.scene;
 this.flash.position.set(-11,4,-6);
 const points=new Float32Array(1700*3);
 for(let i=0;i<points.length;i++)points[i]=Math.random();
 this.snow=new T.Points(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(points,3)),new T.PointsMaterial({color:0xe6faff,size:.044,transparent:true,opacity:.77,depthWrite:false}));
 this.snow.frustumCulled=false;this.snow.visible=false;
 this.lava=new T.Mesh(new T.PlaneGeometry(27.7,19.4),new T.MeshBasicMaterial({color:0xff4b0d,transparent:true,opacity:.68}));this.lava.rotation.x=-Math.PI/2;this.lava.position.set(0,.033,.25);this.lava.visible=false;
 const hoop=new T.Mesh(new T.TorusGeometry(.56,.06,8,36),new T.MeshBasicMaterial({color:0xf9cd58}));hoop.rotation.x=Math.PI/2;this.marker.add(hoop);this.marker.visible=false;
 this.jet=new T.Group();this.box(this.jet,0,0,0,.7,.66,6,0xe9ecf4);this.box(this.jet,0,0,0,7,.1,1.1,0x939aae);this.box(this.jet,0,.52,2.4,.15,1.21,.84,0xd73121);
 for(let i=0;i<24;i++)this.box(this.blinds,-13.84,.22+i*.2,.25,.12,.16,19.4,0x44332a).rotation.z=.34;
 this.blinds.visible=false;
 for(let i=0;i<4;i++){const o=new T.Mesh(new T.ConeGeometry(1.13-.19*i,1.75,16),new T.MeshStandardMaterial({color:0x155035}));o.position.y=1+.64*i;this.tree.add(o);}
 for(let i=0;i<50;i++){const r=1-i*.016;this.box(this.tree,cos(i*2.4)*r,.4+i*.06,sin(i*2.4)*r,.11,.11,.11,i%2?0xd31515:0xffdb63);}
 this.tree.position.set(-3,0,7.3);this.tree.visible=false;
 for(const [x,z] of checkpoints)for(let j=0;j<3;j++){
   const paper=this.box(this.trash,x+.3*cos(j*2),.015,z+.3*sin(j*2),.19,.014,.28,0xffedde);paper.rotation.y=j;
 }
 this.trash.visible=false;s.add(this.trash);
 s.add(this.rig,this.pool,this.marker,this.snow,this.flash,this.lava,this.jet,this.tree,this.blinds);
 w.clubResets.push(()=>{this.start('Walk');this.tree.visible=this.blinds.visible=false;this.weather('Clear');});
 }
 weather(s:Sky){this.sky=s;this.w.weather=s==='Rain'||s==='Storm';this.snow.visible=s==='Snow'||s==='Sprinklers';
 this.w.scene.fog=s==='Fog'?new T.FogExp2(0x788494,.048):null;this.flash.intensity=0;}
 start(m:Mode){
 const w=this.w;if(w.tower)w.visit();w.show('walk');w.fly=w.walk=null;w.game='';
 if(this.mode==='Drone'&&!w.free(w.pos.x,w.pos.z))w.pos.set(0,1.62,8);
 this.trash.visible=m==='Cleaner';this.found=0;for(const o of this.trash.children)o.visible=true;
 w.vel.set(0,0);
 this.mode=m;this.age=this.progress=this.index=0;this.next=0;this.rig.clear();this.marker.visible=false;this.lava.visible=m==='Floor is lava';
 if(this.hidden){const o=this.hidden;w.hits=w.hits.filter(h=>h.o!==o);o.removeFromParent();this.hidden=undefined;}
 w.pitch=0;w.rise=w.eye=1.62;
 if(m==='RC car'||m==='Cleaner'||m==='Chair race'){
 const chair=m==='Chair race',bot=m==='Cleaner',g=this.rig;
 this.box(g,0,chair?.46:.12,0,.47,chair?.1:.14,.52,bot?0xe8ecf1:chair?0x175752:0xc33819);
 this.box(g,0,chair?.73:.21,chair?.22:0,chair?.47:.36,chair?.59:.1,chair?.09:.26,0x172233);
 if(chair)this.box(g,0,.24,0,.08,.42,.08,0xb9b8b2);
 for(const a of [-1,1])for(const b of [-1,1])this.box(g,.22*a,.068,.19*b,.09,.13,.14,0x11151e);
 if(bot)this.box(g,0,.09,-.3,.52,.06,.12,0x5ba6b7);}
 if(['Chair race','Cleaner','Floor is lava'].includes(m)){w.pos.set(0,1.62,8);w.yaw=0;this.marker.visible=m!=='Cleaner';}
 if(m==='Hide and seek'||m==='Prop hunt'){
 const spots=[[-8,6],[7,6],[2.6,-8.6],[9,-8.7],[-9,-8.7]];const [x,z]=spots[Math.floor(Math.random()*spots.length)]!;
 const group=new T.Group();const o=this.hidden=this.box(group,x!,m==='Prop hunt'?.23:.74,z!,m==='Prop hunt'?.29:.46,m==='Prop hunt'?.46:1.48,.29,0xb8893e);
 if(m==='Hide and seek'){const face=this.box(group,0,0,0,.32,.32,.32,0xc79573);face.position.set(0,.59,0);face.scale.set(.72,.22,.93);o.add(face);}
 w.scene.add(o);w.hits.push({o,l:()=>'Found it',run:()=>{w.notice('Found in '+this.age.toFixed(1)+' s');this.start('Walk');}});}
 }
 throw(plane:boolean){
 const w=this.w,g=new T.Group();
 if(plane)for(const d of [-1,1]){const wing=this.box(g,.08*d,0,0,.17,.012,.39,0xf3ebe2);wing.rotation.y=d*-.4;wing.rotation.z=d*.18;}
 else this.box(g,0,0,0,.12,.12,.12,0xf1fbff).rotation.set(.3,.4,.6);
 w.cam.getWorldPosition(g.position);g.quaternion.copy(w.cam.quaternion);
 const v=w.cam.getWorldDirection(new T.Vector3());g.position.addScaledVector(v,.55);v.multiplyScalar(plane?6:11);v.y+=1;
 this.pool.add(g);this.throwables.push({o:g,v,age:0,plane});w.sound.fx('whoosh',[g.position.x,g.position.y,g.position.z]);}
 tick(dt:number,t:number){
 const w=this.w,p=w.pos,m=this.mode;
 this.jet.position.set(-40,10+sin(t*.2)*2,80-(t*4)%160);this.jet.visible=!w.calm;
 if(this.sky==='Storm'&&!w.calm){const power=t%13<.16?150:0;if(power&&!this.flash.intensity)w.sound.fx('boom',[-12,3,4],.27);this.flash.intensity=power;}
 if(this.snow.visible){const a=this.snow.geometry.attributes.position!;const spray=this.sky==='Sprinklers';
 for(let i=0;i<a.count;i++)a.setXYZ(i,spray?sin(i*4.8)*13:-17+sin(i+t)*1.6,5-((i*.713+t*(spray?4:.7))%5),spray?.25+sin(i*2.3)*9.6:-7+sin(i*2.3)*16);a.needsUpdate=true;}
 this.throwables=this.throwables.filter(({o,v,plane},i)=>{
 const b=this.throwables[i]!;b.age+=dt;v.y-=dt*(plane?.65:9.8);o.position.addScaledVector(v,dt);if(plane)o.rotateZ(dt*.5);
 const q=o.position;
 if(!plane){
   const struck=w.people.find(p=>!p.away&&Math.hypot(p.g.position.x-q.x,p.g.position.z-q.z)<.43&&q.y>0&&q.y<1.85);
   if(struck){struck.ice=2.2;w.sound.fx('freeze',[q.x,q.y,q.z]);w.notice('Snowball · '+struck.name);o.removeFromParent();return false;}
 }
 if(b.age>7||q.y<.06||!w.free(q.x,q.z)&&q.y<1.2||Math.abs(q.x)>41||Math.abs(q.z)>32){o.removeFromParent();w.sound.fx(plane?'thud':'splat',[q.x,q.y,q.z]);return false;}return true;});
 if(m==='Walk')return;
 if(w.view!=='walk'){this.start('Walk');w.show('over');return;}
 this.age+=dt;
 if(m==='Tour'){if(this.age>=this.next){this.next+=6;w.go(tour[this.index++%tour.length]!);}return;}
 if(m==='Drone'||m==='Miniature')w.cam.position.y=(m==='Drone'?3.76:.27)+w.air*.4;
 if(this.rig.children.length){this.rig.position.set(p.x,w.air,p.z);this.rig.rotation.y=w.yaw;
 w.cam.position.set(p.x+sin(w.yaw)*1.42,.97+w.air,p.z+cos(w.yaw)*1.42);w.cam.rotation.x=w.pitch-.36;}
 if(m==='Cleaner'){
   for(const o of this.trash.children)if(o.visible&&hypot(o.position.x-p.x,o.position.z-p.z)<.75){
     o.visible=false;this.found++;w.sound.fx('tick',[p.x,.1,p.z],.38);
     w.notice('Cleaned '+this.found+' / '+this.trash.children.length);
   }
   if(this.found===this.trash.children.length){keep(s=>s.cash+=100);this.start('Walk');w.notice('Floor clean · 100 chips');return;}
 }
 if(this.marker.visible){
 const [x,z]=checkpoints[this.index]!;this.marker.position.set(x,.12+sin(t*3)*.06,z);
 if(m==='Floor is lava'&&w.air<.03&&this.age>2&&hypot(x-p.x,z-p.z)>1.4){this.progress+=dt;if(this.progress>1.3){this.start(m);w.notice('Lava · jump between rings');return;}}
 else this.progress=0;
 if(hypot(x-p.x,z-p.z)<1.07){w.sound.fx('win',[x,.3,z],.45);
 if(++this.index===checkpoints.length){const secs=this.age.toFixed(1);record(m,Math.floor(100000/this.age));this.start('Walk');w.notice(m+' · '+secs+' s');}}}
 }
 capture(){if(!this.shot)return;this.shot=false;this.w.cv.toBlob(b=>{if(!b)return;const url=URL.createObjectURL(b),a=document.createElement('a');a.href=url;a.download='MOG-floor.png';a.click();setTimeout(()=>URL.revokeObjectURL(url),20000);});}
}
export function PlayMenu({play:a,close}:{play:Play;close:()=>void}){
 const [,update]=useState(0),w=a.w;
 const toggle=(o:T.Object3D)=>{o.visible=!o.visible;update(x=>x+1);};
 return <section className="floorpanel"><header>Play<button onClick={close}>Done</button></header>
 <small>Drive with W/S and A/D or the stick. Collect paper in Cleaner mode. Follow the rings in races. Find the gold object or figure on the main floor.</small>
 <div>{modes.map(m=><button key={m} aria-pressed={a.mode===m} onClick={()=>{a.start(m);close();}}>{m}</button>)}</div>
 <b>Weather and room</b><div>{skies.map(s=><button key={s} aria-pressed={a.sky===s} onClick={()=>{a.weather(s);update(x=>x+1);}}>{s}</button>)}
 <button aria-pressed={a.blinds.visible} onClick={()=>toggle(a.blinds)}>Blinds</button>
 <button aria-pressed={a.tree.visible} onClick={()=>{toggle(a.tree);if(a.tree.visible)w.people.forEach(p=>p.joy=6);}}>Christmas party</button></div>
 <b>Effects</b><div>{['Paper plane','Snowball'].map((l,i)=><button key={l} onClick={()=>{a.throw(!i);close();}}>{l}</button>)}
 {['Confetti','Money rain'].map((l,i)=><button key={l} onClick={()=>{w.paper.burst([[w.pos.x,4,w.pos.z]],i?['#417955','#98ba83']:['#f5bb33','#33aadd','#f85366'],[]);close();}}>{l}</button>)}
 <button onClick={()=>{a.shot=true;close();}}>Save 3D photo</button></div><small>Photos exclude live video. Disable a mode by choosing Walk.</small></section>;
}
