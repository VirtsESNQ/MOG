import { Chess, type Square, type PieceSymbol } from 'chess.js';
import * as T from 'three';
import type { World } from './world.ts';

const value = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
export function reply(game: Chess) {
  let best = -Infinity, action = '';
  for (const move of game.moves({ verbose: true })) {
    game.move(move);
    const danger = Math.max(0, ...game.moves({ verbose: true }).map(m => m.captured ? value[m.captured] : 0));
    const score = (move.san.endsWith('#') ? 1000 : 0) + (move.captured ? value[move.captured] : 0)
      + (move.promotion ? value[move.promotion] - 1 : 0) - danger + (game.isCheck() ? .45 : 0)
      + (/[c-f][4-5]/.test(move.to) ? .35 : 0) + Math.random() * .28;
    game.undo();
    if (score > best) { best = score; action = move.san; }
  }
  return action;
}

/** Where the board stands: on the carpet, between the trade model and the market wall. */
export const CHESS = -5.8;
export function chessTable(w: World) {
  const { soft, rod, plane } = w.kit, hall = w.zones.hall;
  const game = new Chess(), canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const g = canvas.getContext('2d')!, texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  rod('metal', .48, .54, .08, 0, .04, CHESS, 32);
  rod('wood', .22, .31, .68, 0, .41, CHESS, 32);
  soft('wood', 1.56, .12, 1.8, 0, .75, CHESS, 0, .045);
  soft('brass', 1.51, .012, 1.75, 0, .809, CHESS, 0, .005);
  w.solid.push([-.76, CHESS - .87, .76, CHESS + .87, .82]);
  const board = plane(1.48, 1.72, new T.MeshBasicMaterial({map:texture, toneMapped:false}), 0, .82, CHESS, 0, hall);
  board.rotation.x = -Math.PI / 2;
  const pieces = new T.Group(); pieces.position.z = CHESS; hall.add(pieces);
  const materials = [0x202534, 0xffe6bc].map(color => new T.MeshStandardMaterial({ color, roughness: .32, metalness: .18 }));
  const forms = new Map<PieceSymbol,T.BufferGeometry>();
  for (const type of ['p','r','n','b','q','k'] as const) {
    const height = {p:.09,r:.108,n:.124,b:.139,q:.153,k:.166}[type];
    const top = type === 'r' ? [[.037,.68],[.04,.72],[.04,1],[0,1]] :
      type === 'q' ? [[.023,.72],[.039,.94],[.019,.89],[.01,1],[0,1]] :
      [[.019,.66],[.03,.78],[.026,.92],[.009,1],[0,1]];
    forms.set(type,new T.LatheGeometry([[0,0],[.048,0],[.049,.09],[.04,.15],[.043,.2],[.031,.24],[.018,.5],[.028,.57],[.028,.63],...top].map(([r,y])=>new T.Vector2(r!,y!*height)),24));
  }
  const cross = new T.BoxGeometry(.012,.05,.012), crown = new T.BoxGeometry(.038,.011,.012);
  const horse = new T.ExtrudeGeometry(new T.Shape([[-.036,0],[.034,0],[.009,.057],[.035,.04],[.047,.062],[.009,.095],[.003,.115],[-.016,.098],[-.035,.047]].map(([x,y])=>new T.Vector2(x!,y!))),{depth:.035,bevelSize:.004,bevelThickness:.004,bevelSegments:2});
  let level=1,minutes=0,flag='',started=false;
  const time={w:0,b:0};
  const clock=(secs:number)=>Math.floor(Math.ceil(secs)/60)+':'+String(Math.ceil(secs)%60).padStart(2,'0');
  w.panels.chess={title:'Chess',state:()=>flag || (level===0?'Easy':level===1?'Club':'Local pair')+(minutes?' · '+clock(time.w)+' / '+clock(time.b):' · Untimed'),
    buttons:[['Opponent',()=>{if(started && !game.isGameOver()&&!flag)return;level=(level+1)%3;w.resetChess?.();}],
    ['Clock',()=>{if(started && !game.isGameOver()&&!flag)return;minutes=minutes===0?3:minutes===3?5:0;w.resetChess?.();}]]};
  let from: Square | null = null, wait = 0, last = '', confirm = false;
  const square = (i:number,j:number) => ('abcdefgh'[i]! + (8-j)) as Square;
  function paint() {
    g.fillStyle='#111b22'; g.fillRect(0,0,1024,1024); pieces.clear();
    const legal = from ? game.moves({square:from,verbose:true}).map(m=>m.to) : [];
    for(let j=0;j<8;j++) for(let i=0;i<8;i++){
      const sq=square(i,j), p=game.get(sq), x=64+i*128, y=128+j*108;
      g.fillStyle = sq===from ? '#e5ad4e' : (i+j)%2 ? '#416362' : '#dcceac';
      g.fillRect(x-64,y-54,128,108);
      if(legal.includes(sq)){ g.strokeStyle='#ffba36'; g.lineWidth=9; g.beginPath(); g.arc(x,y,p ? 47:14,0,7); g.stroke(); }
      if(!p) continue;
      const mat=materials[p.color==='w'?1:0]!, o=new T.Mesh(forms.get(p.type),mat);
      o.position.set((i-3.5)*1.48/8,.822,(j-3.5)*1.72*108/1024); pieces.add(o);
      if(p.type==='k') for(const shape of [cross,crown]) {const k=new T.Mesh(shape,mat); k.position.y=.184; o.add(k);}
      if(p.type==='n'){o.scale.y=.5;const n=new T.Mesh(horse,mat); n.position.set(0,.063,-.017); n.scale.y=2; o.add(n);}
    }
    const side=game.turn()==='w'?'White':'Black';const title = flag || (game.isCheckmate() ? (game.turn()==='w'?'Black wins':'White wins') : game.isDraw() ? 'Draw' : wait ? 'Black is thinking…' : game.isCheck() ? 'Check · '+side+' to move' : side+' to move');
    g.font='bold 38px system-ui'; g.fillStyle='#fff3d4';g.fillText(title,24,52);
    g.textAlign='right';g.fillText(last,995,52);g.textAlign='left';
    g.fillText('↶ Undo',30,996);g.fillText(confirm?'Confirm reset':'New game',690,996);
    texture.needsUpdate=true;
  }
  w.resetChess=()=>{game.reset();time.w=time.b=minutes*60;started=false;flag='';from=null;wait=0;last='';confirm=false;paint();};
  w.hits.push({o:board,r:'hall',far:3.2,st:'chess',l:uv=>uv && uv.y<.08 ? (uv.x<.5?'Undo move':'New game') : from?'Choose a square':'Play chess',run:uv=>{
    if(!uv) return;
    if(uv.y<.08){
      if(uv.x>.5){ if(confirm) w.resetChess?.(); else {confirm=true;paint();} return; }
      if(level!==2 && game.turn()==='w')game.undo();game.undo();started=!!game.history().length;wait=0;from=null;last='';confirm=false;paint();return;
    }
    confirm=false;
    if(wait || flag || game.isGameOver()) return;
    const i=Math.floor(uv.x*8),j=Math.floor(((1-uv.y)*1024-74)/108);
    if(i>7 || j<0 || j>7)return;
    const to=square(i,j);
    if(from && game.moves({square:from,verbose:true}).some(m=>m.to===to)){
      started=true;last=game.move({from,to,promotion:'q'}).san; from=null; wait=game.isGameOver()||level===2?0:.65;
      w.sound.fx('chip',[0,.85,CHESS]);
    } else from=game.get(to)?.color===game.turn() && from!==to ? to:null;
    paint();
  }});
  w.every.push(dt=>{
    if(minutes && started && !flag && !game.isGameOver()){
      const side=game.turn();time[side]=Math.max(0,time[side]-dt);
      if(!time[side]){flag=(side==='w'?'Black':'White')+' wins on time';wait=0;paint();return;}
    }
    if(wait>0 && (wait-=dt)<=0){wait=0;const l=game.moves();last=game.move(level===0?l[Math.floor(Math.random()*l.length)]!:reply(game)).san;w.sound.fx('chip',[0,.85,CHESS]);paint();}});
  w.off.push(()=>{ texture.dispose();for(const geo of [...forms.values(),cross,crown,horse])geo.dispose();materials.forEach(m=>m.dispose()); });
  paint();
}
