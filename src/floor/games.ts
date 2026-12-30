/** The games that are played on the tables and screens of the floor. Rules first, then how each one is drawn. Only play money. */
import type { Bar } from '../core/types.ts';
import { cash, floorSave, keep, record } from './save.ts';
import { BG, LINE, SOFT, TEXT, base, fill, say, type G, type Ink, type Zone } from './ink.ts';
const { max, min, abs, floor, round, sin, random: R } = Math;
export type Snd = 'card' | 'chip' | 'win' | 'lose' | 'tick' | 'jump';
/** What a game needs from the room. */
export type Host = { ink: Ink; sound: (s: Snd) => void; trophy: (id: string) => void; bars: () => { b: Bar[]; l: string }; say: (who: string, text: string) => void; calm: boolean };
export interface Game { id: string; paint(g: G, w: number, h: number): Zone[]; /** True when it has to be drawn again. */ tick(dt: number): boolean; press?(): void; dirty: boolean }

// ---- cards ----
/** 0 to 51: value 2 to 14 and one of four suits. */
export type Card = number; export const val = (c: Card): number => c % 13 + 2, suit = (c: Card): number => floor(c / 13);
export const deck = (r: () => number = R): Card[] => { const d = Array.from({ length: 52 }, (_, i) => i); for (let i = 51; i > 0; i--) { const j = floor(r() * (i + 1)); [d[i], d[j]] = [d[j]!, d[i]!]; } return d; };
export const NAMES = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];
/** The best five of up to seven cards as one number. The higher one wins; `rankOf` says what it is. */
export function strength(c: Card[]): number {
  const n = Array(15).fill(0), s: Card[][] = [[], [], [], []]; for (const x of c) { n[val(x)]++; s[suit(x)]!.push(x); } const run = (v: number[]): number => { const h = new Set(v); if (h.has(14)) h.add(1); for (let t = 14; t >= 5; t--) if ([0, 1, 2, 3, 4].every(k => h.has(t - k))) return t; return 0; }, num = (k: number, l: number[]): number => l.concat([0, 0, 0, 0, 0]).slice(0, 5).reduce((a, b) => a * 15 + b, k);
  const f = s.find(l => l.length > 4)?.map(val).sort((a, b) => b - a), by = (k: number): number[] => { const l: number[] = []; for (let v = 14; v > 1; v--) if (n[v] === k) l.push(v); return l; }, all = [...new Set(c.map(val))].sort((a, b) => b - a), q = by(4), t = by(3), p = by(2);
  if (f) { const r = run(f); if (r) return num(8, [r]); } if (q.length) return num(7, [q[0]!, all.find(v => v !== q[0])!]); if (t.length && (t.length > 1 || p.length)) return num(6, [t[0]!, max(t[1] ?? 0, p[0] ?? 0)]); if (f) return num(5, f); const r = run(all); if (r) return num(4, [r]); if (t.length) return num(3, [t[0]!, ...all.filter(v => v !== t[0]).slice(0, 2)]); if (p.length > 1) return num(2, [p[0]!, p[1]!, all.find(v => v !== p[0] && v !== p[1])!]); if (p.length) return num(1, [p[0]!, ...all.filter(v => v !== p[0]).slice(0, 3)]); return num(0, all);
}
export const rankOf = (s: number): number => floor(s / 15 ** 5);
/** Shares the pot when players are all in with different amounts. Nothing is lost or made up. */
export function settle(put: number[], score: (number | null)[]): number[] {
  const out = put.map(() => 0), left = [...put]; for (;;) { const inn = left.map((v, i) => v > 0 ? i : -1).filter(i => i >= 0); if (!inn.length) return out; const step = min(...inn.map(i => left[i]!)); let pot = 0; for (const i of inn) { pot += step; left[i]! -= step; } const live = inn.filter(i => score[i] != null), best = max(...live.map(i => score[i]!)), win = live.length ? live.filter(i => score[i] === best) : inn, each = floor(pot / win.length); win.forEach((i, k) => { out[i]! += each + (k < pot - each * win.length ? 1 : 0); }); }
}
/** Points of a blackjack hand, and whether an ace still counts eleven. */
export const points = (c: Card[]): { n: number; soft: boolean } => { let n = 0, a = 0; for (const x of c) { const v = val(x); if (v === 14) { a++; n += 11; } else n += min(10, v); } while (n > 21 && a) { n -= 10; a--; } return { n, soft: a > 0 }; };

const RED = '#c8202f', INK = '#11151d';
function pip(g: G, s: number, x: number, y: number, r: number): void { g.fillStyle = s % 2 ? RED : INK; g.beginPath(); if (s === 0) { g.moveTo(x, y - r); g.bezierCurveTo(x + r * .3, y - r * .5, x + r, y - r * .1, x + r * .9, y + r * .35); g.arc(x + r * .45, y + r * .35, r * .45, 0, 3.5); g.arc(x - r * .45, y + r * .35, r * .45, -.3, 3.3); g.bezierCurveTo(x - r, y - r * .1, x - r * .3, y - r * .5, x, y - r); g.rect(x - r * .1, y + r * .2, r * .2, r * .75); } else if (s === 1) { g.moveTo(x, y + r); g.bezierCurveTo(x - r * 1.3, y, x - r * .9, y - r, x, y - r * .35); g.bezierCurveTo(x + r * .9, y - r, x + r * 1.3, y, x, y + r); } else if (s === 2) { g.arc(x, y - r * .45, r * .45, 0, 7); g.arc(x - r * .5, y + r * .2, r * .45, 0, 7); g.arc(x + r * .5, y + r * .2, r * .45, 0, 7); g.rect(x - r * .1, y, r * .2, r * .95); } else { g.moveTo(x, y - r); g.lineTo(x + r * .75, y); g.lineTo(x, y + r); g.lineTo(x - r * .75, y); g.closePath(); } g.fill(); }
export function card(g: G, C: Ink, x: number, y: number, w: number, c: Card | null): void {
  const h = w * 1.42; g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 9; g.shadowOffsetY = 4; fill(g, x, y, w, h, '#f4f1ea', w * .09); g.restore(); if (c == null) { fill(g, x + w * .07, y + w * .07, w * .86, h - w * .14, '#12305e', w * .06); g.strokeStyle = '#d5b46a'; g.lineWidth = w * .02; g.strokeRect(x + w * .14, y + w * .14, w * .72, h - w * .28); g.fillStyle = '#d5b46a'; for (const [k, d] of [[.3, .2], [.5, .34], [.7, .26]] as const) { g.fillRect(x + w * k - w * .05, y + h * (.5 - d / 2), w * .1, h * d); g.fillRect(x + w * k - w * .01, y + h * (.44 - d / 2), w * .02, h * (d + .12)); } return; }
  const v = val(c), t = v > 10 ? 'JQKA'[v - 11]! : String(v), k = suit(c) % 2 ? RED : INK; say(g, C, t, x + w * .1, y + w * .34, w * .32, k, 700); pip(g, suit(c), x + w * .22, y + w * .52, w * .1); if (v > 10 && v < 14) { fill(g, x + w * .36, y + h * .2, w * .5, h * .62, suit(c) % 2 ? '#f0cfc9' : '#cdd4e2', w * .05); say(g, C, t, x + w * .61, y + h * .66, w * .56, k, 700, 'center'); } else pip(g, suit(c), x + w * .58, y + h * .6, w * (v === 14 ? .3 : .22));
}
const btn = (g: G, C: Ink, z: Zone[], x: number, y: number, w: number, h: number, l: string, run: () => void, on = true, main = false, px = 30): void => { g.globalAlpha = on ? 1 : .35; fill(g, x, y, w, h, main ? C.accent : '#1a2233', 12); say(g, C, l, x + w / 2, y + h / 2 + px * .36, px, main ? '#0a0e18' : TEXT, 600, 'center', w - 16); g.globalAlpha = 1; if (on) z.push({ x, y, w, h, l, run }); };
const pay = (n: number): void => keep(s => { s.cash = max(0, s.cash + n); }), purse = (): number => floorSave().cash;
/** Nobody has to stop because the chips are gone. */
const refill = (h: Host): boolean => { if (purse() >= 50) return false; keep(s => { s.cash = 2000; }); h.say('house', 'The house lends you 2,000 chips. Do better.'); return true; };

