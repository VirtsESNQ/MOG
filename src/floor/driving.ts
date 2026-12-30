export type Ride='Chair race'|'RC car'|'Cleaner';
export const handling={
 'RC car':{thrust:11,brake:15,drag:1.04,grip:6,steer:3.1},
 'Chair race':{thrust:7,brake:9,drag:.78,grip:2.8,steer:2.45},
 Cleaner:{thrust:5,brake:10,drag:1.74,grip:8,steer:3.65}
};
export function drive(mode:Ride,x:number,z:number,yaw:number,throttle:number,turn:number,dt:number){
 const spec=handling[mode],c=Math.cos(yaw),s=Math.sin(yaw);
 const f=-x*s-z*c,side=(x*c-z*s)*Math.exp(-spec.grip*dt);
 const a=f*throttle<0?spec.brake:spec.thrust;
 const k=spec.drag*(throttle===0?1.55:1),decay=Math.exp(-k*dt);
 const v=f*decay+throttle*a*(1-decay)/k;
 const angle=yaw-turn*dt*spec.steer*(f<-.1?-1:1)*(.5+Math.min(Math.abs(v)/6,.5));
 return {x:-v*Math.sin(angle)+side*Math.cos(angle),z:-v*Math.cos(angle)-side*Math.sin(angle),angle};
}
