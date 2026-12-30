import {jobText} from './social';
import {useEffect,useState} from 'react';
import {sectors} from './indexMembers';
import {indexBatch} from '../lib/markets';
import type {Quote} from '../core/markets';
import type {Life} from './life';
import {hhmm,NY} from '../core/time';
import {keep} from './save';
const tickers=Object.values(sectors).flatMap(s=>s.split(' '));
const sessions=['New York','London','Tokyo'];
const clocks=['America/New_York','Europe/London','Asia/Tokyo'].map(timeZone=>new Intl.DateTimeFormat('en-GB',{timeZone,timeStyle:'medium'}));
export function Terminal({life,online,close}:{life:Life;online:boolean;close:()=>void}){
 const [page,show]=useState('Briefing'),[q,set]=useState<Record<string,Quote>>({}),[focus,pick]=useState(''),[cycle,reload]=useState(0),[busy,wait]=useState(false);
 const [now,tick]=useState(Date.now()),[shock,drop]=useState(-5),[size,expose]=useState(10000),[lev,leverage]=useState(1);
 useEffect(()=>{const t=setInterval(()=>tick(Date.now()),1000);return ()=>clearInterval(t);},[]);
 useEffect(()=>{
   if(page!=='S&P 500'||!online)return;
   let active=true;wait(true);set({});
   void (async()=>{
    for(let i=0;active&&i<tickers.length;i+=75){
     try{const values=await indexBatch(tickers.slice(i,i+75));
       if(active)set(last=>({...last,...Object.fromEntries(values.filter(x=>x.pct!=null&&tickers.includes(x.s)).map(x=>[x.s,x]))}));
     }catch{break;}
    }
    if(active)wait(false);
   })();return ()=>{active=false;};
 },[online,page,cycle]);
 const data=life.data,events=data?.ev.filter(e=>e.ts>now).slice(0,6)??[],selected=q[focus];
 const change=size*lev*shock/100;
 return <section className="floorpanel terminal"><header>Market terminal<button onClick={close}>Done</button></header>
 <div>{['Briefing','S&P 500','Stress test'].map(l=><button key={l} aria-pressed={page===l} onClick={()=>show(l)}>{l}</button>)}</div>
 {page==='Briefing'&&<>
 <div>{sessions.map((s,i)=><span key={s}>{s} {clocks[i]!.format(now)}</span>)}</div>
 <b>Economic calendar · NY</b>
 {events.map((e,i)=><div key={i}><strong>{hhmm(e.ts,NY)}</strong>{e.name}<small>{Math.floor((e.ts-now)/3600000)}h {Math.floor((e.ts-now)/60000)%60}m {Math.floor((e.ts-now)/1000)%60}s</small></div>)}
 {!events.length&&<p>No upcoming events in the local calendar</p>}
 <b>Assignment</b><p>{jobText()}</p><b>Risk review</b><p>{data?.limit?'Daily loss limit reached.':"No active daily loss alert. Check account rules before trading."}</p>
 <div><button onClick={()=>{life.brief();close();}}>Call a meeting</button><button onClick={()=>{life.w.go('poker');life.brief(true);close();}}>Poker night</button></div>
 <div><button aria-pressed={life.voices} onClick={()=>{life.voices=!life.voices;tick(Date.now());if(life.voices)life.speak('Local voice check','MOG');}}>On-device voices</button><small>{life.voiceStatus}</small></div>
 <button onClick={()=>{const key='review-'+new Date(now).toLocaleDateString('sv-SE',{timeZone:NY});keep(s=>{if(s.best[key])life.w.notice('Already reviewed today');else{s.best[key]=1;s.cash+=25;life.w.notice('Daily risk review · 25 chips');}});close();}}>Mark risk review complete</button>
 </>}
 {page==='S&P 500'&&<>
 <small>Equal tiles · member snapshot Dec 2026 · CNBC quotes may be delayed. Gray means unavailable.</small>
 <div><b>{Object.keys(q).length} / {tickers.length}</b><button disabled={!online||busy} onClick={()=>reload(v=>v+1)}>{!online?'Network off':busy?'Loading…':'Refresh'}</button>
 {focus&&<span>{focus} {selected?selected.last+' · '+selected.pct?.toFixed(2)+'% '+(selected.at?hhmm(selected.at,NY)+' NY':''):'Unavailable'}</span>}</div>
 {Object.entries(sectors).map(([name,list])=><section key={name}><small>{name}</small><div className="indexmap">{list.split(' ').map(symbol=>{
 const v=q[symbol]?.pct;return <button key={symbol} title={symbol+' '+(v==null?'—':v+'%')} onClick={()=>pick(symbol)} style={{background:v==null?'#333948':v===0?'#525a67':(v<0?'rgba(226,40,52,':'rgba(0,161,111,')+Math.min(.95,.33+Math.abs(v)/5)+')'}}>{symbol}</button>;})}</div></section>)}
 </>}
 {page==='Stress test'&&<>
 <b>Hypothetical shock · practice credits</b>
 <small>One long position. No fees, liquidation or orders. Independent of your accounts.</small>
 <label>Capital {size.toLocaleString('en-US')}<input type="range" min="1000" max="100000" step="1000" value={size} onChange={e=>expose(+e.target.value)}/></label>
 <label>Exposure {lev}×<input type="range" min="1" max="20" value={lev} onChange={e=>leverage(+e.target.value)}/></label>
 <label>Market move {shock}%<input type="range" min="-35" max="15" step=".5" value={shock} onChange={e=>drop(+e.target.value)}/></label>
 <div>{[-5,-10,-20,-30].map(v=><button key={v} onClick={()=>drop(v)}>{v}%</button>)}</div>
 <strong style={{color:change<0?'#ff5252':'#3cc497'}}>P/L {change.toFixed(2)} · remaining {(size+change).toFixed(2)}</strong>
 </>}
 </section>;
}
