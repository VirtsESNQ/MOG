/** The three machines in the arcade, on a field of 120 by 150 dots. The machine is given which way you push and whether you press. */
const { abs, floor, max, min, sin, hypot, cos } = Math;
export const W = 120, H = 150; export type Push = { x: number; y: number; fire: boolean };
export type Dot = [x: number, y: number, w: number, h: number, c: string];
export interface Cabinet { score: number; over: boolean; lives: number; step(dt: number, p: Push, r?: () => number): string; dots(): Dot[] }
const UP = '#2fcb9a', DOWN = '#ff5a5f', GOLD = '#f0b954', SKY = '#7fa3ff', INK = '#eef2fa';
/** Bears come down in rows. Shoot them before they reach your stop. */
export class Bears implements Cabinet {
  score = 0; over = false; lives = 3; wave = 1; x = 60; foes: { x: number; y: number; k: number }[] = []; shots: { x: number; y: number; v: number }[] = []; private dir = 1; private rest = 0; private hurt = 0; private t = 0;
  constructor() { this.fill(); }
  private fill(): void { for (let r = 0; r < 4; r++) for (let c = 0; c < 7; c++) this.foes.push({ x: 14 + c * 14, y: 16 + r * 12 + min(18, this.wave * 3), k: r }); }
  step(dt: number, p: Push, r = Math.random): string {
    if (this.over) return ''; this.t += dt; this.rest -= dt; this.hurt -= dt; let s = ''; this.x = max(6, min(W - 6, this.x + p.x * 92 * dt)); if (p.fire && this.rest <= 0) { this.rest = .34; this.shots.push({ x: this.x, y: 134, v: -150 }); s = 'tick'; }
    const v = (9 + this.wave * 3 + (28 - this.foes.length) * 1.5) * this.dir * dt; if (this.foes.some(f => f.x + v < 7 || f.x + v > W - 7)) { this.dir = -this.dir; for (const f of this.foes) f.y += 4; } else for (const f of this.foes) f.x += v;
    if (this.foes.length && r() < dt * (.7 + this.wave * .22)) { const f = this.foes[floor(r() * this.foes.length)]!; this.shots.push({ x: f.x, y: f.y + 5, v: 58 + this.wave * 6 }); }
    for (const b of this.shots) { b.y += b.v * dt; if (b.v < 0) { const i = this.foes.findIndex(f => abs(f.x - b.x) < 6 && abs(f.y - b.y) < 5); if (i >= 0) { this.score += 10 * (4 - this.foes[i]!.k); this.foes.splice(i, 1); b.y = -99; s = 'pop'; } } else if (abs(b.x - this.x) < 6 && abs(b.y - 137) < 5 && this.hurt <= 0) { b.y = 999; this.hurt = 1.4; this.lives--; s = 'thud'; if (!this.lives) this.over = true; } }
    this.shots = this.shots.filter(b => b.y > 0 && b.y < H); if (this.foes.some(f => f.y > 126)) this.over = true; if (!this.foes.length) { this.wave++; this.score += 100; this.fill(); s = 'win'; } return s;
  }
  dots(): Dot[] { const d: Dot[] = [], b = floor(this.t * 3) % 2; for (const f of this.foes) { const c = f.k === 0 ? GOLD : DOWN; d.push([f.x - 4, f.y - 3, 8, 7, c], [f.x - 5, f.y - 5, 3, 3, c], [f.x + 2, f.y - 5, 3, 3, c], [f.x - 2, f.y - 1, 1, 2, '#0a0e18'], [f.x + 1, f.y - 1, 1, 2, '#0a0e18'], [f.x - 4 + b, f.y + 4, 2, 1, c], [f.x + 2 - b, f.y + 4, 2, 1, c]); } for (const s of this.shots) d.push([s.x - .5, s.y - 2, 1, 4, s.v < 0 ? INK : DOWN]); if (this.hurt <= 0 || floor(this.t * 12) % 2) d.push([this.x - 4, 134, 8, 9, UP], [this.x - .5, 130, 1, 16, UP]); d.push([0, 127, W, 1, '#ff5a5f55']); return d; }
}
/** The line follows you and grows with every coin. */
export class Worm implements Cabinet {
  score = 0; over = false; lives = 1; readonly n = 15; readonly m = 18; body: [number, number][] = [[7, 9], [6, 9], [5, 9]]; food: [number, number] = [11, 9]; private d: [number, number] = [1, 0]; private next: [number, number][] = []; private wait = 0; private was = '';
  step(dt: number, p: Push, r = Math.random): string {
    if (this.over) return ''; const want: [number, number] | null = abs(p.x) > .4 && abs(p.x) >= abs(p.y) ? [Math.sign(p.x), 0] : abs(p.y) > .4 ? [0, Math.sign(p.y)] : null, k = want ? want.join() : ''; if (want && k !== this.was) { const l = this.next.at(-1) ?? this.d; if (l[0] !== -want[0] || l[1] !== -want[1]) if (this.next.length < 2) this.next.push(want); } this.was = k;
    this.wait -= dt; if (this.wait > 0) return ''; this.wait = max(.065, .17 - this.body.length * .0028); this.d = this.next.shift() ?? this.d; const h = this.body[0]!, q: [number, number] = [h[0] + this.d[0], h[1] + this.d[1]]; if (q[0] < 0 || q[1] < 0 || q[0] >= this.n || q[1] >= this.m || this.body.slice(0, -1).some(b => b[0] === q[0] && b[1] === q[1])) { this.over = true; this.lives = 0; return 'thud'; }
    this.body.unshift(q); if (q[0] !== this.food[0] || q[1] !== this.food[1]) { this.body.pop(); return ''; } this.score += 10 + this.body.length; const free: [number, number][] = []; for (let x = 0; x < this.n; x++) for (let y = 0; y < this.m; y++) if (!this.body.some(b => b[0] === x && b[1] === y)) free.push([x, y]); if (!free.length) { this.over = true; return 'win'; } this.food = free[floor(r() * free.length)]!; return 'chip';
  }
  dots(): Dot[] { const d: Dot[] = [[this.food[0] * 8 + 2, this.food[1] * 8 + 5, 4, 4, GOLD], [this.food[0] * 8 + 1, this.food[1] * 8 + 6, 6, 2, GOLD]]; this.body.forEach(([x, y], i) => d.push([x * 8 + .5, y * 8 + 3.5, 7, 7, i ? i % 2 ? '#25a880' : UP : INK])); return d; }
}
/** A wall of candles. Keep the ball in play. */
export class Wall implements Cabinet {
  score = 0; over = false; lives = 3; level = 1; x = 60; ball = { x: 60, y: 120, vx: 0, vy: 0 }; bricks: { x: number; y: number; h: number; up: boolean }[] = []; private held = true;
  constructor() { this.fill(); }
  private fill(): void { let y = 34; for (let i = 0; i < 12; i++) { const s = sin(i * 1.7 + this.level) * 8 + sin(i * .6) * 6; for (let r = 0; r < 4; r++) this.bricks.push({ x: 5 + i * 10, y: y + s + r * 9, h: 7, up: (i * 7 + r * 3 + this.level) % 5 > 1 }); } }
  step(dt: number, p: Push): string {
    if (this.over) return ''; this.x = max(13, min(W - 13, this.x + p.x * 120 * dt)); const b = this.ball; if (this.held) { b.x = this.x; b.y = 134; if (p.fire) { this.held = false; b.vx = 24; b.vy = -74 - this.level * 6; } return ''; } let s = ''; const n = 4, h = dt / n;
    for (let i = 0; i < n; i++) { b.x += b.vx * h; b.y += b.vy * h; if (b.x < 2 || b.x > W - 2) { b.x = max(2, min(W - 2, b.x)); b.vx = -b.vx; s ||= 'tick'; } if (b.y < 2) { b.y = 2; b.vy = abs(b.vy); } if (b.vy > 0 && b.y > 136 && b.y < 141 && abs(b.x - this.x) < 14) { const v = min(150, hypot(b.vx, b.vy) * 1.02), a = (b.x - this.x) / 14 * 1.05; b.vx = v * sin(a); b.vy = -v * cos(a); s = 'tick'; } const k = this.bricks.findIndex(q => abs(q.x - b.x) < 6 && abs(q.y - b.y) < q.h / 2 + 1.5); if (k >= 0) { const q = this.bricks[k]!; if (abs(q.x - b.x) / 5 > abs(q.y - b.y) / (q.h / 2)) b.vx = abs(b.vx) * Math.sign(b.x - q.x || 1); else b.vy = abs(b.vy) * Math.sign(b.y - q.y || 1); this.bricks.splice(k, 1); this.score += q.up ? 10 : 15; s = 'pop'; } }
    if (b.y > H) { this.lives--; this.held = true; s = 'thud'; if (!this.lives) this.over = true; } if (!this.bricks.length) { this.level++; this.score += 150; this.held = true; this.fill(); s = 'win'; } return s;
  }
  dots(): Dot[] { const d: Dot[] = this.bricks.flatMap((q): Dot[] => [[q.x - 4, q.y - q.h / 2, 8, q.h, q.up ? UP : DOWN]]); d.push([this.x - 13, 138, 26, 3, SKY], [this.ball.x - 1.5, this.ball.y - 1.5, 3, 3, INK]); return d; }
}
