import * as T from 'three';
import type { Station,World } from './world.ts';
import { Pool, wheel, wheelColor, wheelReturn, bowlingScore } from './league.ts';
import { keep, floorSave, record } from './save.ts';

export const games = [
  ['pool','Billiards',18,-14.5],['roulette','Roulette',23.5,-14.5],['ping','Table tennis',28.5,-14.5],
  ['foos','Table football',34,-14.5],['bowling','Bowling',39,-11],
] as const;
export const clubStations: Station[] = games.map(([id,l,x,z])=>({id,l,bar:true,at:[x,z+1.6],look:[x,.88,z],w:1,h:1}));
export function clubView(w:World,id:string){
  const game=games.find(g=>g[0]===id); if(!game)return false;
  const [,,x,z]=game;
  if(id==='bowling'){ w.glide(x,z+1.5,0,-.34,2.1);return true; }
  const eye=Math.min(4.7,Math.max(3.12,.88+(id==='pool'?1.83:1.55)/Math.tan(w.cam.fov*Math.PI/360)/w.cam.aspect));
  w.glide(x,z+1.18,0,-Math.atan2(eye-.9,1.18),eye);return true;
}
export interface GamePanel { title:string; state:()=>string; buttons:[string,()=>void][] }
export function buildClub(w:World){
  const {group,soft,rod,box,plane}=w.kit, zone=w.zones.desks;
  const create=(g:T.BufferGeometry,c:string,x:number,y:number,z:number)=>{
    const o=new T.Mesh(g,new T.MeshStandardMaterial({color:c,roughness:.36,metalness:.15}));
    o.position.set(x,y,z);zone.add(o);return o;
  };
  const hit=(id:string,x:number,z:number,width:number,depth:number,y:number,tap:(x:number,z:number)=>void)=>{
    const p=plane(width,depth,new T.MeshBasicMaterial({visible:false}),x,y,z,0,zone);p.rotation.x=-Math.PI/2;
    w.hits.push({o:p,l:()=>w.game===id?'Play':'Join '+games.find(g=>g[0]===id)![1],run:uv=>{
      if(w.game!==id){w.go(id);return;} if(uv)tap((uv.x-.5)*width,(.5-uv.y)*depth);
    }});
  };
  const table=(x:number,z:number,width:number,depth:number)=>{
    soft('wood',width+.18,.21,depth+.18,x,.75,z,0,.06);
    for(const a of [-1,1])for(const b of [-1,1])rod('metal',.065,.09,.7,x+a*(width/2-.16),.35,z+b*(depth/2-.16),12);
    w.solid.push([x-width/2,z-depth/2,x+width/2,z+depth/2,.9]);
  };
  const fx=(x:number,z:number)=>w.sound.fx('chip',[x,1,z],.55);
  group('desks',()=>{
    for(const [id,title,x,z] of games){
      const label=document.createElement('canvas');label.width=768;label.height=106;
      const ctx=label.getContext('2d')!;ctx.fillStyle='#0a1119';ctx.fillRect(0,0,768,106);
      ctx.fillStyle='#e2c697';ctx.font='600 55px system-ui';ctx.textAlign='center';ctx.fillText(title,384,74);
      const map=new T.CanvasTexture(label);map.colorSpace=T.SRGBColorSpace;
      plane(2.8,.39,new T.MeshBasicMaterial({map}),x,3.8,z-1.6,0,zone);
      w.off.push(()=>map.dispose());
      for(const s of [-1,1])rod('metal',.012,.012,1,x+s,4.5,z-1.6,8);
      if(id==='pool'){
        const pool=new Pool();
        table(x,z,2.96,1.52);box('felt',2.92,.025,1.47,x,.866,z);
        for(const s of [-1,1]){
          soft('leather',3.04,.11,.08,x,.9,z+s*.766);
          soft('leather',.08,.11,1.55,x+s*1.49,.9,z);
          for(const d of [-1,0,1])rod('black',.086,.086,.016,x+1.43*d,.951,z+.716*s,28);
        }
        const balls=Array.from({length:16},(_,i)=>{
          const c=document.createElement('canvas');c.width=256;c.height=128;
          const g=c.getContext('2d')!;g.fillStyle='#fff4d8';g.fillRect(0,0,256,128);
          if(i){
            g.fillStyle=['#12151c','#e7b53c','#285cb0','#b83931','#6d399e','#d36a22','#128261','#93243e'][i%8]!;
            g.fillRect(0,i>8?36:0,256,i>8?56:128);
            for(const a of [64,192]){g.fillStyle='#fff';g.beginPath();g.arc(a,64,21,0,7);g.fill();g.fillStyle='#111';g.font='bold 27px system-ui';g.textAlign='center';g.fillText(String(i),a,74);}
          }
          const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;w.off.push(()=>map.dispose());
          const o=create(new T.SphereGeometry(.048,22,15),'white',x,.929,z);o.material.map=map;o.rotation.x=-1.24;return o;
        });
        const sync=()=>{for(const o of balls)o.visible=false;for(const b of pool.balls){const o=balls[b.id]!;o.visible=!b.sunk;o.position.set(x+b.x,.929,z+b.z);}};
        const rack=(n:8|9)=>{pool.rack(n);sync();};sync();
        hit(id,x,z,2.94,1.5,.932,(a,b)=>{if(!pool.moving&&!pool.finished){pool.shoot(a,b);fx(x,z);}});
        w.every.push(dt=>{if(!pool.moving)return;if(pool.step(dt))fx(x,z);sync();});
        w.panels[id]={title,state:()=>pool.assignment+' · '+pool.message+' · '+pool.power+'× · '+['Left','Centre','Right'][1+pool.spin],buttons:[
          ['Solo / pair',()=>{pool.paired=!pool.paired;rack(pool.mode);}],['8-ball',()=>rack(8)],['9-ball',()=>rack(9)],['Power',()=>pool.power=pool.power%4+1],['Spin',()=>pool.spin=pool.spin===1?-1:pool.spin+1]]};
        w.clubResets.push(()=>rack(pool.mode));
      }else if(id==='roulette'){
        table(x,z,2.1,1.65);
        const ring=new T.Group();ring.position.set(x,.885,z);zone.add(ring);
        const track=create(new T.TorusGeometry(.736,.052,12,72),'#b68c49',x,.92,z);track.rotation.x=-Math.PI/2;
        const c=document.createElement('canvas');c.width=c.height=1024;const g=c.getContext('2d')!;g.translate(512,512);
        const turn=2*Math.PI/37;
        wheel.forEach((v,i)=>{g.fillStyle=i===0?'#006440':i%2?'#b5282d':'#111620';g.beginPath();g.moveTo(0,0);g.arc(0,0,512,-Math.PI/2-turn/2,-Math.PI/2+turn/2);g.fill();g.fillStyle='white';g.font='bold 42px system-ui';g.textAlign='center';g.fillText(String(v),0,-386);g.rotate(turn);});
        const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;w.off.push(()=>map.dispose());
        const face=new T.Mesh(new T.CircleGeometry(.73,120),new T.MeshBasicMaterial({map}));face.rotation.x=-Math.PI/2;ring.add(face);
        rod('wood',.11,.41,.13,x,.95,z,48);rod('brass',.04,.055,.18,x,1.09,z,28);
        const bead=create(new T.SphereGeometry(.031),'#fff5ce',x,.928,z-.65);
        let timer=0,choice='Red',pick=0,result='Choose a colour',stake=25;
        const spin=()=>{ if(timer)return;if(floorSave().cash<stake){result='Not enough chips';return;}
          keep(s=>s.cash-=stake);timer=4;pick=Math.floor(Math.random()*37);result='Spinning…';fx(x,z);};
        hit(id,x,z,2,1.65,1,spin);
        w.every.push(dt=>{if(!timer)return;timer=Math.max(0,timer-dt);const f=timer/4;
          ring.rotation.y=pick*turn*(1-f**3)+Math.PI*6*(1-f**3);
          bead.position.set(x+Math.sin(f*f*38)*.65,.93,z-Math.cos(f*f*38)*.65);
          if(!timer){const payout=wheelReturn(pick,choice,stake);keep(s=>s.cash+=payout);
            result=wheel[pick]+' '+wheelColor(pick)+(payout?' · +'+(payout-stake):' · −'+stake);fx(x,z);}
        });
        w.panels[id]={title,state:()=>result+' · '+choice+' '+stake+' / '+floorSave().cash,buttons:[
          ...['Red','Black','Green'].map((a):[string,()=>void]=>[a,()=>{if(!timer)choice=a;}]),['Stake',()=>{if(!timer)stake=stake===100?25:stake*2;}],['Spin',spin]]};
      }else if(id==='bowling'){
        box('wood',2.45,.12,10,x,.06,z-4.9);
        for(const a of [-1,1])box('dark',.16,.22,10,x+a*1.25,.11,z-4.9);
        const pins=Array.from({length:10},(_,i)=>{
          const row=Math.floor((Math.sqrt(1+8*i)-1)/2),col=i-row*(row+1)/2;
          const p=create(new T.LatheGeometry([[0,0],[.054,0],[.082,.13],[.034,.27],[.054,.36],[.036,.397],[0,.41]].map(([r,y])=>new T.Vector2(r,y)),18),'#fffae8',x+(col-row/2)*.34,.12,z-8.3-row*.32);
          const band=new T.Mesh(new T.CylinderGeometry(.041,.041,.032),new T.MeshBasicMaterial({color:'#c13535'}));band.position.y=.27;p.add(band);return p;
        });
        const b=create(new T.SphereGeometry(.14,28,18),'#654eaa',x,.26,z-.2);
        let dx=0,rolling=false,rolls:number[]=[],frame=1,remaining=10,second=false,over=false;
        const reset=()=>{remaining=10;pins.forEach(p=>{p.rotation.x=0;p.visible=true;});};
        const fresh=()=>{rolls=[];frame=1;second=over=rolling=false;reset();b.position.set(x,.26,z-.2);};
        const roll=(aim:number)=>{if(rolling||over)return;rolling=true;dx=aim;fx(x,z);};
        hit(id,x,z-4.9,2.44,10,.14,a=>roll(a));
        w.every.push(dt=>{
          if(!rolling)return;
          b.position.z-=dt*5.5;b.position.x=x+dx*(z-b.position.z)/8.6;b.rotation.x-=dt*30;
          for(const p of pins)if(p.visible && !p.rotation.x && (p.position.distanceTo(b.position)<.36 || pins.some(q=>q.visible && q.rotation.x<0 && q.position.z>p.position.z && q.position.distanceTo(p.position)<.39 && Math.abs(p.position.x-x-dx)<.72))){p.rotation.x=-1.46;fx(x,z);}
          if(b.position.z>z-10)return;
          rolling=false;b.position.set(x,.26,z-.2);
          const count=pins.filter(p=>p.visible&&p.rotation.x!==0).length;
          pins.forEach(p=>{if(p.rotation.x)p.visible=false;});rolls.push(count);remaining-=count;
          if(frame<10){if(second||!remaining){frame++;reset();second=false;}else second=true;}
          else {
            let at=0;for(let i=0;i<9;i++)at+=rolls[at]===10?1:2;
            const tenth=rolls.slice(at);over=tenth.length===3||(tenth.length===2&&tenth[0]!+tenth[1]!<10);
            if(!remaining)reset();if(over)record('bowling',bowlingScore(rolls));
          }
        });
        w.panels[id]={title,state:()=> (over?'Final':'Frame '+frame)+' · '+bowlingScore(rolls)+' points · '+rolls.slice(-3).join(' / '),buttons:[['Left',()=>roll(-.35)],['Roll',()=>roll(.03)],['Right',()=>roll(.35)],['Reset',fresh]]};
        w.clubResets.push(fresh);
      }else{
        const ping=id==='ping';table(x,z,2.72,1.45);
        box(ping?'dark':'felt',2.72,.035,1.45,x,.87,z);
        box('white',.015,.01,1.45,x,.895,z);
        const b=create(new T.SphereGeometry(.045),'#fff6bd',x,1,z);
        const sides=[-1,1].map(side=>{
          const row=new T.Group();zone.add(row);row.position.set(x+side*1.16,1,z);
          if(ping){const p=create(new T.CylinderGeometry(.163,.163,.028,28),side===1?'#cc3442':'#343846',0,0,0);p.rotation.z=Math.PI/2;row.add(p);}
          else for(let j=-1;j<=1;j++){
            const p=create(new T.BoxGeometry(.09,.24,.1),side===1?'#e34236':'#3583cf',0,.024,j*.41);row.add(p);
          }
          return row;
        });
        if(ping)box('metal',.018,.15,1.52,x,.976,z);
        else for(const s of [-1,1])box('metal',.025,.025,2.05,x+s*1.16,1.07,z);
        let score=[0,0],v=0,d=0,level=1,doubles=false,local=false;
        const forwards=ping?[]:sides.map((row,i)=>{
          const copy=row.clone();copy.position.x=x+(i?1:-1)*.39;copy.visible=false;zone.add(copy);return copy;
        });
        const serve=()=>{if(v)return;if(Math.max(...score)>=7)score=[0,0];v=1.5;d=Math.random()-.5;b.position.set(x,1,z);};
        
        hit(id,x,z,2.75,1.5,.93,(at,u)=>{
          const team=at<0&&local?0:1;
          const row=doubles&&Math.abs(at)<.7?forwards[team]!:sides[team]!;
          row.position.z=z+Math.max(-.61,Math.min(.61,u));serve();
        });
        w.every.push(dt=>{
          if(!v || w.game!==id)return;
          const a=sides[0]!.position;
          if(doubles){
            const left=forwards[0]!,right=forwards[1]!;
            if(!local)left.position.z+=Math.max(-1,Math.min(1,(b.position.z-left.position.z)*6))*dt*(.4+.22*level);
            const player=(row:T.Group,up:string,down:string)=>row.position.z=z+Math.max(-.57,Math.min(.57,row.position.z-z+dt*1.6*(Number(w.keys.has(down))-Number(w.keys.has(up)))));
            if(local){player(sides[0]!,'r','f');player(left,'t','g');}
            player(right,'u','j');player(sides[1]!,'i','k');
          }
          if(!local)a.z+=Math.max(-1,Math.min(1,(b.position.z-a.z)*8))*dt*(.45+.35*level);
          const before=b.position.x;
          b.position.x+=v*dt;b.position.z+=d*dt;
          b.position.y=ping?.96+.29*Math.abs(Math.sin((b.position.x-x)*Math.PI/1.12+Math.PI/2)):.94;
          if(Math.abs(b.position.z-z)>.68)d=-Math.sign(b.position.z-z)*Math.abs(d);
          if(doubles){
            const row=forwards[v>0?1:0]!,line=row.position.x,offset=b.position.z-row.position.z;
            if((before-line)*(b.position.x-line)<=0&&row.children.some(c=>Math.abs(offset-c.position.z)<.11)){
              v=-Math.sign(v)*Math.min(4.6,Math.abs(v)+.15);d=offset*2;fx(x,z);
            }
          }
          if(Math.abs(b.position.x-x)>=1.08){
            const i=v>0?1:0,s=sides[i]!,offset=b.position.z-s.position.z;
            if(s.children.some(o=>o.visible&&Math.abs(offset-o.position.z)<(ping?.21:.12))){
              v=-Math.sign(v)*Math.min(4.6,Math.abs(v)+.16);b.position.x=x-Math.sign(v)*1.06;
              d=offset*3+(Math.random()-.5)*1.1;fx(x,z);
            }else{score[1-i]!++;v=0;b.position.set(x,1,z);}
          }
        });
        const reset=()=>{score=[0,0];v=0;b.position.set(x,1,z);};
        w.clubResets.push(reset);
        w.panels[id]={title,state:()=>score[1]+' – '+score[0]+(Math.max(...score)>=7?' · Game over':v?' · Tap to move':' · Serve')+(local?doubles?' · R/F T/G vs U/J I/K':' · Tap your half':' · Level '+level),buttons:[['Serve',serve],['Level',()=>level=level%3+1],['Reset',reset]]};
        w.panels[id]!.buttons.push(['CPU / local',()=>{local=!local;reset();}]);
        if(!ping)w.panels[id]!.buttons.push(['Singles / doubles',()=>{doubles=!doubles;for(const row of forwards)row.visible=doubles;reset();}]);
      }
    }
  });
}
