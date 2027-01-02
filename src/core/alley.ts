/** Ten pins, one ball and the real way to count. */
const { hypot, abs, max } = Math;
export type Pin = { x: number; z: number; vx: number; vz: number; down: boolean };
/** Where the head pin stands, half the width of the lane, and how far it is to roll. */
export const HEAD = -9.2, HALF = .84, FOUL = 7.4;
const RB = .17, RP = .085, MB = 6.8, MP = 1.55;
export const rack = (): Pin[] => { const r: Pin[] = []; for (let i = 0; i < 4; i++) for (let j = 0; j <= i; j++) r.push({ x: (j - i / 2) * .42, z: HEAD - i * .364, vx: 0, vz: 0, down: false }); return r; };
type Move = { x: number; z: number; vx: number; vz: number };
/** Two round things meet. Returns how hard. */
function hit(a: Move, b: Move, r: number, ma: number, mb: number): number { const dx = b.x - a.x, dz = b.z - a.z, d = hypot(dx, dz); if (d >= r || d < 1e-6) return 0; const nx = dx / d, nz = dz / d, v = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz, over = r - d, q = ma + mb; a.x -= nx * over * mb / q; a.z -= nz * over * mb / q; b.x += nx * over * ma / q; b.z += nz * over * ma / q; if (v <= 0) return 0; const j = 1.72 * v * ma * mb / q; a.vx -= j * nx / ma; a.vz -= j * nz / ma; b.vx += j * nx / mb; b.vz += j * nz / mb; return v; }
export class Roll {
  x: number; z = FOUL; vx: number; vz: number; hook: number; gutter = false; t = 0; pins: Pin[]; loud = 0;
  constructor(pins: Pin[], x: number, aim: number, speed = 9, hook = 0) { this.pins = pins; this.x = x; const d = FOUL - HEAD; this.vz = -speed; this.vx = (aim - x - hook * .5 * (d / speed) ** 2 * .42) / d * speed; this.hook = hook; }
  get done(): boolean { return this.t > 5.5 || (this.z < HEAD - 2.2 && this.t > 2.6 && this.pins.every(p => hypot(p.vx, p.vz) < .06)); }
  step(dt: number): void {
    this.t += dt; this.loud = 0; const n = max(1, Math.ceil(dt / .004)), h = dt / n;
    for (let s = 0; s < n; s++) {
      if (!this.gutter && this.z > HEAD) this.vx += this.hook * (this.z < 0 ? .84 : 0) * h; this.x += this.vx * h; this.z += this.vz * h; if (!this.gutter && abs(this.x) > HALF) { this.gutter = true; this.x = Math.sign(this.x) * (HALF + .13); this.vx = 0; }
      for (const p of this.pins) { if (!this.gutter) { const v = hit(this, p, RB + (p.down ? .12 : RP), MB, MP); if (v > .2) { p.down = true; this.loud = max(this.loud, v); } } }
      for (let i = 0; i < this.pins.length; i++) for (let j = i + 1; j < this.pins.length; j++) { const a = this.pins[i]!, b = this.pins[j]!; if (!a.vx && !a.vz && !b.vx && !b.vz) continue; const v = hit(a, b, a.down || b.down ? .235 : 2 * RP, MP, MP); if (v > .28) { a.down = b.down = true; this.loud = max(this.loud, v * .6); } }
      for (const p of this.pins) { p.x += p.vx * h; p.z += p.vz * h; const k = Math.exp(-h * (p.down ? 1.9 : 9)); p.vx *= k; p.vz *= k; if (abs(p.x) > HALF + .2) { p.down = true; p.vx *= .5; p.x = Math.sign(p.x) * (HALF + .2); } }
    }
  }
}
/** The ten frames of a game and what they are worth. A frame that waits for the next balls has no total yet. */
export function frames(rolls: number[]): { balls: number[]; total: number | null }[] {
  const r: { balls: number[]; total: number | null }[] = []; let i = 0, sum: number | null = 0; for (let f = 0; f < 10 && i < rolls.length; f++) { const a = rolls[i]!, b = rolls[i + 1], c = rolls[i + 2], strike = a === 10, spare = !strike && b !== undefined && a + b === 10, last = f === 9, n = last ? (strike || spare ? 3 : 2) : strike ? 1 : 2, need = strike || spare ? c : b; sum = sum === null || need === undefined ? null : sum + a + b! + (strike || spare ? c! : 0); r.push({ balls: rolls.slice(i, i + n), total: sum }); i += n; } return r;
}
/** How many pins stand before the next ball, or 0 when the game is over. */
export function standing(rolls: number[]): number { const f = frames(rolls); if (!f.length) return 10; const l = f.at(-1)!, b = l.balls, s = b.reduce((x, y) => x + y, 0); if (f.length < 10) return b.length === 2 || b[0] === 10 ? 10 : 10 - b[0]!; if (b.length === 1) return b[0] === 10 ? 10 : 10 - b[0]!; if (b.length === 2) return s < 10 ? 0 : b[0] === 10 && b[1]! < 10 ? 10 - b[1]! : 10; return 0; }