export class Blackjack implements Game {
  guests:Card[][]=[]; places=1;
  id = 'jack'; dirty = true; private d: Card[] = []; me: Card[] = []; bank: Card[] = []; bet = 100; in = 0; state: 'bet' | 'play' | 'bank' | 'done' = 'bet'; note = 'Place your bet'; private wait = 0; private h: Host; constructor(h: Host) { this.h = h; }
  private take(l: Card[]): void { if (this.d.length < 12) this.d = deck(); l.push(this.d.pop()!); this.h.sound('card'); this.dirty = true; }
  deal(): void { refill(this.h); this.bet = min(this.bet, purse()); this.in = this.bet; pay(-this.in); this.me = []; this.bank = []; this.take(this.me); this.take(this.bank); this.take(this.me); this.take(this.bank);
    this.guests=Array.from({length:this.places-1},()=>{const hand:Card[]=[];while(points(hand).n<17)this.take(hand);return hand;});
    this.state = 'play'; this.note = 'Closer to 21 than the dealer wins'; if (points(this.me).n === 21) { if (points(this.bank).n === 21) this.end(1, 'Both blackjack. Push'); else { this.end(2.5, 'Blackjack'); this.h.trophy('jack'); } } }
  hit(): void { if (this.state !== 'play') return; this.take(this.me); const n = points(this.me).n; if (n > 21) this.end(0, `${n}. Bust`); else if (n === 21) this.stand(); }
  stand(): void { if (this.state === 'play') { this.state = 'bank'; this.wait = .7; this.dirty = true; } }
  double(): void { if (this.state !== 'play' || this.me.length !== 2 || purse() < this.in) return; pay(-this.in); this.in *= 2; this.h.sound('chip'); this.take(this.me); const n = points(this.me).n; if (n > 21) this.end(0, `${n}. Bust`); else this.stand(); }
  private end(k: number, l: string): void { const back = round(this.in * k); pay(back); this.state = 'done'; this.note = `${l}${k > 1 ? `, plus ${cash(back - this.in)}` : k < 1 ? `, minus ${cash(this.in)}` : ''}`; this.h.sound(k > 1 ? 'win' : k < 1 ? 'lose' : 'chip'); this.dirty = true; }
  tick(dt: number): boolean { if (this.state !== 'bank' || (this.wait -= dt) > 0) return this.dirty; const b = points(this.bank).n; if (b < 17) { this.take(this.bank); this.wait = .7; return true; } const m = points(this.me).n; if (b > 21) this.end(2, `Dealer busts with ${b}`); else if (m > b) this.end(2, `${m} beats ${b}`); else if (m === b) this.end(1, `${m} each. Push`); else this.end(0, `${b} beats ${m}`); return true; }
  paint(g: G, w: number, h: number): Zone[] {
    this.dirty = false; const C = this.h.ink, z: Zone[] = []; g.save(); g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.ellipse(w / 2, 0, w / 2, h, 0, 0, Math.PI); g.closePath(); g.clip(); fill(g, 0, 0, w, h, '#0e5a3c'); g.strokeStyle = 'rgba(255,235,180,.5)'; g.lineWidth = 3; g.beginPath(); g.ellipse(w / 2, 0, w * .42, h * .47, 0, .25, 2.9); g.stroke(); say(g, C, 'Dealer stands on 17. Blackjack pays 3 to 2', w / 2, 36, 21, '#d8e8c8', 600, 'center');
    const row = (l: Card[], y: number, cw: number, hide = false): void => { const s = min(cw * .72, 420 / max(1, l.length)), x0 = w / 2 - (s * (l.length - 1) + cw) / 2; l.forEach((c, i) => card(g, C, x0 + i * s, y, cw, hide && i === 1 ? null : c)); }; const hide = this.state === 'play'; row(this.bank, 56, 100, hide); if (this.bank.length) say(g, C, hide ? '' : String(points(this.bank).n), w / 2 + 250, 140, 44, '#fff3c8', 700, 'center'); row(this.me, 246, 118); if (this.me.length) say(g, C, String(points(this.me).n), w / 2 + 270, 350, 52, '#fff3c8', 700, 'center');
    this.guests.forEach((hand,i)=>{const x=i?w-230:120;hand.forEach((c,j)=>card(g,C,x+21*j,135,58,c));say(g,C,(i?'Gus':'Vince')+' · '+points(hand).n,x,248,23,'white',600);});
    say(g, C, this.note, w / 2, 448, 30, this.state === 'done' && this.note.includes('minus') ? '#ffb0a8' : '#fff', 700, 'center', 620); say(g, C, `Bet ${this.state === 'bet' || this.state === 'done' ? this.bet : this.in}`, 210, 300, 28, '#d8e8c8', 600, 'center'); say(g, C, cash(purse()), w - 214, 300, 28, '#d8e8c8', 600, 'center');
    if (this.state === 'play') { btn(g, C, z, 262, 474, 180, 66, 'Hit', () => this.hit(), true, true); btn(g, C, z, 458, 474, 180, 66, 'Stand', () => this.stand()); btn(g, C, z, 654, 474, 180, 66, 'Double', () => this.double(), this.me.length === 2 && purse() >= this.in); } else if (this.state !== 'bank') { for (const [i, b] of [50, 100, 500, 1000].entries()) btn(g, C, z, 262 + i * 146, 474, 134, 54, String(b), () => { this.bet = b; this.h.sound('chip'); this.dirty = true; }, purse() >= b || b === 50, this.bet === b, 26); btn(g, C, z, w / 2 - 130, 548, 260, 72, 'Deal', () => this.deal(), true, true, 34); } g.restore(); return z;
  }
}

