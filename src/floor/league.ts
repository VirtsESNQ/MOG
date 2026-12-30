/** Room-local tabletop physics. Positions are metres. Positive z points at the player. */
export type Ball = { id: number; x: number; z: number; vx: number; vz: number; sunk: boolean };
export const ball = (id:number,x:number,z:number): Ball => ({id,x,z,vx:0,vz:0,sunk:false});
export function collide(a:Ball,b:Ball,r:number,restitution=.95) {
  const x=b.x-a.x,z=b.z-a.z,d=Math.hypot(x,z);
  if(d>=2*r || a.sunk || b.sunk || !d)return false;
  const nx=x/d,nz=z/d,k=r-d/2;
  a.x-=k*nx;a.z-=k*nz;b.x+=k*nx;b.z+=k*nz;
  const speed=(a.vx-b.vx)*nx+(a.vz-b.vz)*nz;
  if(speed<=0)return false;
  const impulse=speed*(1+restitution)/2;
  a.vx-=nx*impulse;a.vz-=nz*impulse;b.vx+=nx*impulse;b.vz+=nz*impulse;
  return true;
}
export class Pool {
  paired=false;
  player=1;
  prior=new Set<number>();
  legal:number[]=[];
  get assignment(){return !this.paired?'Solo':('P'+this.player+(this.mode===8?(this.player===1?' solids':' stripes'):''));}
  balls: Ball[]=[];
  mode:8|9=8;
  power=2;
  spin=0;
  moves=0;
  shots=0;
  first=0;
  target=1;
  message='Tap the felt to aim';
  moving=false;
  finished=false;
  constructor(){this.rack(8);}
  rack(mode:8|9) {
    this.player=1;this.mode=mode; this.balls=[ball(0,-.84,0)];
    const order=mode===8?[1,10,3,5,8,12,14,2,11,7,9,4,13,15,6]:[1,3,4,2,9,5,7,6,8];
    let i=0;
    for(const [row,n] of (mode===8?[1,2,3,4,5]:[1,2,3,2,1]).entries())
      for(let j=0;j<n;j++)this.balls.push(ball(order[i++]!,.53+row*.085,(j-(n-1)/2)*.098));
    this.finished=this.moving=false;this.shots=this.moves=0;this.target=1;
    this.message=mode===9?'Hit the lowest number first':'Clear the table, then sink the 8';
  }
  shoot(x:number,z:number){
    const c=this.balls[0]!,dx=x-c.x,dz=z-c.z,d=Math.hypot(dx,dz);
    if(this.finished || this.moving || d<.01)return;
    this.target=Math.min(...this.balls.filter(b=>b.id&&!b.sunk).map(b=>b.id));
    this.prior=new Set(this.balls.filter(b=>b.sunk).map(b=>b.id));
    this.legal=this.mode===9?[this.target]:this.balls.filter(b=>!b.sunk&&b.id!==0&&b.id!==8&&(!this.paired||(this.player===1?b.id<8:b.id>8))).map(b=>b.id);
    if(!this.legal.length)this.legal=[8];
    this.first=0;this.shots++;this.moving=true;
    c.vx=dx/d*this.power;c.vz=dz/d*this.power;
    this.message='Shot '+this.shots;
  }
  step(dt:number){
    if(!this.moving)return false;
    let hit=false;
    for(let t=0;t<dt;t+=1/180){
      const h=Math.min(dt-t,1/180);
      for(const b of this.balls){
        if(b.sunk)continue;
        b.x+=b.vx*h;b.z+=b.vz*h;
        if(Math.abs(b.z)>.64 && (Math.abs(b.x)>1.35 || Math.abs(b.x)<.085)){b.sunk=true;b.vx=b.vz=0;continue;}
        if(Math.abs(b.x)>1.4){b.x=Math.sign(b.x)*1.4;b.vx*=-.82;if(!b.id)b.vz+=this.spin*Math.abs(b.vx)*.19;}
        if(Math.abs(b.z)>.68){b.z=Math.sign(b.z)*.68;b.vz*=-.82;if(!b.id)b.vx+=this.spin*Math.abs(b.vz)*.19;}
        const speed=Math.hypot(b.vx,b.vz),friction=Math.max(0,1-h*(.42/Math.max(.0001,speed)+.22));
        b.vx*=friction;b.vz*=friction;
      }
      for(let i=0;i<this.balls.length;i++)for(let j=i+1;j<this.balls.length;j++)
        if(collide(this.balls[i]!,this.balls[j]!,.048)){hit=true;if(!i&&!this.first)this.first=this.balls[j]!.id;}
    }
    if(!this.balls.some(b=>Math.hypot(b.vx,b.vz)>.004)) {
      this.moving=false;
      const cue=this.balls[0]!, scratch=cue.sunk, foul=scratch||!this.legal.includes(this.first);
      if(scratch){
        const space=this.balls.filter(b=>!b.sunk);
        for(let i=0;i<80;i++){
          const x=-1.24+(i%10)*.135,z=-.5+Math.floor(i/10)*.14;
          if(space.every(b=>Math.hypot(x-b.x,z-b.z)>.099)){Object.assign(cue,ball(0,x,z));break;}
        }
      }
      const key=this.balls.find(b=>b.id===this.mode)!;
      this.moves=this.balls.filter(b=>b.id&&b.sunk).length;
      const won=!foul&&(this.mode===9||this.legal.includes(8));
      if(this.paired){
        const made=this.balls.some(b=>b.id&&!this.prior.has(b.id)&&b.sunk&&(this.mode===9||this.legal.includes(b.id)));
        if(key.sunk){this.finished=true;this.message='Player '+(won?this.player:3-this.player)+' wins';}
        else{if(foul||!made)this.player=3-this.player;
          this.message=foul?'Foul · turn passes':this.mode===9?'Next '+Math.min(...this.balls.filter(b=>b.id&&!b.sunk).map(b=>b.id)):made?'Shoot again':'Turn passes';}
        return hit;
      }
      this.finished=key.sunk;
      this.message=key.sunk?(won?'Table cleared':'Foul on the final ball'):foul?'Foul · try again':this.mode===9?'Next ball '+Math.min(...this.balls.filter(b=>b.id&&!b.sunk).map(b=>b.id)):this.moves+' / 15 pocketed';
    }
    return hit;
  }
}
export const wheel = [0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26];
export function wheelColor(index:number){return index===0?'Green':index%2?'Red':'Black';}
export const wheelReturn=(index:number,choice:string,stake:number)=>wheelColor(index)===choice?stake*(index===0?36:2):0;
export function bowlingScore(rolls:number[]) {
  let total=0,i=0;
  for(let f=0;f<10 && i<rolls.length;f++){
    const a=rolls[i]!,b=rolls[i+1]??0,c=rolls[i+2]??0;
    total+=a+b+(a===10||a+b===10?c:0);i+=a===10?1:2;
  }
  return total;
}
