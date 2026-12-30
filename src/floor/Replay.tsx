import {DepthDrill} from './DepthDrill';
import { useState,useEffect,useMemo } from 'react';
import { addDays,hhmm,NY,zoned,MIN } from '../core/time.ts';
import { loadBars } from '../lib/journal.ts';
import { bookOf,levelsOn } from '../lib/options.ts';
import type { Snap,Levels } from '../core/options.ts';
import type { Bar,Trade } from '../core/types.ts';
import { display } from '../core/importers.ts';
import { fromU } from '../core/money.ts';
import * as T from 'three';
import type { World } from './world.ts';
import { market } from './screens.ts';
import { say } from './ink.ts';

export interface Tape { id:string; bars:Bar[]; trades:Trade[] }
export const buckets=[1,2,3,5,10,15,20,30,45,60,90,120];
export function aggregate(b:Bar[],end:number,minutes:number){
  const result:Bar[]=[];
  for(const a of b){
    if(a.t+MIN>end)break;
    const t=Math.floor(a.t/(minutes*MIN))*minutes*MIN, last=result.at(-1);
    if(!last||last.t!==t)result.push({...a,t});
    else{last.h=Math.max(last.h,a.h);last.l=Math.min(last.l,a.l);last.c=a.c;last.v+=a.v;}
  }
  return result;
}
export function tapeFrame(w:World,tape:Tape[],at:number,blind:boolean){
  if(!tape.length){
    for(let i=0;i<12;i++)w.screens['m'+i]!.paint((g,width,height)=>market(g,width,height,w.ink,undefined,'Replay',[],'No stored candles'));
    return;
  }
  for(let i=0;i<12;i++){
    const row=tape[i%tape.length]!,period=buckets[Math.floor(i/tape.length)]!,bars=aggregate(row.bars,at,period);
    w.screens['m'+i]!.paint((g,width,height)=>{
      market(g,width,height,w.ink,undefined,(blind?'Blind replay':display(row.id))+' · '+period+'m',bars,'Waiting for the next bar');
      say(g,w.ink,hhmm(at,NY)+' NY',width-28,44,24,'#f3c574',600,'right');
      const s=bars.slice(-96);
      if(!s.length)return;
      say(g,w.ink,String(s.at(-1)!.c),width-28,84,24,'white',600,'right');
      if(blind)return;
      const hi=Math.max(...s.map(a=>a.h)),lo=Math.min(...s.map(a=>a.l));
      for(const trade of row.trades)for(const [ts,price,text] of [[trade.entry_ts,trade.avg_entry_u,trade.direction===1?'Buy':'Sell'],[trade.exit_ts,trade.avg_exit_u,'Exit']] as const){
        if(!ts||!price||ts>=at)continue;
        const idx=s.findIndex(a=>ts>=a.t&&ts<a.t+period*MIN);
        if(idx<0)continue;
        const u=width/800,x=28*u+(idx+.5)*(width-132*u)/s.length,y=112*u+(hi-fromU(price))/(hi-lo||1)*(height-152*u);
        g.fillStyle=text==='Exit'?'#ffcd72':'#83c8ff';g.beginPath();g.arc(x,y,at-ts<2*MIN?10:6,0,Math.PI*2);g.fill();
        say(g,w.ink,text,x,y-14,18,g.fillStyle,700,'center');
      }
    });
  }
}
function depth(w:World){
  const group=new T.Group();group.position.set(0,.82,-1.9);w.zones.hall.add(group);
  const geom=new T.BoxGeometry(.061,1,.04);
  const colors=[w.ink.up,w.ink.down].map(color=>new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.42}));
  const bars=colors.map((mat,i)=>Array.from({length:10},(_,k)=>{
    const o=new T.Mesh(geom,mat);o.position.set((i?1:-1)*(.055+k*.076),0,0);group.add(o);return o;
  }));
  return {draw:(snap?:Snap)=>{
    group.visible=!!snap;
    if(!snap)return;
    const max=Math.max(1,...snap[1].concat(snap[2]).map(a=>a[1]));
    bars.forEach((side,i)=>side.forEach((o,j)=>{o.scale.y=(snap[i===0?1:2][j]?.[1]??0)/max*.85;o.position.y=o.scale.y/2;}));
  },dispose:()=>{group.removeFromParent();geom.dispose();colors.forEach(m=>m.dispose());}};
}
export function Replay({w,trades,close}:{w:World;trades:Trade[];close:()=>void}){
  const days=useMemo(()=>Array.from(new Set(trades.map(t=>t.trading_date))),[trades]);
  const [day,pick]=useState(days[0]??''),[data,set]=useState<Tape[]>([]),[time,seek]=useState(0),[speed,rate]=useState(0),[note,sayNote]=useState(''),[blind,hide]=useState(false),[book,loadBook]=useState<Snap[]>([]),[levels,setLevels]=useState<Levels|null>(null);
  const [position,enter]=useState<{p:number;side:number}|null>(null),[capital,balance]=useState(10000);
  const [drill,train]=useState(false);
  const [view,change]=useState<'wall'|'book'|'cinema'>('wall');
  const start=Math.min(...data.map(t=>t.bars[0]!.t))+MIN,end=Math.max(...data.map(t=>t.bars.at(-1)!.t))+MIN;
  const last=data[0]?.bars.slice().reverse().find(b=>b.t+MIN<=time)?.c;
  const snap=book.slice().reverse().find(s=>s[0]<=time && time-s[0]<120000);
  useEffect(()=>{
    if(!day)return;
    let live=true;const daily=trades.filter(t=>t.trading_date===day),ids=Array.from(new Set(daily.map(t=>t.contract_id))).slice(0,12);
    const a=zoned(addDays(day,-1),'18:00',NY),b=zoned(day,'18:00',NY);
    train(false);sayNote('Loading stored candles…');set([]);rate(0);loadBook([]);setLevels(null);enter(null);balance(10000);
    void Promise.all(ids.map(async id=>({id,bars:await loadBars(id,a,b),trades:daily.filter(t=>t.contract_id===id)}))).then(list=>{
      if(!live)return;
      const usable=list.filter(t=>t.bars.length);
      if(!usable.length){sayNote('No stored candles for this session');return;}
      set(usable);sayNote('');seek(Math.min(...usable.map(t=>t.bars[0]!.t))+MIN);
    }).catch(()=>{if(live)sayNote('Cannot load this session');});
    return ()=>{live=false;};
  },[day,trades]);
  const current=data[0];
  useEffect(()=>{
    let live=true;loadBook([]);setLevels(null);
    if(!current)return;
    void levelsOn(current.id,day).then(r=>{if(live)setLevels(r);}).catch(()=>{});
    void Promise.all(current.trades.map(t=>bookOf(t.id))).then(r=>{if(live)loadBook(r.flatMap(a=>a??[]).sort((a,b)=>a[0]-b[0]));}).catch(()=>{});
    return ()=>{live=false;};
  },[current,day]);
  useEffect(()=>{
    if(!speed)return;
    const t=setInterval(()=>seek(v=>Math.min(end,v+MIN)),1000/speed);
    return ()=>clearInterval(t);
  },[speed,end]);
  useEffect(()=>{if(time>=end)rate(0);tapeFrame(w,data,time,blind);},[time,data,w,end,blind]);
  useEffect(()=>{
    const d=depth(w);
    const sync=()=>{d.draw(view==='book'?snap:undefined);if(view==='book')w.holo.g.visible=false;};
    sync();w.every.push(sync);
    return ()=>{w.every.splice(w.every.indexOf(sync),1);d.dispose();w.holo.g.visible=true;};
  },[view,w,snap]);
  useEffect(()=>{
    if(view!=='cinema')return;
    const old=w.screens.cinema!.t;
    const meshes:T.MeshBasicMaterial[]=[];
    w.zones.cinema.traverse(o=>{if(o instanceof T.Mesh&&o.material.map===old){meshes.push(o.material);o.material.map=w.screens.m0!.t;}});
    return ()=>meshes.forEach(m=>m.map=old);
  },[view,w]);
  const jump=(t:number)=>{rate(0);enter(null);balance(10000);seek(Math.min(end,Math.max(start,t)));};
  const net=position&&last?(last-position.p)*position.side:0;
  return <section className="replaycontrols" aria-label="Market replay">
    <div><b>Replay · NY</b><select aria-label="Session" value={day} onChange={e=>pick(e.target.value)}>{days.map(d=><option key={d}>{d}</option>)}</select>
      <button onClick={close}>Live floor</button></div>
    {!days.length?'No closed trades':note||!data.length?note:<>
      {drill?<><button onClick={()=>{train(false);change('wall');w.go('markets');}}>Exit drill</button>
      <DepthDrill key={day+data[0]!.id} book={book} seek={jump}/></>:<>
      <div><button onClick={()=>rate(speed?0:1)}>{speed?'Pause':'Play'}</button><button onClick={()=>rate(5)}>5×</button><button onClick={()=>seek(v=>Math.min(end,v+MIN))}>+1m</button>
      <b>{hhmm(time,NY)}</b><button aria-pressed={blind} onClick={()=>hide(!blind)}>Blind</button></div>
      <input aria-label="Replay time" type="range" min={start} max={end} step={MIN} value={time} onChange={e=>jump(+e.target.value)}/>
      <div><button onClick={()=>{change('wall');w.go('markets');}}>Wall</button>
      <button onClick={()=>{change('book');w.glide(0,.05,0,-.17,1.58);}}>Depth</button>
      <button onClick={()=>{jump(book[0]?.[0]??start);hide(true);train(true);change('book');w.glide(0,.05,0,-.17,1.58);}}>Depth drill</button>
      <button onClick={()=>{change('cinema');w.go('cinema');}}>Cinema</button>
      {!blind && <select aria-label="Jump to trade" value="" onChange={e=>{const [i,j]=e.target.value.split('/').map(Number);set([data[i!]!,...data.filter((_,k)=>k!==i)]);jump(data[i!]!.trades[j!]!.entry_ts-5*MIN);}}>
        <option value="" disabled>Trades</option>{data.flatMap((t,i)=>t.trades.map((a,j)=><option key={a.id} value={i+'/'+j}>{display(t.id)} {hhmm(a.entry_ts,NY)}</option>))}</select>}</div>
      {view==='book' && <p>{snap?'Bid '+snap[1][0]?.[0]+' · Ask '+snap[2][0]?.[0]:'No depth recorded at this time'}</p>}
      <p>Practice · 1 unit · {(capital+net).toFixed(2)} credits {position && (position.side>0?' · Long':' · Short')}</p>
      <div>{position?<button onClick={()=>{balance(v=>v+net);enter(null);}}>Close position</button>:['Long','Short'].map((l,i)=><button key={l} disabled={!last} onClick={()=>enter({side:i?-1:1,p:last!})}>{l}</button>)}
      <small>{blind?'Hidden':display(data[0]!.id)} · {last}</small></div>
      {levels&&!blind&&time>=end&&<svg viewBox="0 0 300 88" aria-label="Recorded options by strike">{levels.p.s.map(([strike,c,p],i)=>{
        const k=300/levels.p.s.length,scale=41/Math.max(1,...levels.p.s.flatMap(s=>s.slice(1).map(Math.abs)));
        return <g key={strike}><title>{strike+' · Calls '+c+' · Puts '+p}</title><rect x={i*k} y={43-Math.abs(c)*scale} width={k*.92} height={Math.abs(c)*scale} fill={w.ink.up}/><rect x={i*k} y={45} width={k*.92} height={Math.abs(p)*scale} fill={w.ink.down}/></g>;
      })}</svg>}
      {levels&&!blind&&time>=end&&<p>Daily options · Gamma flip {levels.p.flip??'—'} · Calls {levels.p.call??'—'} · Puts {levels.p.put??'—'}</p>}
    </>}</>}
  </section>;
}