type Seat = { n: string; stack: number; c: Card[]; put: number; round: number; out: boolean; said: string; loose: number; acted: boolean };
export class Poker implements Game {
  fast = false;
  private before = 0;
  tour = false;
  private hand = 0;
  complete=false;
  get blind(){return this.tour?100*2**Math.min(4,Math.floor(Math.max(0,this.hand-1)/4)):100;}
  get roundLabel(){return this.tour?this.complete?this.note:!this.hand?'Tournament · 3,000 entry · 12,000 prize':'Hand '+this.hand+' · Blinds '+this.blind/2+' / '+this.blind:'Cash game';}
  toggleTour(){
    if(this.state==='play'||this.tour&&this.hand&&!this.complete)return;
    this.leave();this.tour=!this.tour;this.complete=false;this.note=this.tour?'Last player standing wins':'Cash game';
  }
  private raises = 0;
  private previous = '';
  private folds=1;private raisesByHero=1;private actions=4;
  private increment=100;
  readonly log:string[]=[];
  get history(){return this.log.slice(-6).reverse();}
  private line(s:string){this.log.push(s);if(this.log.length>60)this.log.shift();}
  get minimum(){return this.increment;}
  id = 'poker'; dirty = true; seats: Seat[]; board: Card[] = []; private d: Card[] = []; dealer = 3; turn = -1; high = 0; stage = 0; state: 'idle' | 'play' | 'show' = 'idle'; note = 'No limit Texas hold’em'; private wait = 0; private h: Host; win: number[] = []; private rnd: () => number;
  constructor(h: Host, names: string[], rnd: () => number = R) { this.h = h; this.rnd = rnd; this.seats = ['You', ...names].map((n, i) => ({ n, stack: i ? 3000 : 0, c: [], put: 0, round: 0, out: true, said: '', loose: [.5, .75, .45, .25][i]!, acted: false })); }
  get pot(): number { return this.seats.reduce((a, s) => a + s.put, 0); }
  private bet(s: Seat, n: number): void { n = max(0, min(n, s.stack)); s.stack -= n; s.put += n; s.round += n; this.high = max(this.high, s.round); if (n) this.h.sound('chip'); }
  start(): void {
    if(this.state==='play')return;
    const me=this.seats[0]!;
    if(this.tour){
      if(!this.hand||this.complete){
        if(purse()<3000){this.note='Need 3,000 chips for entry';this.dirty=true;return;}
        pay(-3000);for(const s of this.seats)s.stack=3000;
        this.hand=0;this.complete=false;
      }
    }else{
      refill(this.h);
      if(me.stack<100){const buy=min(3000,purse());pay(-buy);me.stack+=buy;}
      for(const s of this.seats)if(s!==me&&s.stack<100)s.stack=3000;
    }
    for(const s of this.seats)Object.assign(s,{c:[],put:0,round:0,out:!s.stack,said:s.stack?'':'Out',acted:false});
    this.hand++;this.increment=this.blind;this.line('Hand '+this.hand+' · '+this.blind/2+' / '+this.blind);this.before=me.stack;this.raises=0;this.d=deck(this.rnd);this.board=[];this.stage=this.high=0;this.win=[];
    const next=(i:number)=>{for(let j=1;j<=4;j++)if(!this.seats[(i+j)%4]!.out)return (i+j)%4;return i;};
    this.dealer=next(this.dealer);
    const live=this.seats.filter(s=>!s.out);
    for(let k=0;k<2;k++)for(const s of live)s.c.push(this.d.pop()!);
    const small=live.length===2?this.dealer:next(this.dealer),big=next(small);
    this.bet(this.seats[small]!,this.blind/2);this.bet(this.seats[big]!,this.blind);
    this.turn=next(big);this.state='play';this.note='';this.wait=.55;this.previous='';
    if(!this.seats[this.turn]!.stack)this.next();
    this.h.sound('card');this.dirty=true;
  }
  leave(): void {
    const me=this.seats[0]!;
    if(!this.tour&&me.stack)pay(me.stack);
    this.note=this.tour?'Tournament closed':'Chips are back in your pocket';
    this.hand=0;this.complete=false;
    for(const s of this.seats){s.stack=0;s.out=true;s.c=[];s.put=0;s.said='';}
    this.board=[];this.state='idle';this.turn=-1;this.dirty=true;
  }
  act(a: 'fold' | 'call' | 'raise', by = 0): void {
    const s = this.seats[this.turn]; if (!s || this.state !== 'play') return; const need = this.high - s.round;
    if(this.turn===0){this.actions++;if(a==='fold')this.folds++;if(a==='raise')this.raisesByHero++;}
    if(a==='raise'&&s.acted&&need<this.increment)a='call';
    s.acted = true; if (a === 'fold') { s.out = true; s.said = 'Folds'; } else if (a === 'call' || s.stack <= need) { this.bet(s, need); s.said = !need ? 'Checks' : s.stack ? `Calls ${need}` : 'All in'; } else { this.raises++; const was = this.high; this.bet(s, need + max(this.increment, by));
    if(this.high-was>=this.increment){this.increment=this.high-was;for(const o of this.seats)if(o!==s)o.acted=false;} s.said = s.stack ? `Raises to ${s.round}` : 'All in'; } this.previous = s.n + ' · ' + s.said;this.line(this.previous); this.dirty = true; this.next();
  }
  private next(): void { const live = this.seats.filter(s => !s.out); if (live.length === 1) return this.finish(); for (let k = 1; k <= 4; k++) { const i = (this.turn + k) % 4, s = this.seats[i]!; if (!s.out && s.stack > 0 && (!s.acted || s.round < this.high)) { this.turn = i; this.wait = .7 + this.rnd() * .8; return; } } this.street(); }
  private street(): void { this.increment=this.blind;this.raises = 0; for (const s of this.seats) { s.round = 0; s.acted = false; if (!s.out && s.stack) s.said = ''; } this.high = 0; if (this.stage === 3) return this.finish(); this.stage++;this.line(['Preflop','Flop','Turn','River'][this.stage]!);this.d.pop(); for (let k = this.stage === 1 ? 3 : 1; k; k--) this.board.push(this.d.pop()!); this.h.sound('card'); const can = this.seats.filter(s => !s.out && s.stack > 0); if (can.length < 2) { this.turn = -1; this.wait = 1.1; return; } this.turn = this.dealer; this.next(); }
  private finish(): void {
    const live = this.seats.filter(s => !s.out), one = live.length === 1, sc = this.seats.map(s => s.out ? null : one ? 1 : strength([...s.c, ...this.board])), got = settle(this.seats.map(s => s.put), sc), pot = this.pot; this.seats.forEach((s, i) => { s.stack += got[i]!; }); const best = max(...sc.map(x => x ?? -1)); this.win = sc.flatMap((x, i) => x === best ? [i] : []); const w = this.seats[this.win[0]!]!, name = one ? '' : ` with ${NAMES[rankOf(best)]!.toLowerCase()}`; this.note = this.win.length > 1 ? `Split pot${name}` : `${w.n === 'You' ? 'You win' : w.n + ' wins'} ${pot}${name}`; const net = this.seats[0]!.stack - this.before;
    if(this.tour&&(!this.seats[0]!.stack||this.seats.slice(1).every(s=>!s.stack))){
      this.complete=true;
      if(this.seats[0]!.stack){pay(this.seats[0]!.stack);this.note='Tournament won · 12,000 chips';}
      else this.note='Eliminated · place '+(1+this.seats.filter(s=>s.stack>0).length);
    }
    this.line(this.note);this.previous = 'Your hand   ' + (net>0?'+':'') + net;
    this.state = 'show'; this.turn = -1;
    if (this.win.includes(0)) { this.h.sound('win'); this.h.trophy('poker'); if (!one && rankOf(best) >= 4) this.h.trophy('straight'); record('pot', pot); } else if (!this.seats[0]!.out) this.h.sound('lose'); if (w.n !== 'You') this.h.say(w.n, ['Thank you for your donation.', 'I had it the whole time.', 'Size matters. Pot size.'][floor(R() * 3)]!); this.dirty = true;
  }
  /** Chance to win against the others, tried out with random cards. */
  odds(s: Seat, n = 90): number { const left = deck(this.rnd).filter(c => !s.c.includes(c) && !this.board.includes(c)), foes = this.seats.filter(x => x !== s && !x.out).length; let w = 0; for (let i = 0; i < n; i++) { for (let k = 0; k < 12; k++) { const j = k + floor(this.rnd() * (left.length - k)); [left[k], left[j]] = [left[j]!, left[k]!]; } let p = 0; const b = [...this.board]; while (b.length < 5) b.push(left[p++]!); const m = strength([...s.c, ...b]); let ok = 1; for (let f = 0; f < foes; f++) { const o = strength([left[p++]!, left[p++]!, ...b]); if (o > m) { ok = 0; break; } if (o === m) ok = .5; } w += ok; } return w / n; }
  think(): void {
    const s=this.seats[this.turn]!,need=this.high-s.round,odds=this.odds(s);
    const rivals=this.seats.filter(o=>!o.out&&o!==s),fair=1/(1+rivals.length);
    const cost=min(need,s.stack),price=cost/(this.pot+cost||1);
    const late=this.turn===this.dealer||rivals.every(o=>o.acted||!o.stack);
    const read=this.folds/this.actions,aggression=this.raisesByHero/this.actions;
    const style=[0,.79,.53,.28][this.turn]??.5;
    const chance=(.03+.16*style+.15*read)*(late?1.35:.7)/(rivals.length||1);
    const bluff=this.raises===0&&need<=this.pot*.22&&this.rnd()<chance;
    const value=odds>fair+(1-fair)*(.62-.34*style);
    const raise=this.raises<3&&s.stack>need&&rivals.some(o=>o.stack>0)&&(value||bluff);
    if(raise&&(bluff||this.rnd()<style+.14+(late?.12:0))){
      const size=this.pot*(.32+.36*style+(this.stage===3?.24:0)+this.rnd()*.23);
      return this.act('raise',size+need>s.stack*.75?s.stack:round(size/25)*25);
    }
    const margin=(.5-s.loose)*.16+(late?-.025:.02)-.1*(aggression-.25);
    if(!need||odds>=price+margin)return this.act('call');
    this.act('fold');
  }
  tick(dt: number): boolean { if (this.state === 'play' && this.turn !== 0 && (this.wait -= dt * (this.fast || this.seats[0]!.out ? 4 : 1)) <= 0) { if (this.turn < 0) this.street(); else this.think(); } return this.dirty; }
  paint(g: G, w: number, h: number): Zone[] {
    this.dirty = false; const C = this.h.ink, z: Zone[] = [], me = this.seats[0]!; const cloth = g.createRadialGradient(w/2,h/2,80,w/2,h/2,w*.56);
    cloth.addColorStop(0,'#13634e');cloth.addColorStop(1,'#062920');g.fillStyle = cloth; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,235,180,.35)'; g.lineWidth = 4; g.beginPath(); g.arc(w / 2, h / 2, w * .465, 0, 7); g.stroke(); const spot: [number, number][] = [[w / 2, 720], [150, 420], [w / 2, 96], [w - 150, 420]];
    this.seats.forEach((s, i) => { if (!i) return; const [x, y] = spot[i]!, up = this.state === 'show' && !s.out && this.win.length > 0 && this.seats.filter(q => !q.out).length > 1; g.globalAlpha = s.out && this.state !== 'idle' ? .4 : 1; if (s.c.length) s.c.forEach((c, k) => card(g, C, x - 74 + k * 76, y, 72, up ? c : null)); if (this.turn === i) { g.strokeStyle = '#ffd34d'; g.lineWidth = 5; g.beginPath(); g.roundRect(x - 86, y - 10, 172, 122, 14); g.stroke(); } say(g, C, s.n, x, y + 140, 28, this.win.includes(i) ? '#ffd34d' : '#fff', 700, 'center'); say(g, C, s.said || String(s.stack), x, y + 170, 23, '#d8e8c8', 600, 'center'); if (this.dealer === i) { g.fillStyle = '#fff'; g.beginPath(); g.arc(x + 104, y + 96, 16, 0, 7); g.fill(); say(g, C, 'D', x + 104, y + 104, 21, INK, 700, 'center'); } g.globalAlpha = 1; });
    for (let i = 0; i < 5; i++) { const x = w / 2 - 245 + i * 100; if (this.board[i] != null) card(g, C, x, 420, 90, this.board[i]!); else { g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 3; g.beginPath(); g.roundRect(x, 420, 90, 128, 9); g.stroke(); } } say(g, C, this.pot ? `Pot ${this.pot}` : '', w / 2, 398, 34, '#ffd34d', 700, 'center'); say(g, C, this.note, w / 2, 600, 30, '#fff', 700, 'center', 640); g.globalAlpha = me.out && this.state === 'play' ? .4 : 1; me.c.forEach((c, k) => card(g, C, w / 2 - 128 + k * 132, 632, 124, c)); g.globalAlpha = 1; if (this.dealer === 0) { g.fillStyle = '#fff'; g.beginPath(); g.arc(w / 2 + 176, 700, 18, 0, 7); g.fill(); say(g, C, 'D', w / 2 + 176, 709, 23, INK, 700, 'center'); }
    if (me.c.length > 1 && this.board.length > 2 && !me.out) say(g, C, NAMES[rankOf(strength([...me.c, ...this.board]))]!, w / 2 + 164, 770, 26, '#d8e8c8', 600); say(g, C, this.state === 'idle' ? cash(purse()) : `${me.stack} in front of you`, w / 2 - 164, 770, 26, '#d8e8c8', 600, 'right'); const y = 830, need = this.high - me.round, pot = this.pot;
    const stage = ['Preflop', 'Flop', 'Turn', 'River'][this.stage];
    say(g,C,this.state==='idle'?'Texas hold’em':`#${this.hand}  ·  ${stage}`,w/2,322,25,'#bdd6cb',600,'center');
    btn(g,C,z,684,178,152,58,this.fast?'Fast ×4':'Normal',()=>{this.fast=!this.fast;this.dirty=true;},true,this.fast,22);
    if(this.state!=='idle'){
      say(g,C,this.previous, w/2, 290, 22, '#f4d49b',600,'center',400);
      for(const [i,s] of this.seats.entries()){
        if(!s.round)continue;
        const x=[348,221,380,879][i]!, y=[698,381,238,381][i]!;
        for(let j=0;j<min(9,Math.ceil(s.round/100));j++){
          g.fillStyle=j%2?'#a83742':'#d25352';g.beginPath();g.ellipse(x,y-j*5,25,11,0,0,7);g.fill();
          g.strokeStyle='#ffddac';g.lineWidth=2;g.setLineDash([6,7]);g.stroke();g.setLineDash([]);
        }
        say(g,C,String(s.round),x,y+34,20,'#fff',700,'center');
      }
    }
    if(this.state==='play' && this.turn===0 && need>0) say(g,C,`Call ${min(need,me.stack)}  ·  ${round(100*min(need,me.stack)/(pot+min(need,me.stack)))}% of final pot`,w/2,601,25,'#ffdea4',600,'center');
    if (this.state === 'play' && this.turn === 0) { btn(g, C, z, 250, y, 180, 70, 'Fold', () => this.act('fold')); btn(g, C, z, 446, y, 208, 70, need ? `Call ${min(need, me.stack)}` : 'Check', () => this.act('call'), true, true); btn(g, C, z, 670, y, 180, 70, `Raise ${max(this.increment, round(pot * .5 / 50) * 50)}`, () => this.act('raise', round(pot * .5 / 50) * 50), me.stack > need); btn(g, C, z, 350, y + 84, 190, 60, 'Raise the pot', () => this.act('raise', pot), me.stack > need, false, 24); btn(g, C, z, 556, y + 84, 190, 60, 'All in', () => this.act('raise', me.stack), me.stack > need, false, 24); } else if (this.state !== 'play') { btn(g, C, z, w / 2 - 160, y, 320, 76, this.complete?'New tournament':this.state === 'idle' ? 'Sit in' : 'Next hand', () => this.start(), true, true, 34); if (me.stack || this.tour) btn(g, C, z, w / 2 - 130, y + 92, 260, 60, this.tour?this.complete?'Leave':'Forfeit':'Take the chips', () => this.leave(), true, false, 25); } return z;
  }
}

