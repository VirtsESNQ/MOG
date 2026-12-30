import {useMemo,useState} from 'react';
import {rounds} from './orderflow';
import type {Snap} from '../core/options';
import {NY} from '../core/time';
import {record} from './save';

const time=new Intl.DateTimeFormat('en-GB',{timeZone:NY,timeStyle:'medium'});
export function DepthDrill({book,seek}:{book:Snap[];seek:(t:number)=>void}){
 const all=useMemo(()=>rounds(book),[book]);
 const [i,step]=useState(0),[choice,pick]=useState<number|null>(null),[score,count]=useState(0);
 const r=all[i];
 if(!r)return <p>No consecutive depth samples within one minute for this contract.</p>;
 const {a,b,next,s,move}=r,max=Math.max(1,...s[1].concat(s[2]).map(v=>v[1]));
 const guess=(v:number)=>{
  if(choice!==null)return;
  pick(v);seek(next[0]);if(move===v){count(score+1);record('depth',score+1);}
 };
 return <section className="depthdrill">
 <div>Sample {i+1} / {all.length} · {time.format(s[0])} NY · {score} correct</div>
 <p>Spread {+a.spread.toFixed(5)} · imbalance {(100*a.imbalance).toFixed(1)}%</p>
 <div className="ladder"><b>Bid size</b><b>Bid</b><b>Ask</b><b>Ask size</b>
 {Array.from({length:Math.min(10,Math.max(s[1].length,s[2].length))},(_,j)=>{
 const l=s[1][j],h=s[2][j];
 return <div key={j} style={{display:'contents'}}><span style={{background:'linear-gradient(to left,#167b61 '+100*(l?.[1]??0)/max+'%,transparent 0)'}}>{l?.[1]}</span><span>{l?.[0]}</span><span>{h?.[0]}</span><span style={{background:'linear-gradient(to right,#a12837 '+100*(h?.[1]??0)/max+'%,transparent 0)'}}>{h?.[1]}</span></div>;
 })}</div>
 {choice===null?<><p>Where will the midpoint be in {(next[0]-s[0])/1000} seconds?</p>
 {['Lower','Flat','Higher'].map((l,k)=><button key={l} onClick={()=>guess(k-1)}>{l}</button>)}</>:<>
 <p>{move===choice?'Correct':'Miss'} · {a.mid} → {b.mid}</p>
 <p>Displayed size change · bid {b.left-a.left} · ask {b.right-a.right}</p>
 <button onClick={()=>{const j=(i+1)%all.length;if(!j)count(0);step(j);pick(null);seek(all[j]!.s[0]);}}>{i+1===all.length?'Try again':'Next sample'}</button></>}
 <small>Recorded quotes only. Size changes can include cancellations.</small>
 </section>;
}
