import {it,expect,vi} from 'vitest';
import {readFileSync} from 'node:fs';

it('boots the actual muted embedded player, detects pause and recovers a frozen stream',()=>{
 const script=readFileSync('public/broadcast.html','utf8').split('<script>')[1]!.split('</script>')[0]!;
 const messages:string[]=[];
 const postMessage=(v:{broadcast:string})=>messages.push(v.broadcast);
 let tick=()=>{};
 let events:any;
 const mute=vi.fn(),playVideo=vi.fn();
 class Player{
  constructor(_id:string,c:any){events=c.events;expect(c.playerVars.mute).toBe(1);}
  mute=mute;playVideo=playVideo;getCurrentTime=()=>5;
 }
 const run=new Function('location','window','parent','document','setInterval','YT',script+'\nonYouTubeIframeAPIReady()');
 run({hash:'#abcdefghijk'},{addEventListener:vi.fn()},{postMessage},{hidden:false},(f:()=>void)=>tick=f,{Player});
 events.onReady();expect(mute).toHaveBeenCalled();expect(playVideo).toHaveBeenCalled();
 events.onStateChange({data:1});events.onStateChange({data:2});events.onStateChange({data:1});
 tick();tick();tick();tick();expect(messages).toEqual(['ready','playing','paused','playing','ended']);
});
