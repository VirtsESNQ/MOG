import {createRoot} from 'react-dom/client';
import {invoke} from '@tauri-apps/api/core';
import {set} from '../lib/store';
import {Floor} from '../pages/floor';
import type {World} from './world';
const report=(fps=0,feeds=0,section=0)=>invoke('bench_report',{fps,feeds,section});
export function check(){
  const root=document.getElementById('root')!;
  document.documentElement.style.cssText='--profit:#20c997;--loss:#f06471;--accent:#779bff;--st:24px;--sb:20px;--sr:0px;--sl:0px';
  root.style.cssText='position:fixed;inset:0';
  set(s=>({ready:true,info:{ios:true},s:{...s.s,network:true}}));
  const feeds=new Set<number>();
  const ready=new Set<number>();
  let errors=0,blocked=0;
  window.addEventListener('message',e=>{
    const i=Array.from(document.querySelectorAll<HTMLIFrameElement>('iframe.broadcast')).findIndex(f=>f.contentWindow===e.source);
    if(i===-1)return;
    if(e.data?.broadcast==='ready')ready.add(i);
    if(e.data?.broadcast==='error')errors++;
    if(e.data?.broadcast==='blocked')blocked++;
    if(e.data?.broadcast==='playing')feeds.add(i);
    if(['ended','error','blocked','stalled'].includes(e.data?.broadcast))feeds.delete(i);
  });
  const status=document.createElement('div');status.style.cssText='position:fixed;bottom:15%;left:18px;z-index:500;background:#081324;color:#fff;padding:12px;border-radius:8px;pointer-events:none';
  document.body.append(status);status.textContent='MOG · isolated graphics check';
  createRoot(root).render(<Floor/>);
  let frame=0,t=performance.now(),section=0;
  void report();
  const timer=setInterval(()=>{
    const w=(window as Window & {bench?:World}).bench;
    const now=performance.now(),fps=w?Math.round((w.n-frame)*1000/(now-t)):0;
    frame=w?.n??0;t=now;section++;
    status.textContent='Graphics check · '+fps+' fps · '+feeds.size+' feeds · '+section+'/12';
    void invoke('bench_report',{fps,feeds:feeds.size,section,frames:document.querySelectorAll('iframe.broadcast').length,loaded:ready.size,blocked,errors});
    if(section===3)w?.go('broadcast');
    if(section===7)w?.visit('Swimming pool');
    if(section===9)w?.go('desk');
    if(section===12){clearInterval(timer);status.textContent='Graphics check complete';}
  },4000);
}
