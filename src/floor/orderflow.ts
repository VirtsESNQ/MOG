import type { Snap } from '../core/options';

export function measure(s:Snap){
 const volume=(rows:Snap[1])=>rows.slice(0,10).reduce((n,[,size])=>n+size,0);
 const bid=s[1][0]?.[0],ask=s[2][0]?.[0],left=volume(s[1]),right=volume(s[2]);
 if(!bid||!ask||ask<bid||!Number.isFinite(left+right)||left<0||right<0||!(left+right))return null;
 return {bid,ask,left,right,spread:ask-bid,mid:(ask+bid)/2,imbalance:(left-right)/(left+right)};
}
export function rounds(book:Snap[]){
 const samples=Array.from(new Map(book.map(s=>[s[0],s])).values()).sort((a,b)=>a[0]-b[0]);
 return samples.flatMap((s,i)=>{
  const next=samples[i+1],a=measure(s);
  if(!a||!next||next[0]-s[0]>60000)return [];
  const b=measure(next);
  if(!b)return [];
  return [{s,next,a,b,move:Math.sign(b.mid-a.mid)}];
 });
}