const candles = (g: G, C: Ink, b: Bar[], x0: number, y0: number, w: number, h: number, room = b.length): ((v: number) => number) => { const hi = max(...b.map(x => x.h)), lo = min(...b.map(x => x.l)), Y = (v: number): number => y0 + (hi - v) / (hi - lo || 1) * h, k = w / room; b.forEach((x, i) => { const c = x.c < x.o ? C.down : C.up, X = x0 + (i + .5) * k; fill(g, X - 1, Y(x.h), 2, max(2, Y(x.l) - Y(x.h)), c); fill(g, X - k * .37, Y(max(x.o, x.c)), k * .74, max(2, abs(Y(x.o) - Y(x.c))), c); }); return Y; };
/** A chart nobody has seen, for when there is no real one yet. */
export function madeUp(n = 90, r: () => number = R): Bar[] { let p = 20000, v = 0; return Array.from({ length: n }, (_, i) => { const o = p; v = v * .82 + (r() - .5) * 9; const c = o + v + (r() - .5) * 14, h = max(o, c) + r() * 9, l = min(o, c) - r() * 9; p = c; return { t: i * 60000, o, h, l, c, v: 0 }; }); }
export class Duel implements Game {
  id = 'duel'; dirty = true; private b: Bar[] = []; private l = ''; n = 0; private wait = 0; me = { d: 0, at: 0, sum: 0 }; foe = { d: 0, at: 0, sum: 0 }; state: 'idle' | 'go' | 'done' = 'idle'; private h: Host; who = 'Rocky'; constructor(h: Host) { this.h = h; }
  start(): void { const x = this.h.bars(); let b = x.b; if (b.length < 80) { b = madeUp(); this.l = 'Made-up chart'; } else { const s = floor(R() * (b.length - 75)); b = b.slice(s, s + 75); this.l = x.l; } this.b = b; this.n = 35; this.me = { d: 0, at: 0, sum: 0 }; this.foe = { d: 0, at: 0, sum: 0 }; this.state = 'go'; this.wait = 1; this.dirty = true; }
  private px(): number { return this.b[this.n - 1]!.c; } private turn(p: typeof this.me, d: number): void { if (p.d) p.sum += (this.px() - p.at) * p.d; p.d = d; p.at = this.px(); }
  go(d: number): void { if (this.state !== 'go') return; this.turn(this.me, this.me.d === d ? 0 : d); this.h.sound('tick'); this.dirty = true; } private open = (p: typeof this.me): number => p.sum + (p.d ? (this.px() - p.at) * p.d : 0);
  tick(dt: number): boolean { if (this.state !== 'go' || (this.wait -= dt) > 0) return this.dirty; this.wait = .62; if (this.n < this.b.length) { this.n++; const m = this.px() - this.b[this.n - 7]!.c, r = R(); if (r < .3) this.turn(this.foe, m > 0 ? 1 : -1); else if (r < .36) this.turn(this.foe, 0); } else { this.turn(this.me, 0); this.turn(this.foe, 0); this.state = 'done'; const w = this.me.sum > this.foe.sum; if (w) { this.h.trophy('duel'); pay(200); } this.h.sound(w ? 'win' : 'lose'); this.h.say(this.who, w ? 'Beginner’s luck. Again.' : 'You looked at the chart. I looked at you.'); } return this.dirty = true; }
  paint(g: G, w: number, h: number): Zone[] { this.dirty = false; const C = this.h.ink, z: Zone[] = []; base(g, w, h); say(g, C, 'Trading duel', 36, 56, 34, TEXT, 700); if (this.state === 'idle') { say(g, C, `Forty bars against ${this.who}`, w / 2, 230, 38, TEXT, 600, 'center'); say(g, C, 'Same hidden chart for both. Most points wins 200 chips.', w / 2, 280, 25, SOFT, 500, 'center'); btn(g, C, z, w / 2 - 130, 350, 260, 80, 'Start', () => this.start(), true, true, 34); return z; } const m = this.open(this.me), f = this.open(this.foe), d = abs(m) < 10 && abs(f) < 10 ? 2 : 0; say(g, C, `You ${m.toFixed(d)}`, w - 300, 56, 29, m < 0 ? C.down : C.up, 700, 'right'); say(g, C, `${this.who} ${f.toFixed(d)}`, w - 36, 56, 29, f < 0 ? C.down : C.up, 700, 'right'); const Y = candles(g, C, this.b.slice(0, this.n), 36, 96, w - 72, h - 236, this.b.length); if (this.me.d) { g.strokeStyle = C.accent; g.lineWidth = 3; g.setLineDash([10, 8]); g.beginPath(); g.moveTo(36, Y(this.me.at)); g.lineTo(w - 36, Y(this.me.at)); g.stroke(); g.setLineDash([]); }
    if (this.state === 'go') { btn(g, C, z, 36, h - 110, 280, 78, this.me.d > 0 ? 'Close long' : 'Buy', () => this.go(1), true, this.me.d > 0); btn(g, C, z, 340, h - 110, 280, 78, this.me.d < 0 ? 'Close short' : 'Sell', () => this.go(-1), true, this.me.d < 0); say(g, C, `${this.b.length - this.n} bars left`, w - 36, h - 60, 27, SOFT, 600, 'right'); } else { say(g, C, `${m > f ? 'You win' : m === f ? 'A draw' : this.who + ' wins'}. It was ${this.l}`, 36, h - 60, 27, TEXT, 600, 'left', 580); btn(g, C, z, w - 296, h - 110, 260, 78, 'Again', () => this.start(), true, true); } return z; }
}
export class Guess implements Game {
  id = 'guess'; dirty = true; private b: Bar[] = []; private l = ''; private n = 40; private wait = 0; pick = 0; streak = 0; state: 'idle' | 'ask' | 'show' = 'idle'; private h: Host; constructor(h: Host) { this.h = h; }
  start(): void { const x = this.h.bars(); let b = x.b; if (b.length < 60) { b = madeUp(50); this.l = 'a made-up chart'; } else { const s = floor(R() * (b.length - 46)); b = b.slice(s, s + 45); this.l = x.l; } this.b = b.slice(0, 45); this.n = 40; this.state = 'ask'; this.dirty = true; } guess(d: number): void { if (this.state !== 'ask') return; this.pick = d; this.state = 'show'; this.wait = .35; this.dirty = true; }
  tick(dt: number): boolean { if (this.state !== 'show' || this.n >= 45 || (this.wait -= dt) > 0) return this.dirty; this.n++; this.wait = .35; this.h.sound('tick'); if (this.n === 45) { const up = this.b[44]!.c - this.b[39]!.c, ok = up * this.pick > 0; this.streak = ok ? this.streak + 1 : 0; if (ok) { pay(50 * this.streak); record('guess', this.streak); if (this.streak >= 5) this.h.trophy('guess'); } this.h.sound(ok ? 'win' : 'lose'); } return this.dirty = true; }
  paint(g: G, w: number, h: number): Zone[] { this.dirty = false; const C = this.h.ink, z: Zone[] = []; base(g, w, h); say(g, C, 'Guess the candle', 36, 56, 34, TEXT, 700); say(g, C, `Streak ${this.streak}, best ${floorSave().best.guess ?? 0}`, w - 36, 54, 27, SOFT, 600, 'right'); if (this.state === 'idle') { say(g, C, 'Where do the next five candles go?', w / 2, 240, 36, TEXT, 600, 'center'); btn(g, C, z, w / 2 - 130, 340, 260, 80, 'Start', () => this.start(), true, true, 34); return z; } candles(g, C, this.b.slice(0, this.n), 36, 96, w - 72, h - 236, 45); if (this.state === 'ask') { fill(g, 36 + (w - 72) * 40 / 45, 90, (w - 72) * 5 / 45, h - 224, 'rgba(255,255,255,.05)', 8); btn(g, C, z, 36, h - 110, 430, 78, 'Up', () => this.guess(1), true, true); btn(g, C, z, w - 466, h - 110, 430, 78, 'Down', () => this.guess(-1)); } else if (this.n === 45) { const ok = (this.b[44]!.c - this.b[39]!.c) * this.pick > 0; say(g, C, `${ok ? 'Right' : 'Wrong'}. It was ${this.l}`, 36, h - 60, 29, ok ? C.up : C.down, 600, 'left', 600); btn(g, C, z, w - 296, h - 110, 260, 78, 'Next chart', () => this.start(), true, true); } return z; }
}
/** Question, right answer, two wrong ones. */
export const QUIZ: [string, string, string, string][] = [['What does one point in NQ pay per contract?', '$20', '$50', '$5'], ['And one point in MNQ?', '$2', '$20', '$0.50'], ['What does one point in ES pay per contract?', '$50', '$20', '$12.50'], ['How large is one tick in NQ?', '0.25 points', '1 point', '0.10 points'], ['When does the New York stock session open?', '9:30', '8:30', '10:00'], ['What does the VIX measure?', 'Expected S&P 500 swings', 'Trading volume', 'Interest rates'], ['When was Black Monday?', '19 October 1987', '24 October 1929', '15 September 2008'], ['How far did the Dow fall on Black Monday?', '22.6%', '12.8%', '7.7%'], ['Which tree gave the New York Stock Exchange its first agreement?', 'A buttonwood', 'An oak', 'A maple'], ['You risk 100 and make 250. What is that in R?', '2.5R', '1.5R', '250R'], ['You lose 50% of an account. What do you need to get back?', '100%', '50%', '75%'], ['What does positive gamma usually do to the market?', 'Calms the swings', 'Makes swings larger', 'Closes the options'], ['What does RTH stand for?', 'Regular trading hours', 'Real time high', 'Return to hedge'], ['What is slippage?', 'A worse fill than expected', 'A missed trade', 'A broker fee'], ['Which month code is H in futures?', 'March', 'June', 'December'], ['And which month is Z?', 'December', 'September', 'January'], ['What does a doji show?', 'Open and close nearly equal', 'A gap up', 'High volume'], ['What is a drawdown?', 'The fall from the highest point', 'A losing trade', 'A withdrawal'], ['Who sets US interest rates?', 'The FOMC', 'The SEC', 'The CME'], ['What does CPI measure?', 'Consumer prices', 'Company profits', 'Currency power'], ['Win rate 40%, winners twice the size of losers. Per trade that is', '+0.2R', '−0.2R', '0R'], ['How many E-micro contracts equal one E-mini?', '10', '5', '100'], ['What does backwardation mean?', 'Later contracts are cheaper', 'Prices fall', 'The market opens lower'], ['What is the bid?', 'The highest price a buyer offers', 'The lowest price a seller asks', 'The last trade']];
export class Quiz implements Game {
  id = 'quiz'; dirty = true; mode: 'menu' | 'quiz' | 'wait' | 'now' | 'time' = 'menu'; private q = QUIZ[0]!; private a: string[] = []; private pick = ''; streak = 0; private t = 0; ms = 0; private h: Host; private left: typeof QUIZ = []; constructor(h: Host) { this.h = h; }
  ask(): void { if (!this.left.length) this.left = [...QUIZ].sort(() => R() - .5); this.q = this.left.pop()!; this.a = this.q.slice(1).sort(() => R() - .5); this.pick = ''; this.mode = 'quiz'; this.dirty = true; } answer(s: string): void { if (this.pick) return; this.pick = s; const ok = s === this.q[1]; this.streak = ok ? this.streak + 1 : 0; if (ok) { pay(25); record('quiz', this.streak); if (this.streak >= 10) this.h.trophy('quiz'); } this.h.sound(ok ? 'win' : 'lose'); this.dirty = true; } get right(): string { return this.q[1]; }
  wait(): void { this.mode = 'wait'; this.t = 1.4 + R() * 3; this.dirty = true; } press(): void { if (this.mode === 'wait') { this.ms = -1; this.mode = 'time'; } else if (this.mode === 'now') { this.ms = round(performance.now() - this.t); this.mode = 'time'; const b = floorSave().best.react; if (!b || this.ms < b) keep(s => { s.best.react = this.ms; }); this.h.sound('win'); } this.dirty = true; }
  tick(dt: number): boolean { if (this.mode === 'wait' && (this.t -= dt) <= 0) { this.mode = 'now'; this.t = performance.now(); this.h.sound('tick'); return this.dirty = true; } return this.dirty; }
  paint(g: G, w: number, h: number): Zone[] { this.dirty = false; const C = this.h.ink, z: Zone[] = []; base(g, w, h); if (this.mode === 'menu') { say(g, C, 'Head and hands', 36, 60, 36, TEXT, 700); btn(g, C, z, 60, 190, w - 120, 110, 'Trading trivia', () => this.ask(), true, true, 38); btn(g, C, z, 60, 330, w - 120, 110, 'Reaction test', () => this.wait(), true, false, 38); say(g, C, `Best streak ${floorSave().best.quiz ?? 0}, best time ${floorSave().best.react ? floorSave().best.react + ' ms' : 'none yet'}`, w / 2, 510, 26, SOFT, 500, 'center'); return z; }
    btn(g, C, z, w - 176, 24, 140, 56, 'Menu', () => { this.mode = 'menu'; this.dirty = true; }, true, false, 25); if (this.mode === 'quiz') { say(g, C, `Streak ${this.streak}`, 36, 62, 30, SOFT, 600); let y = 150; const words = this.q[0].split(' '); let l = ''; g.font = `600 36px ${C.font}`; for (const k of words) { if (g.measureText(l + k).width > w - 90) { say(g, C, l, 40, y, 36, TEXT, 600); y += 46; l = ''; } l += k + ' '; } say(g, C, l, 40, y, 36, TEXT, 600); this.a.forEach((s, i) => { const Y = 250 + i * 88, ok = s === this.q[1]; if (this.pick) { fill(g, 40, Y, w - 80, 74, ok ? C.up : s === this.pick ? C.down : '#1a2233', 12); say(g, C, s, 66, Y + 48, 30, ok || s === this.pick ? '#0a0e18' : SOFT, 600); } else { fill(g, 40, Y, w - 80, 74, '#1a2233', 12); say(g, C, s, 66, Y + 48, 30, TEXT, 600); z.push({ x: 40, y: Y, w: w - 80, h: 74, l: s, run: () => this.answer(s) }); } }); if (this.pick) btn(g, C, z, w - 260, 520, 220, 62, 'Next', () => this.ask(), true, true, 28); return z; }
    const now = this.mode === 'now', end = this.mode === 'time'; if (!end) { fill(g, 40, 100, w - 80, h - 140, now ? C.up : '#2a1520', 18); say(g, C, now ? 'Now' : 'Wait for green', w / 2, h / 2 + 40, 64, now ? '#06130e' : TEXT, 700, 'center'); z.push({ x: 0, y: 90, w, h: h - 90, l: now ? 'Now' : 'Wait for green', run: () => this.press() }); } else { say(g, C, this.ms < 0 ? 'Too early' : `${this.ms} ms`, w / 2, 290, 84, this.ms < 0 ? C.down : TEXT, 700, 'center'); say(g, C, this.ms < 0 ? 'Entering before the signal. Sounds familiar?' : `Best ${floorSave().best.react} ms`, w / 2, 350, 28, SOFT, 500, 'center'); btn(g, C, z, w / 2 - 130, 420, 260, 78, 'Again', () => this.wait(), true, true, 32); } return z; }
}
/** Candle Run: a small candle that jumps over red ones and collects gold. */
export class Run implements Game {
  id = 'arcade'; dirty = true; state: 'idle' | 'go' | 'over' = 'idle'; y = 0; private v = 0; private jumps = 0; score = 0; private x = 0; private sp = 250; things: { x: number; w: number; h: number; k: 'red' | 'coin'; y: number }[] = []; private next = 0; private h: Host; private late = 0; constructor(h: Host) { this.h = h; }
  press(): void { if (this.state !== 'go') { if (this.state === 'over' && this.late < .5) return; this.state = 'go'; this.y = this.v = this.score = this.x = 0; this.sp = 250; this.things = []; this.next = 300; this.jumps = 0; this.dirty = true; return; } if (this.jumps < 2) { this.v = this.jumps ? 520 : 620; this.jumps++; this.h.sound('jump'); } }
  tick(dt: number): boolean { this.late += dt; if (this.state !== 'go') return this.dirty; dt = min(dt, .05); this.sp = min(620, this.sp + dt * 9); this.x += this.sp * dt; this.score += dt * 40; this.v -= 1750 * dt; this.y += this.v * dt; if (this.y <= 0) { this.y = this.v = 0; this.jumps = 0; } this.next -= this.sp * dt; if (this.next <= 0) { const c = R() < .35; this.things.push(c ? { x: 520, w: 26, h: 26, k: 'coin', y: 70 + R() * 90 } : { x: 520, w: 24 + R() * 16, h: 36 + R() * min(70, 20 + this.score * .08), k: 'red', y: 0 }); this.next = (c ? 130 : 240) + R() * 200 + this.sp * .2; }
    for (const o of this.things) o.x -= this.sp * dt; for (const o of [...this.things]) if (o.x < 106 && o.x + o.w > 74 && this.y < o.y + o.h && this.y + 46 > o.y) { if (o.k === 'coin') { this.score += 50; this.things.splice(this.things.indexOf(o), 1); this.h.sound('chip'); } else { this.state = 'over'; this.late = 0; const s = floor(this.score); record('arcade', s); pay(floor(s / 10)); if (s >= 1000) this.h.trophy('arcade'); this.h.sound('lose'); } } this.things = this.things.filter(o => o.x > -50); return this.dirty = true; }
  paint(g: G, w: number, h: number): Zone[] { this.dirty = false; const C = this.h.ink, F = h - 130; g.fillStyle = '#0a0720'; g.fillRect(0, 0, w, h); for (let l = 0; l < 3; l++) { g.fillStyle = ['#17103c', '#221555', '#321c6e'][l]!; const off = this.x * (.08 + l * .1); for (let i = -1; i < 9; i++) { const k = i + floor(off / 70), H = 60 + abs(sin(k * 12.9 + l * 4)) * (150 - l * 30); g.fillRect(i * 70 - off % 70 + l * 9, F - H, 52, H); } } fill(g, 0, F, w, h - F, '#1b1246'); fill(g, 0, F, w, 4, '#ff5a8a'); for (let i = 0; i < 12; i++) fill(g, i * 50 - this.x % 50, F + 22, 22, 4, '#3a2a80');
    for (const o of this.things) if (o.k === 'red') { fill(g, o.x + o.w / 2 - 2, F - o.h - 12, 4, 12, '#ff4d5e'); fill(g, o.x, F - o.h, o.w, o.h, '#e8303f', 4); fill(g, o.x + 3, F - o.h + 3, 5, o.h - 8, '#ffb0a8', 2); } else { const s = abs(sin(this.x * .02)); fill(g, o.x + 13 - 12 * s, F - o.y - 26, 24 * s + 2, 26, '#ffd34d', 12); } const y = F - this.y; fill(g, 88, y - 58, 4, 12, '#2fe0a0'); fill(g, 72, y - 46, 36, 42, '#20c98c', 9); fill(g, 77, y - 41, 6, 28, '#c8ffe6', 3); for (const x of [90, 100]) fill(g, x, y - 32, 5, 7, '#06130e', 2); const st = this.y > 0 ? 0 : sin(this.x * .09) * 6; fill(g, 78 + st, y - 5, 9, 5, '#0f8f62', 2); fill(g, 94 - st, y - 5, 9, 5, '#0f8f62', 2); say(g, C, String(floor(this.score)), 24, 52, 38, '#fff', 700); say(g, C, `Best ${floorSave().best.arcade ?? 0}`, w - 24, 50, 24, '#b9a8ff', 600, 'right');
    if (this.state !== 'go') { say(g, C, this.state === 'over' ? 'Stopped out' : 'Candle Run', w / 2, 190, 54, '#ffd34d', 800, 'center'); say(g, C, 'Press to jump, twice for a double', w / 2, 236, 24, '#fff', 600, 'center'); fill(g, w / 2 - 100, 270, 200, 62, '#ff5a8a', 10); say(g, C, this.state === 'over' ? 'Again' : 'Play', w / 2, 311, 32, '#1a0714', 700, 'center'); } return [{ x: 0, y: 0, w, h, l: this.state === 'go' ? 'Jump' : 'Play Candle Run', run: () => this.press() }]; }
}
void BG; void LINE;
/** Points of a dart. x and y in millimetres from the middle, y up. */
export function dartPoints(x: number, y: number): [number, string] { const d = Math.hypot(x, y); if (d < 8) return [50, 'Bull']; if (d < 19) return [25, 'Outer bull']; if (d > 171) return [0, 'Miss']; const n = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5][Math.floor(((Math.atan2(x, y) + 2 * Math.PI + Math.PI / 20) % (2 * Math.PI)) / (Math.PI / 10)) % 20]!; return d > 159 ? [n * 2, `Double ${n}`] : d > 95 && d < 109 ? [n * 3, `Treble ${n}`] : [n, String(n)]; }
