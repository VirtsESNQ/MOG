import * as T from 'three';
import {record} from './save';
import type {World} from './world';

export function swimClub(w:World,s:T.Scene){
 const tile=new T.MeshStandardMaterial({color:0xb4d0d3,roughness:.27,metalness:.18});
 const brass=new T.MeshStandardMaterial({color:0xd9ad6a,roughness:.21,metalness:.72});
 const edge=new T.MeshBasicMaterial({color:0x9befff});
 const dark=new T.MeshStandardMaterial({color:0x163b4b});
 const geo=new T.BoxGeometry();
 function box(x:number,y:number,z:number,a:number,b:number,c:number,mat:T.Material){
  const o=new T.Mesh(geo,mat);o.position.set(x,y,z);o.scale.set(a,b,c);s.add(o);return o;
 }
 for(const d of [-1,1]){
  box(0,-.12,6*d,20,.24,4,tile);box(8*d,-.12,0,4,.24,8,tile);
  box(0,-.86,4*d,12,1.72,.09,dark);box(6*d,-.86,0,.09,1.72,8,dark);
  box(0,-.07,3.98*d,12,.06,.04,edge);box(5.98*d,-.07,0,.04,.06,8,edge);
  for(const z of [-2,0,2]){box(8*d,.25,z,2,.19,.95,dark);box(8.7*d,.54,z,.14,.8,.95,brass).rotation.z=d*-.42;}
  for(let i=0;i<3;i++){box(5.7*d,.08,2.3+i*.65,.05,.97,.05,brass);box(6.02*d,.56,2.3+i*.65,.69,.05,.05,brass);}
 }
 box(0,-1.8,0,12,.1,8,tile);
 const tiles=new T.InstancedMesh(geo,dark,82);let k=0;
 for(let i=-20;i<=20;i++){
  tiles.setMatrixAt(k++,new T.Matrix4().makeScale(.008,.01,8).setPosition(i*.3,-1.74,0));
  tiles.setMatrixAt(k++,new T.Matrix4().makeScale(12,.01,.008).setPosition(0,-1.74,i*.2));
 }
 s.add(tiles);
 const uni={t:{value:0},at:{value:new T.Vector2()}};
 const water=new T.Mesh(new T.PlaneGeometry(12,8,100,75),new T.ShaderMaterial({
  uniforms:uni,transparent:true,opacity:.8,depthWrite:false,side:T.DoubleSide,
  vertexShader:`uniform float t;uniform vec2 at;varying vec3 wp;
    void main(){vec3 p=position;float r=distance(p.xy,at);
      p.z=.018*sin(p.x*3.+t)*cos(p.y*4.-t)+.026*sin(r*11.-t*4.)*exp(-r*.64);
      wp=(modelMatrix*vec4(p,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}`,
  fragmentShader:`varying vec3 wp; uniform float t;
   void main(){vec3 n=normalize(cross(dFdx(wp),dFdy(wp)));vec3 v=normalize(cameraPosition-wp);
    vec3 r=reflect(-v,n);float f=pow(1.-abs(dot(n,v)),3.);
    vec2 p=wp.xz*4.+n.xz*3.;float glint=pow(max(0.,cos(p.x+t)*sin(p.y-t)),6.);
    float strip=smoothstep(.945,.999,cos(12.*r.x+2.*r.z));
    vec3 c=mix(vec3(.016,.32,.38),vec3(.31,.67,.85),f)+vec3(.14,.46,.54)*glint+vec3(.55,.53,.39)*strip;
    gl_FragColor=vec4(c,.69+.26*f);
    #include <colorspace_fragment>
   }`
 }));water.rotation.x=-Math.PI/2;water.position.y=-.14;s.add(water);
 const gate=box(-5.3,-.08,0,.14,.06,7.8,edge);
 let started:number|null=null;
 let wet=false,legs=0;
 return (t:number)=>{
  const p=w.pos,inside=Math.abs(p.x)<5.96&&Math.abs(p.z)<3.96;
  uni.t.value=w.calm?0:t;uni.at.value.set(p.x,-p.z);
  if(inside!==wet){
    w.sound.fx('splash',[p.x,0,p.z]);wet=inside;
    if(inside)w.notice('Swim to the light, then cross four lengths');
    else{started=null;legs=0;gate.position.x=-5.3;}
  }
  if(!inside)return;
  w.cam.position.y=.23+(w.calm?0:Math.sin(t*3)*.036)+w.air*.33;
  if(Math.abs(p.x-gate.position.x)<.58){
    gate.position.x*=-1;
    if(started===null){started=t;w.notice('Go · 4 lengths');return;}
    if(++legs<4){w.notice(legs+' / 4');return;}
    const secs=t-started;started=null;legs=0;
    w.notice(secs.toFixed(2)+' s'+(record('swim',Math.floor(100000/Math.max(1,secs)))?' · personal best':''));
    w.sound.fx('win',[p.x,.3,p.z]);
  }
 };
}
