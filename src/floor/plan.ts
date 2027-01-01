/** The plan of the whole storey: rooms, walls with their openings, lamps, and how to get from one place to another. Metres, north is -z, the city lies in the west. No drawing in here, so it can be tested. */
const { max, min, abs, hypot, floor, ceil, round, cos, sin, PI } = Math;
/** x0, z0, x1, z1 and how high it is. */
export type Block = [number, number, number, number, number?];
/** The long trading benches in the back of the hall: desk beside desk, from the middle aisle almost to the walls. */
export const BENCH = { x: [2.9, 4.72, 6.54, 8.36, 10.18].flatMap(x => [-x, x]), z: [-10.4, -13.15, -15.9, -18.65, -21.4] };
export const X0 = -14, X1 = 42, Z0 = -24, Z1 = 32, H = 5, DOOR = 3.1;
export type RoomId = 'hall' | 'desks' | 'street' | 'lounge' | 'office' | 'war' | 'news' | 'server' | 'vault' | 'cinema' | 'games' | 'range' | 'library' | 'club';
export type Lamp = { x: number; z: number; c?: [number, number, number]; k?: number; /** bar hangs from the ceiling, spot sits in it, none is light without a lamp. */ as?: 'bar' | 'spot' | 'none' };
export type Room = { id: RoomId; l: string; at: Block[]; floor: 'stone' | 'rug' | 'wood' | 'dark' | 'none'; /** How long its echo is, 0 to 1. */ echo: number; lamps: Lamp[] };
const W: [number, number, number] = [1, .78, .52], C: [number, number, number] = [.62, .78, 1], N: [number, number, number] = [1, .9, .76], grid = (xs: number[], zs: number[], o: Partial<Lamp> = {}): Lamp[] => xs.flatMap(x => zs.map(z => ({ x, z, ...o })));
export const ROOMS: Room[] = [
  { id: 'hall', l: 'Main floor', at: [[-14, Z0, 14, 10]], floor: 'none', echo: .5, lamps: ([[-9, -21], [0, -21], [9, -21], [-9, -16], [0, -16], [9, -16], [-9.4, -12], [0, -12], [9.4, -12], [-9.4, -6.5], [-9.4, 0], [-9.4, 6.4], [0, -7], [0, 7.2], [9.4, -6.5], [9.4, 0], [9.4, 6.4], [-4.4, -2.4], [4.4, -2.4], [-4.4, 2.2], [4.4, 2.2]] as [number, number][]).map(([x, z]) => ({ x, z })) },
  { id: 'desks', l: 'Departments', at: [[14, Z0, 42, 10]], floor: 'rug', echo: .5, lamps: grid([18.2, 24, 30, 36.6], [-21, -16, -12, -6.4, .4, 6.8]) },
  { id: 'street', l: 'Boulevard', at: [[-2, 10, 6, 21], [6, 17, 42, 21], [24, 10, 28, 17]], floor: 'stone', echo: .8, lamps: [...grid([-.2, 4.2], [11.6, 19.2], { as: 'spot', k: 1, c: W }), ...grid([9, 14, 19, 26, 32, 38], [19], { as: 'spot', k: 1.05, c: W }), { x: 26, z: 13, as: 'spot', k: 1, c: W }] },
  { id: 'lounge', l: 'Cigar lounge', at: [[-14, 10, -2, 20]], floor: 'wood', echo: .15, lamps: [...grid([-11, -5], [12.4, 17.4], { as: 'spot', k: .72, c: [1, .66, .38] })] },
  { id: 'office', l: 'Your office', at: [[-14, 20, -2, 32]], floor: 'wood', echo: .25, lamps: grid([-10.5, -5.5], [23, 29], { as: 'spot', k: 1, c: W }) },
  { id: 'war', l: 'War room', at: [[6, 10, 15, 17]], floor: 'dark', echo: .2, lamps: [{ x: 10.5, z: 13.6, as: 'none', k: .9, c: [.3, .6, 1] }, ...grid([7.4, 13.6], [16], { as: 'spot', k: .4, c: C })] },
  { id: 'news', l: 'Newsroom', at: [[15, 10, 24, 17]], floor: 'dark', echo: .15, lamps: [...grid([17.2, 21.8], [12.6], { k: 1.1 }), { x: 19.5, z: 15.6, as: 'spot', k: .4, c: C }] },
  { id: 'server', l: 'Server room', at: [[28, 10, 35, 17]], floor: 'dark', echo: .6, lamps: grid([29.8, 33.2], [13.5], { as: 'bar', k: .8, c: [.45, .8, 1] }) },
  { id: 'vault', l: 'Vault', at: [[35, 10, 42, 17]], floor: 'stone', echo: .9, lamps: grid([37, 40], [12.4, 15], { as: 'spot', k: 1.1, c: [1, .8, .42] }) },
  { id: 'cinema', l: 'Cinema', at: [[6, 21, 16, 32]], floor: 'rug', echo: .05, lamps: [{ x: 11, z: 30.4, as: 'none', k: .4, c: [.6, .7, 1] }, ...grid([7.2, 14.8], [23.4], { as: 'spot', k: .5, c: [1, .5, .3] })] },
  { id: 'games', l: 'Games room', at: [[16, 21, 29, 32]], floor: 'rug', echo: .3, lamps: [...grid([19.2, 25.6], [24.4], { k: 1.1, c: W }), ...grid([18.4, 22.5, 26.6], [29.2], { as: 'spot', k: 1, c: [1, .74, .9] })] },
  { id: 'range', l: 'Armoury and range', at: [[29, 21, 42, 32]], floor: 'dark', echo: .7, lamps: [...grid([33, 38], [23.2], { k: 1 }), ...grid([32.5, 35.5, 38.5], [29.6], { as: 'spot', k: 1.3 })] },
  { id: 'library', l: 'Library', at: [[-2, 21, 6, 27]], floor: 'wood', echo: .1, lamps: grid([0, 4], [24], { as: 'spot', k: 1, c: [1, .74, .46] }) },
  { id: 'club', l: 'Secret club', at: [[-2, 27, 6, 32]], floor: 'dark', echo: .3, lamps: [{ x: 2, z: 29.6, as: 'bar', k: 1, c: [1, .5, .36] }] },
];
export type Wall = { /** x: the wall stands at one x and runs along z. */ dir: 'x' | 'z'; at: number; from: number; to: number; gaps: [number, number][]; glass?: boolean; room?: RoomId };
export const WALLS: Wall[] = [
  { dir: 'x', at: 14.2, from: Z0 - .3, to: 10.3, gaps: [[.6, 4.4]] }, { dir: 'z', at: 10.2, from: -14, to: 14.3, gaps: [[-1.6, 3.4]] }, { dir: 'z', at: 10.2, from: 14.3, to: 42, gaps: [[24.6, 27.4]] },
  { dir: 'z', at: Z0 - .2, from: 14, to: 42, gaps: [] }, { dir: 'x', at: 42, from: Z0, to: 32, gaps: [] }, { dir: 'z', at: 32, from: -14, to: 42, gaps: [] },
  { dir: 'x', at: -2, from: 10, to: 32, gaps: [[13, 17]] }, { dir: 'z', at: 20, from: -14, to: -2, gaps: [[-9.4, -6.8]] },
  { dir: 'x', at: 6, from: 10, to: 17, gaps: [[12.2, 14.8]] }, { dir: 'z', at: 17, from: 6, to: 15, gaps: [], glass: true }, { dir: 'x', at: 15, from: 10, to: 17, gaps: [] }, { dir: 'z', at: 17, from: 15, to: 24, gaps: [[18, 21]] },
  { dir: 'x', at: 24, from: 10, to: 17, gaps: [] }, { dir: 'x', at: 28, from: 10, to: 17, gaps: [] }, { dir: 'z', at: 17, from: 28, to: 42, gaps: [[30.4, 32.6], [37.4, 39.6]] }, { dir: 'x', at: 35, from: 10, to: 17, gaps: [] },
  { dir: 'z', at: 21, from: -2, to: 42, gaps: [[.4, 3.6], [9.6, 12.4], [20.4, 24.6], [34, 37]] }, { dir: 'x', at: 6, from: 21, to: 32, gaps: [] }, { dir: 'x', at: 16, from: 21, to: 32, gaps: [] }, { dir: 'x', at: 29, from: 21, to: 32, gaps: [] },
  { dir: 'z', at: 27, from: -2, to: 6, gaps: [[3.4, 4.9]] },
];
export const THICK = .2;
/** The parts of a wall that stand: whole height beside an opening, the piece above it apart. */
export const parts = (w: Wall): { a: number; b: number }[] => { const r: { a: number; b: number }[] = []; let a = w.from; for (const [g0, g1] of [...w.gaps].sort((p, q) => p[0] - q[0])) { if (g0 > a) r.push({ a, b: g0 }); a = g1; } if (w.to > a) r.push({ a, b: w.to }); return r; };
export const wallBlocks = (l: Wall[] = WALLS): Block[] => l.flatMap(w => parts(w).map(({ a, b }): Block => w.dir === 'x' ? [w.at - THICK / 2, a, w.at + THICK / 2, b, H] : [a, w.at - THICK / 2, b, w.at + THICK / 2, H]));
export const roomAt = (x: number, z: number): RoomId | null => { for (const r of ROOMS) for (const b of r.at) if (x >= b[0] && x < b[2] && z >= b[1] && z < b[3]) return r.id; return null; };
export const roomOf = (id: RoomId): Room => ROOMS.find(r => r.id === id)!;
/** Which rooms can be seen from a spot: rays through the openings all the way round. Glass lets them through. */
export class Sight {
  private nx = round((X1 - X0) / .25); private nz = round((Z1 - Z0) / .25); private g = new Int8Array(this.nx * this.nz).fill(-1);
  constructor() { const { nx, nz, g } = this; ROOMS.forEach((r, k) => { for (const b of r.at) for (let j = round((b[1] - Z0) * 4); j < round((b[3] - Z0) * 4); j++) g.fill(k, j * nx + round((b[0] - X0) * 4), j * nx + round((b[2] - X0) * 4)); }); for (const b of wallBlocks(WALLS.filter(w => !w.glass))) for (let j = max(0, floor((b[1] - Z0) * 4)); j < min(nz, ceil((b[3] - Z0) * 4)); j++) for (let i = max(0, floor((b[0] - X0) * 4)); i < min(nx, ceil((b[2] - X0) * 4)); i++) g[j * nx + i] = -2; }
  from(x: number, z: number, rays = 240): Set<RoomId> { const s = new Set<number>(), { nx, nz, g } = this, X = (x - X0) * 4, Z = (z - Z0) * 4; for (let q = 0; q < rays; q++) { const dx = cos(q / rays * 2 * PI), dz = sin(q / rays * 2 * PI); let i = X, j = Z; for (;;) { const I = floor(i), J = floor(j); if (I < 0 || J < 0 || I >= nx || J >= nz) break; const w = g[J * nx + I]!; if (w === -2) break; if (w >= 0) s.add(w); i += dx; j += dz; } } return new Set([...s].map(k => ROOMS[k]!.id)); }
}
/** Does something stand between two points? */
export function clear(x0: number, z0: number, x1: number, z1: number, l: Block[], pad = 0): boolean {
  const dx = x1 - x0, dz = z1 - z0; for (const b of l) { let a = 0, e = 1; const cut = (p: number, d: number, lo: number, hi: number): boolean => { if (abs(d) < 1e-9) return p > lo && p < hi; const u = (lo - p) / d, v = (hi - p) / d; a = max(a, min(u, v)); e = min(e, max(u, v)); return a < e; }; if (cut(x0, dx, b[0] - pad, b[2] + pad) && cut(z0, dz, b[1] - pad, b[3] + pad)) return false; } return true;
}
/** Ways round desks and through doors. The shortest one on a grid of half metres, then straightened. */
export class Nav {
  private s = .5; private nx = round((X1 - X0) / .5); private nz = round((Z1 - Z0) / .5); private shut: Uint8Array; private l: Block[];
  constructor(l: Block[], r = .27) { this.l = l; this.shut = new Uint8Array(this.nx * this.nz); for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) { const x = X0 + (i + .5) * this.s, z = Z0 + (j + .5) * this.s; if (!roomAt(x, z) || l.some(b => x > b[0] - r && x < b[2] + r && z > b[1] - r && z < b[3] + r)) this.shut[j * this.nx + i] = 1; } }
  private near(x: number, z: number): number { const i = max(0, min(this.nx - 1, floor((x - X0) / this.s))), j = max(0, min(this.nz - 1, floor((z - Z0) / this.s))), home = roomAt(x, z); let best = -1, d = 1e9; for (let r = 0; r < 9; r++) { for (let q = j - r; q <= j + r; q++) for (let p = i - r; p <= i + r; p++) { if (max(abs(p - i), abs(q - j)) !== r || p < 0 || q < 0 || p >= this.nx || q >= this.nz || this.shut[q * this.nx + p]) continue; const X = X0 + (p + .5) * this.s, Z = Z0 + (q + .5) * this.s; if (home && roomAt(X, Z) !== home) continue; const e = hypot(X - x, Z - z); if (e < d) { d = e; best = q * this.nx + p; } } if (best >= 0) return best; } return best; }
  open(x: number, z: number): boolean { const i = floor((x - X0) / this.s), j = floor((z - Z0) / this.s); return i >= 0 && j >= 0 && i < this.nx && j < this.nz && !this.shut[j * this.nx + i]; }
  /** Corners on the way, the goal last. Null when there is no way. */
  way(x0: number, z0: number, x1: number, z1: number): [number, number][] | null {
    const a = this.near(x0, z0), b = this.near(x1, z1), n = this.nx; if (a < 0 || b < 0) return null; const from = new Int32Array(this.shut.length).fill(-1), cost = new Float32Array(this.shut.length).fill(1e9), bx = b % n, bz = floor(b / n), h = (i: number): number => { const dx = abs(i % n - bx), dz = abs(floor(i / n) - bz); return max(dx, dz) + .414 * min(dx, dz); };
    const Q: [number, number][] = [[h(a), a]], push = (e: [number, number]): void => { Q.push(e); let i = Q.length - 1; while (i) { const p = (i - 1) >> 1; if (Q[p]![0] <= Q[i]![0]) break; [Q[p], Q[i]] = [Q[i]!, Q[p]!]; i = p; } }, pop = (): number => { const t = Q[0]![1], e = Q.pop()!; if (Q.length) { Q[0] = e; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= Q.length) break; if (c + 1 < Q.length && Q[c + 1]![0] < Q[c]![0]) c++; if (Q[i]![0] <= Q[c]![0]) break; [Q[c], Q[i]] = [Q[i]!, Q[c]!]; i = c; } } return t; }; cost[a] = 0; from[a] = a;
    while (Q.length) { const c = pop(); if (c === b) break; const cx = c % n, cz = floor(c / n); for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dz) continue; const x = cx + dx, z = cz + dz; if (x < 0 || z < 0 || x >= n || z >= this.nz) continue; const i = z * n + x; if (this.shut[i] || dx && dz && (this.shut[cz * n + x] || this.shut[z * n + cx])) continue; const g = cost[c]! + (dx && dz ? 1.414 : 1); if (g < cost[i]! - 1e-4) { cost[i] = g; from[i] = c; push([g + h(i), i]); } } }
    if (from[b]! < 0) return null; const p: [number, number][] = []; for (let i = b; ; i = from[i]!) { p.push([X0 + (i % n + .5) * this.s, Z0 + (floor(i / n) + .5) * this.s]); if (i === a) break; } p.reverse(); const out: [number, number][] = []; let k = 0; while (k < p.length - 1) { let m = p.length - 1; while (m > k + 1 && !clear(p[k]![0], p[k]![1], p[m]![0], p[m]![1], this.l, .26)) m--; out.push(p[m]!); k = m; } out.push([x1, z1]); return out;
  }
}
/** The twelve departments: where their island stands and what hangs above it. */
export type Dept = { id: string; l: string; x: number; z: number; mk: string[] };
export const DEPTS: Dept[] = ([['futures', 'Futures', ['@ND.1', '@SP.1', '@DJ.1', '@TFS.1']], ['options', 'Options', ['.VIX', '.VXN', 'QQQ', 'SPY']], ['equities', 'Equities', ['NVDA', 'AAPL', 'TSLA', 'MSFT']], ['crypto', 'Crypto', ['BTC.CM=', 'ETH.CM=', 'SOL.CM=', 'XRP.CM=']], ['forex', 'Forex', ['EUR=', 'GBP=', 'JPY=', '.DXY']], ['commodities', 'Commodities', ['@GC.1', '@CL.1', '@SI.1', '@NG.1']], ['rates', 'Fixed income', ['US10Y', 'US2Y', 'US30Y', '@TY.1']], ['macro', 'Macro research', ['.DXY', 'US10Y', '@GC.1', '.SPX']], ['quant', 'Quant', ['.VIX', '@ND.1', 'SMH', 'IWM']], ['risk', 'Risk management', ['.VIX', '@SP.1', '@TY.1', '.DXY']], ['intel', 'Intelligence', ['@CL.1', '@GC.1', '.HSI', '.GDAXI']], ['prop', 'Prop trading', ['@ND.1', '@ND.1', '@SP.1', '@GC.1']]] as [string, string, string[]][]).map(([id, l, mk], i) => ({ id, l, mk, x: [18, 23.4, 30.4, 37.2][i % 4]!, z: [-6.6, -1.7, 6.9][floor(i / 4)]! }));
