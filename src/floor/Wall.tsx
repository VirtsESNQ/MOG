import { useState } from 'react';
import { MARKETS, SPANS, type Span, nameOf } from '../core/markets.ts';
import { suits, metals } from './hand.ts';
import { floorSave, keep } from './save.ts';
import type { World } from './world.ts';
import type { Life } from './life.ts';
export type Assignment={symbol:string;span:Span};
export function readWall(key:number):Assignment[]|null {
  try {
    const a=JSON.parse(localStorage.getItem('mog.wall.'+key)??'null');
    return Array.isArray(a)&&a.length===12&&a.every(i=>MARKETS.some(m=>m.s===i.symbol)&&SPANS.some(([s])=>s===i.span))?a:null;
  }catch{return null;}
}
export function Wall({wall,set,close,world,life}:{wall:Assignment[];set:(a:Assignment[]|null)=>void;close:()=>void;world:World;life:Life}){
  const [picked,pick]=useState(0),[profile,load]=useState(0),[msg,note]=useState('');
  const change=(patch:Partial<Assignment>)=>set(wall.map((item,i)=>i===picked?{...item,...patch}:item));
  const swap=(i:number,j:number)=>{if(!wall[i]||!wall[j])return;const a=wall.slice();[a[i],a[j]]=[a[j]!,a[i]!];set(a);pick(j);};
  const dress=(k:'suit'|'watch',v:number)=>{keep(s=>s[k]=v);const t=life.toys.tool;if(t && t!=='item')life.toys.take(t);note(k==='watch'?'Watch changed':'Suit changed');};
  return <section className="floorpanel" aria-label="Floor studio">
    <header><b>Screen layout</b><button onClick={close}>Done</button></header>
    <p>Drag to swap, or select a screen to change it.</p>
    <div className="wallgrid">{wall.map((s,i)=><button key={i} draggable onDragStart={e=>e.dataTransfer.setData('text/plain',String(i))} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();swap(+e.dataTransfer.getData('text/plain'),i);}} aria-pressed={i===picked} onClick={()=>pick(i)}>
      <small>{String(i+1).padStart(2,'0')} · {s.span}</small>{nameOf(s.symbol)}</button>)}</div>
    <select aria-label="Instrument" value={wall[picked]!.symbol} onChange={e=>change({symbol:e.target.value})}>{MARKETS.map(m=><option key={m.s} value={m.s}>{m.n}</option>)}</select>
    <div>{SPANS.map(([s,l])=><button key={s} aria-pressed={wall[picked]!.span===s} onClick={()=>change({span:s})}>{l}</button>)}</div>
    <div><button onClick={()=>swap(picked,(picked+11)%12)}>← Move</button><button onClick={()=>swap(picked,(picked+1)%12)}>Move →</button><button onClick={()=>set(null)}>Default</button></div>
    <b>Layouts on this device</b>
    <div><select aria-label="Layout" value={profile} onChange={e=>load(+e.target.value)}>{['Open','Session','Review'].map((l,i)=><option value={i} key={i}>{l}</option>)}</select>
    <button onClick={()=>{try{localStorage.setItem('mog.wall.'+profile,JSON.stringify(wall));note('Saved');}catch{note('Storage unavailable');}}}>Save</button>
    <button onClick={()=>{const a=readWall(profile);if(a){set(a);note('Loaded');}else note('Empty slot');}}>Load</button></div>
    <b>Music</b><div>{['Off','Green day','Red day','Steady'].map((l,i)=><button key={l} onClick={()=>{life.tune(i);note(l);}}>{l}</button>)}
    <button aria-pressed={world.sound.headphones} onClick={()=>{world.sound.listen(!world.sound.headphones);note(world.sound.headphones?'Headphones':'Room speakers');}}>Headphones</button></div>
    <b>Your desk</b>
    <div><button onClick={()=>{world.standing=!world.standing;world.go('desk');close();}}>Raise / lower</button>
    <button onClick={()=>{world.seatOffset=1.25;world.go('desk');world.glide(0,4.86,0,-.12,world.standing?1.69:1.28);close();}}>Sit down</button>
    <button onClick={()=>{world.seatOffset=0;world.go('desk');close();}}>Roll chair back</button></div>
    <b>Suit and watch</b>
    <div>{[suits,metals].map((list,i)=>list.map((c,j)=><button key={c} aria-label={(i?'Watch ':'Suit ')+(j+1)} aria-pressed={(floorSave()[i?'watch':'suit']??0)===j} style={{background:c,width:38}} onClick={()=>dress(i?'watch':'suit',j)}/>))}</div>
    <div><button onClick={()=>{world.go('desk');life.toys.take('coffee');close();}}>Try at desk</button><span role="status">{msg}</span></div>
  </section>;
}
