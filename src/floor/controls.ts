/** How you move on the floor: speeding up and stopping, jumps, a gamepad. Nothing is drawn in here, so it can be tested. Metres and seconds. */
const { hypot, abs, min, max, sign } = Math;
export const SPEED = { walk: 3.9, run: 7, duck: 1.9, thumb: 5.6 } as const, EYE = 1.62, LOW = .96, /** As high as a step you take without jumping. */ STEP = .36;
/** The next speed. Every step adds the same amount, so a tap on a key moves a little and letting go stops at once. In the air you can hardly steer. */
export function pace(x: number, z: number, wx: number, wz: number, dt: number, air = false): [number, number] {
  // Letting go in the air brakes a little, so you can land on something small
  const a = (air ? !wx && !wz ? 15 : 13 : !wx && !wz ? 36 : 44) * dt, dx = wx - x, dz = wz - z, d = hypot(dx, dz);
  return d <= a ? [wx, wz] : [x + dx / d * a, z + dz / d * a];
}
/** One report of the mouse. Some mice report a single jump across the whole desk now and then, which is left out. Fast turns are kept. */
export const flick = (v: number, before: number): number => !Number.isFinite(v) || abs(v) > 260 && abs(v) > 12 * (abs(before) + 8) ? 0 : max(-900, min(900, v));
/** A jump that forgives: the key counts shortly before you land and shortly after you have left an edge. A short press jumps lower. */
export class Leap {
  /** Height of the feet, and how fast they rise. */ at = 0; up = 0; private late = 0; private want = 0; private cut = false;
  press(): void { this.want = .13; } let(): void { this.cut = true; }
  reset(at = 0): void { this.at = at; this.up = this.late = this.want = 0; this.cut = false; }
  /** Returns how hard you have landed, 0 when you have not. */
  step(dt: number, ground: number, g = 1, free = true): number {
    const on = this.at <= ground + .001 && this.up <= 0; this.want -= dt; this.late = on ? .1 : this.late - dt;
    if (this.want > 0 && this.late > 0 && free) { this.up = 4.9 * (g < 1 ? .8 : 1); this.want = this.late = 0; this.cut = false; this.at = max(this.at, ground) + .002; return 0; }
    if (on) { this.at = ground; this.up = 0; return 0; }
    if (this.cut && this.up > 1.6) this.up = 1.6; this.cut = false; this.up -= (this.up > 0 ? 13.5 : 17) * g * dt; this.at += this.up * dt;
    if (this.at <= ground && this.up <= 0) { const v = -this.up; this.at = ground; this.up = 0; return v; } return 0;
  }
  get flying(): boolean { return this.up !== 0 || this.late < .09; }
}
/** The sticks rest inside a small circle and answer gently near the middle. */
export function stick(x: number, y: number, dead = .15): [number, number] { const n = hypot(x, y); if (n < dead) return [0, 0]; const k = ((min(1, n) - dead) / (1 - dead)) ** 1.6 / n; return [x * k, y * k]; }
export type PadState = { move: [number, number]; look: [number, number]; held: Set<number>; hit: Set<number> };
/** Any gamepad with the usual layout: 0 is the lowest of the four buttons, 7 the right trigger. */
export class Pad {
  private was = new Set<number>(); on = false;
  read(): PadState | null {
    if (!this.on || typeof navigator === 'undefined' || !navigator.getGamepads) return null; const g = [...navigator.getGamepads()].find(x => x?.connected && x.axes.length > 3); if (!g) return null;
    const held = new Set<number>(); g.buttons.forEach((b, i) => { if (b.pressed || b.value > .4) held.add(i); }); const hit = new Set([...held].filter(i => !this.was.has(i))); this.was = held;
    return { move: stick(g.axes[0]!, g.axes[1]!), look: stick(g.axes[2]!, g.axes[3]!), held, hit };
  }
}
export const turnBy = (v: number): number => sign(v) * abs(v) * 3.1;
/** All keys, as they stand on the card. */
export const KEYS: [string[], string, string][] = [
  [['W', 'A', 'S', 'D'], 'Walk', 'Left stick'], [['Mouse'], 'Look around', 'Right stick'], [['Shift'], 'Run, or tap W twice', 'Press left stick'], [['Space'], 'Jump, hold for higher', 'A'], [['C'], 'Crouch', 'Press right stick'],
  [['E', 'Click'], 'Use what you look at', 'X'], [['Right click', 'Z'], 'Look closer', 'Left trigger'], [['Tab'], 'Go somewhere', 'View'], [['P'], 'Phone', 'Y'], [['I'], 'Inventory', 'Up'],
  [['1', '9'], 'Take a tool, or play a game', 'Bumpers'], [['Q'], 'Put away', 'B'], [['V'], 'See the floor from above', 'Down'], [['H'], 'This card', ''], [['Esc'], 'Menu and free mouse', 'Menu'],
];
