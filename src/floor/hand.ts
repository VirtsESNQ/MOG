import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ToolId } from './toys.ts';
import { floorSave } from './save.ts';

type V = [number,number,number];
const vec = (p:V)=>new T.Vector3(...p);
export const suits = ['#192333','#483333','#1d3737','#373944'];
export const metals = ['#d3a657','#bcc4ce','#ad7259','#40454e'];

/** Model in grip space: fingers curl round the held object, wrist connects to a moving cuff. */
export function grip(id:ToolId) {
  const pinching=id==='cigar', glass=id==='whisky'||id==='coffee', long=id==='carbine'||id==='rifle'||id==='shotgun';
  const arm=new T.Group();arm.name='wrist';
  const skin=new T.MeshStandardMaterial({color:'#b77e61',roughness:.65,envMapIntensity:1.75});
  const cloth=new T.MeshStandardMaterial({color:suits[(floorSave().suit??0)%4],roughness:.83});
  cloth.name='tailoring';
  const cuff=new T.MeshStandardMaterial({color:'#dee1e2',roughness:.8});
  const gold=new T.MeshStandardMaterial({color:metals[floorSave().watch??0],metalness:.76,roughness:.24,envMapIntensity:3.8});
  gold.name='watch';
  const leather=new T.MeshStandardMaterial({color:'#211c1a',roughness:.56});
  const add=(g:T.BufferGeometry,m:T.Material)=>{const o=new T.Mesh(g,m);arm.add(o);return o;};
  const link=(a:V,b:V,r:number,r2=r)=>{
    const start=vec(a),end=vec(b),axis=end.clone().sub(start);
    const g=new T.CylinderGeometry(r2,r,axis.length(),16);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize()));
    return g.translate(...start.lerp(end,.5).toArray()).toNonIndexed();
  };
  const oval=(p:V,a:number,b=a,c=a)=>new T.SphereGeometry(1,16,10).scale(a,b,c).translate(...p).toNonIndexed();
  const parts=[oval([.045,-.012,.025],.025,.045,.052),oval([.037,-.007,.048],.028,.036,.038)];
  function finger(points:V[],r:number) {
    const start=parts.length;
    points.forEach((p,i)=>{
      const width=r*(1-i*.061);
      parts.push(oval(p,width));
      if(i)parts.push(link(points[i-1]!,p,width*1.065,width));
    });
    const bone=new T.Group();bone.name='digit'+arm.children.length;
    bone.position.copy(vec(points[0]!));arm.add(bone);
    const geometry=mergeGeometries(parts.splice(start))!;
    geometry.translate(-bone.position.x,-bone.position.y,-bone.position.z);
    bone.add(new T.Mesh(geometry,skin));
    const nail=new T.Mesh(new T.SphereGeometry(1,14,9),new T.MeshStandardMaterial({color:'#cd987c',roughness:.36}));
    nail.scale.set(.0025,r*.62,r*.76);nail.position.copy(vec(points.at(-1)!)).sub(bone.position);nail.position.x-=r*.88;bone.add(nail);
  }
  for(let i=0;i<4;i++){
    const y=.019-i*.019, radius=glass?.037:.021;
    const points:V[]=pinching&&i<2?
      [[.043,y,-.008],[.022,.023-i*.042,-.018],[0,.021-i*.041,-.021],[-.024,.018-i*.036,-.02]]:
      [[.045,y,-.006],[radius*.8,y,-radius-.006],[-.002,y,-radius-.011],[-radius-.004,y,-radius*.6],[-radius-.004,y,.003]];
    if(!glass && !pinching && !i)points.splice(2,3,[.007,.026,-.058],[-.002,.023,-.067]);
    finger(points,.0108-i*.0005);
  }
  finger([[.038,.002,.058],[.014,.012,.046],[-.009,.015,glass?.041:.026],[-.025,.011,glass?.029:.01]],.014);
  parts.push(link([.05,-.015,.045],[.1,-.059,.12],.033,.036));
  add(mergeGeometries(parts)!,skin);
  add(link([.097,-.056,.116],[.144,-.088,.167],.041,.046),cuff);
  add(link([.117,-.07,.142],[.32,-.25,.38],.051,.075),cloth);
  add(link([.076,-.038,.087],[.09,-.05,.105],.037,.038),leather);
  const bezel=add(new T.CylinderGeometry(.024,.024,.009,36),gold);bezel.position.set(.079,-.014,.116);bezel.rotation.x=.74;
  const dial=add(new T.CylinderGeometry(.021,.021,.002,36),leather);dial.position.copy(bezel.position);dial.rotation.copy(bezel.rotation);dial.translateY(.005);
  const ticks:T.BufferGeometry[]=[];
  for(let i=0;i<12;i++){
    const angle=i*Math.PI/6;
    ticks.push(new T.BoxGeometry(.001,.001,.004).translate(0,.002,.017).rotateY(angle));
  }
  for(const [length,angle] of [[.013,1.3],[.009,-1.1]] as const)ticks.push(new T.BoxGeometry(.0014,.001,length).translate(0,.002,length/2).rotateY(angle));
  const markers=add(mergeGeometries(ticks)!,gold);markers.position.copy(dial.position);markers.rotation.copy(dial.rotation);
  if(pinching){arm.position.set(.004,.001,.039);arm.rotation.y=-.48;}
  else if(glass)arm.position.set(.004,.002,0);
  else arm.position.set(0,-.061,long?.066:.072);
  return arm;
}
