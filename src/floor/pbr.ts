/** Real surfaces for the Trading Floor: grain, weave, pores and scratches as normal, roughness and colour detail. Everything is worked out on this computer, nothing is loaded. */
import * as T from 'three';
export type Surf = 'wood' | 'brushed' | 'leather' | 'carpet' | 'stone' | 'plaster' | 'cloth' | 'skin' | 'plastic';
/** s: repeats per metre, n: depth of the relief, r: how much the shine varies, a: how much the colour varies, local: sticks to the thing and not to the room, turn: the grain runs upwards. */
export type Detail = { k: Surf; s: number; n: number; r: number; a: number; local?: boolean; turn?: boolean };
const N = 256, { floor, abs, min, max, sin, cos, PI, hypot } = Math;
const hash = (x: number, y: number, s: number): number => { let h = (x * 374761393 + y * 668265263 + s * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Smooth noise with `a` by `b` cells that repeats without a seam. */
const noise = (u: number, v: number, a: number, b: number, s: number): number => { const x = u * a, y = v * b, i = floor(x), j = floor(y), f = x - i, g = y - j, p = f * f * (3 - 2 * f), q = g * g * (3 - 2 * g), h = (m: number, n: number): number => hash(((m % a) + a) % a, ((n % b) + b) % b, s); return (h(i, j) * (1 - p) + h(i + 1, j) * p) * (1 - q) + (h(i, j + 1) * (1 - p) + h(i + 1, j + 1) * p) * q; };
/** Distance to the nearest and second nearest of scattered points: cells like leather or pores. */
const cells = (u: number, v: number, n: number, s: number): [number, number, number] => { const x = u * n, y = v * n, i = floor(x), j = floor(y); let a = 9, b = 9, id = 0; for (let m = -1; m < 2; m++) for (let k = -1; k < 2; k++) { const X = ((i + m) % n + n) % n, Y = ((j + k) % n + n) % n, d = hypot(i + m + hash(X, Y, s) - x, j + k + hash(X, Y, s + 7) - y); if (d < a) { b = a; a = d; id = hash(X, Y, s + 3); } else if (d < b) b = d; } return [a, b, id]; };
/** Height, roughness and colour of one point, each from 0 to 1. */
const MAKE: Record<Surf, (u: number, v: number) => [number, number, number]> = {
  wood: (u, v) => { const w = v + .035 * sin(2 * PI * u) * noise(u, v, 2, 3, 1) + .02 * noise(u, v, 3, 5, 2), g = noise(u, w, 2, 22, 3), f = noise(u, w, 5, 90, 4), pore = max(0, noise(u, v, 12, 120, 5) - .68) * 2.6, k = g * .62 + f * .38; return [k * .55 + .35 - pore * .6, .35 + k * .4 + pore * .4, .12 + k * .85 - pore * .45]; },
  brushed: (u, v) => { const k = noise(u, v, 2, 128, 1) * .6 + noise(u, v, 4, 60, 2) * .4, dirt = noise(u, v, 4, 4, 3); return [k, .3 + k * .25 + dirt * .35, .45 + (k - .5) * .25]; },
  leather: (u, v) => { const [a, b, id] = cells(u, v, 26, 1), e = min(1, (b - a) * 2.4), wear = noise(u, v, 3, 3, 4); return [e * .8 + id * .12 + noise(u, v, 90, 90, 2) * .08, .62 - e * .25 + wear * .25, .28 + e * .25 + wear * .2]; },
  carpet: (u, v) => { const [a, , id] = cells(u, v, 52, 5), l = noise(u, v, 128, 128, 2); return [(1 - min(1, a * 1.25)) * .8 + l * .2, .5, .2 + (1 - min(1, a)) * .42 + id * .25]; },
  stone: (u, v) => { const f = noise(u, v, 5, 5, 1) * .5 + noise(u, v, 15, 15, 2) * .3 + noise(u, v, 60, 60, 3) * .2, [a] = cells(u, v, 9, 8), pit = max(0, .14 - a) * 3; return [f * .5 + .3 - pit, .2 + f * .65 + pit, .5 + (f - .5) * .4 - pit * .6]; },
  plaster: (u, v) => { const f = noise(u, v, 34, 34, 1) * .5 + noise(u, v, 78, 78, 2) * .3 + noise(u, v, 8, 8, 3) * .2; return [f, .4 + f * .2, .4 + noise(u, v, 4, 4, 5) * .2]; },
  cloth: (u, v) => { const n = 32, x = u * n, y = v * n, over = (floor(x) + floor(y)) % 2, a = abs(sin(PI * x)), b = abs(sin(PI * y)), h = over ? a * (.55 + .45 * b) : b * (.55 + .45 * a); return [h * .9 + noise(u, v, 128, 128, 3) * .1, .5, .25 + h * .35 + hash(floor(over ? x : x + 99), floor(over ? y + 99 : y) % n, 4) * .15]; },
  skin: (u, v) => { const [a, b] = cells(u, v, 34, 2), e = min(1, (b - a) * 2), m = noise(u, v, 5, 5, 6); return [e * .7 + noise(u, v, 20, 20, 1) * .3, .6 - e * .15 + m * .2, .35 + e * .1 + m * .25]; },
  plastic: (u, v) => { const f = noise(u, v, 110, 110, 1) * .6 + noise(u, v, 50, 50, 2) * .4; return [f, .4 + noise(u, v, 6, 6, 3) * .25, .5]; },
};
const made = new Map<Surf, T.DataTexture>();
export function surface(k: Surf): T.DataTexture {
  const had = made.get(k); if (had) return had; const d = new Uint8Array(N * N * 4), h = new Float32Array(N * N), c = (v: number): number => max(0, min(255, Math.round(v * 255)));
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const [a, r, t] = MAKE[k]((i + .5) / N, (j + .5) / N), q = j * N + i; h[q] = a; d[q * 4 + 2] = c(r); d[q * 4 + 3] = c(t); }
  // Every relief uses the whole range, so that `n` means the same for all of them.
  let top = 0; const X = new Float32Array(N * N), Y = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const q = j * N + i; X[q] = h[j * N + (i + N - 1) % N]! - h[j * N + (i + 1) % N]!; Y[q] = h[((j + N - 1) % N) * N + i]! - h[((j + 1) % N) * N + i]!; top += abs(X[q]!) + abs(Y[q]!); }
  const g = .28 / (top / N / N || 1); for (let q = 0; q < N * N; q++) { d[q * 4] = c(.5 + X[q]! * g * .5); d[q * 4 + 1] = c(.5 + Y[q]! * g * .5); }
  const t = new T.DataTexture(d, N, N, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; made.set(k, t); return t;
}
/** Small devices look at one side only instead of three. */
export const lite = { on: false };
/** Adds the relief to a shader that is about to be built. */
export function relief(s: { uniforms: Record<string, T.IUniform>; vertexShader: string; fragmentShader: string }, q: Detail): void {
  s.uniforms.pbrT = { value: surface(q.k) }; s.uniforms.pbrS = { value: new T.Vector4(q.s, q.n, q.r, q.a) };
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPb;varying vec3 vPn;').replace('#include <project_vertex>', `#include <project_vertex>\nvPb=${q.local ? 'transformed' : '(modelMatrix*vec4(transformed,1.)).xyz'};vPn=objectNormal;`);
  const a = q.turn ? ['yz', 'zx', 'yx'] : ['zy', 'xz', 'xy'], back = q.turn ? ['vec3(0.,X.x,X.y)', 'vec3(Y.y,0.,Y.x)', 'vec3(Z.y,Z.x,0.)'] : ['vec3(0.,X.y,X.x)', 'vec3(Y.x,0.,Y.y)', 'vec3(Z.x,Z.y,0.)'];
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vPb;varying vec3 vPn;uniform sampler2D pbrT;uniform vec4 pbrS;${q.local ? 'uniform mat3 normalMatrix;' : ''}`).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 pn=${q.local ? 'normalize(vPn)' : 'inverseTransformDirection(normal,viewMatrix)'},bl=pow(abs(pn),vec3(6.));bl/=bl.x+bl.y+bl.z;vec3 P=vPb*pbrS.x;
${lite.on ? `bl=step(vec3(max(bl.x,max(bl.y,bl.z))),bl);vec2 uv=bl.x>.5?P.${a[0]}:bl.y>.5?P.${a[1]}:P.${a[2]};vec4 X=texture2D(pbrT,uv),Y=X,Z=X;` : `vec4 X=texture2D(pbrT,P.${a[0]}),Y=texture2D(pbrT,P.${a[1]}),Z=texture2D(pbrT,P.${a[2]});`}
vec4 mx=X*bl.x+Y*bl.y+Z*bl.z;X=X*2.-1.;Y=Y*2.-1.;Z=Z*2.-1.;
pn=normalize(pn+pbrS.y*(${back[0]}*bl.x+${back[1]}*bl.y+${back[2]}*bl.z));
normal=normalize(${q.local ? 'normalMatrix*pn' : '(viewMatrix*vec4(pn,0.)).xyz'});
roughnessFactor=clamp(roughnessFactor+(mx.b-.5)*pbrS.z,.05,1.);diffuseColor.rgb*=max(0.,1.+(mx.a-.5)*pbrS.w); }`);
}
export const keyOf = (q?: Detail): string => q ? `-pbr${q.local ? 'l' : 'w'}${q.turn ? 't' : ''}${lite.on ? '1' : ''}` : '';
/** The usual settings of a surface in the room. */
export const PBR: Record<Surf, Detail> = {
  wood: { k: 'wood', s: 1.15, n: .35, r: .5, a: 1.15 }, brushed: { k: 'brushed', s: 3, n: .16, r: .45, a: .5 }, leather: { k: 'leather', s: 5, n: .6, r: .5, a: .7 }, carpet: { k: 'carpet', s: 2.6, n: .75, r: .1, a: 1.1 }, stone: { k: 'stone', s: .8, n: .05, r: .35, a: .3 }, plaster: { k: 'plaster', s: 1.6, n: .28, r: .3, a: .5 }, cloth: { k: 'cloth', s: 9, n: .7, r: .1, a: .9 }, skin: { k: 'skin', s: 11, n: .2, r: .35, a: .45 }, plastic: { k: 'plastic', s: 5, n: .2, r: .35, a: .1 },
};
/** The same surface on something held in the hand. */
export const held = (k: Surf, s: number, x: Partial<Detail> = {}): Detail => ({ ...PBR[k], s, local: true, ...x });
