import * as T from 'three';
import { card, type Poker, type Card } from './games.ts';
import type { World } from './world.ts';

/** Use the same card drawing and chip amounts as the rules engine. Hidden cards
 * receive a back texture only until showdown, even from the overhead camera. */
export function dealTable(w:World,p:Poker){
  const scene=new T.Group();scene.position.set(-6.6,.781,5.3);w.zones.hall.add(scene);
  const pictures=new Map<number,T.CanvasTexture>(), edge=new T.MeshStandardMaterial({color:'#ddd5bf'});
  function picture(c:Card|null){
    const key=c??-1;let map=pictures.get(key);
    if(!map){
      const canvas=document.createElement('canvas');canvas.width=192;canvas.height=274;
      card(canvas.getContext('2d')!,w.ink,0,0,192,c);
      map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;pictures.set(key,map);
    }
    return map;
  }
  const decks=Array.from({length:13},()=>{
    const face=new T.MeshBasicMaterial({map:picture(null),toneMapped:false});
    const mesh=new T.Mesh(new T.BoxGeometry(1,.009,1),[edge,edge,face,edge,edge,edge]);
    scene.add(mesh);mesh.visible=false;
    return {face,mesh,to:new T.Vector3(),age:0};
  });
  const chip=new T.InstancedMesh(new T.CylinderGeometry(.047,.047,.012,28),new T.MeshStandardMaterial({roughness:.48}),48);
  chip.frustumCulled=false;chip.count=0;scene.add(chip);
  const winners=Array.from({length:4},(_,i)=>{
    const rim=new T.Mesh(new T.RingGeometry(.19,.202,48),new T.MeshBasicMaterial({color:'#ffdc80',side:T.DoubleSide}));
    rim.rotation.x=-Math.PI/2;rim.position.set([0,-.78,0,.78][i]!,.005,[.34,-.16,-.76,-.16][i]!);scene.add(rim);rim.visible=false;return rim;
  });
  const targets:{i:number;x:number;y:number;z:number}[]=[];let delay=1;
  let previous='',serial=0;
  const unit=2.16/1100;
  const display=(idx:number,x:number,y:number,width:number,v:Card|null)=>{
    const a=decks[idx]!;
    if(!a.mesh.visible||a.face.map!==picture(v)){
      a.age=-serial++*.055;a.mesh.visible=true;a.face.map=picture(v);
      a.to.set((x+width/2-550)*unit,.007,(y+width*.71-550)*unit);
      a.mesh.scale.set(width*unit,1,width*unit*1.42);
    }
  };
  w.every.push(dt=>{
    if(!scene.parent?.visible)return;
    const k=JSON.stringify([p.state,p.board,p.dealer,p.seats.map(s=>[s.out,s.c,s.round])]);
    if(previous!==k){
      previous=k;serial=0;
      if(p.state==='idle'){scene.visible=false;for(const a of decks)a.mesh.visible=false;return;}
      scene.visible=true;
      for(let i=p.board.length;i<5;i++)decks[i]!.mesh.visible=false;
      p.board.forEach((v,i)=>display(i,305+i*100,420,90,v));
      chip.count=0;targets.length=0;delay=0;
      winners.forEach((rim,i)=>{rim.visible=p.state==='show'&&p.win.includes(i);});

      p.seats.forEach((s,i)=>{
        const x=[550,150,550,950][i]!, y=[632,420,96,420][i]!;
        const up=i===0||p.state==='show'&&!s.out&&p.seats.filter(f=>!f.out).length>1;
        s.c.forEach((v,j)=>display(5+i*2+j,i?x-74+j*76:x-128+j*132,y,i?72:124,up?v:null));
        if(!s.c.length){decks[5+i*2]!.mesh.visible=false;decks[6+i*2]!.mesh.visible=false;}
        for(let n=0;n<Math.min(12,Math.ceil((p.state==='show'?s.put:s.round)/100));n++){
          const a=([348,221,380,879][i]!-550)*unit,b=([698,381,238,381][i]!-550)*unit;
          const winner=winners[p.win[i%Math.max(1,p.win.length)]??0]!.position;
          targets.push({i,x:p.state==='show'?winner.x+.18:a,y:n*.013+.006,z:p.state==='show'?winner.z+.075*i:b});
          chip.setColorAt(chip.count++,new T.Color(n%2?'#e4be83':'#ac2e32'));
        }
      });
      chip.instanceMatrix.needsUpdate=true;if(chip.instanceColor)chip.instanceColor.needsUpdate=true;
    }
    if(delay<1){
      delay=w.calm?1:Math.min(1,delay+dt*(p.fast?5:1.75));
      const f=T.MathUtils.smoothstep(delay,0,1);
      targets.forEach(({i,x,y,z},j)=>{
        const start=p.state==='show'?0:1;
        const u=[0,-.82,0,.82][i]!*start,v=[.56,0,-.8,0][i]!*start;
        chip.setMatrixAt(j,new T.Matrix4().makeTranslation(u+(x-u)*f,y+.08*Math.sin(f*Math.PI),v+(z-v)*f));
      });
      chip.instanceMatrix.needsUpdate=true;
    }
    for(const a of decks)if(a.mesh.visible&&a.age<.35){
      a.age=w.calm?.35:a.age+dt;
      const t=T.MathUtils.smoothstep(a.age,0,.35);
      a.mesh.position.copy(a.to).multiplyScalar(t);a.mesh.position.y=.008+.135*Math.sin(t*Math.PI);
      a.mesh.rotation.y=(1-t)*1.3;
    }
  });
  w.off.push(()=>{for(const t of pictures.values())t.dispose();for(const a of decks)a.face.dispose();edge.dispose();chip.dispose();chip.material.dispose();});
}
