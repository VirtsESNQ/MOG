/** Light of the Trading Floor. What the ceiling lamps, windows and screens give is worked out once into a small map of the room and read by every surface, so a phone can afford it too. */
import * as T from 'three';
import { keyOf, relief, type Detail } from './pbr.ts';
import { px } from './people.ts';
import { BACK, ROOMS, WALLS, X0, X1, Z0, Z1, clear, roomAt, wallBlocks, type Block, type RoomId } from './plan.ts';
const { exp, max, min, hypot, abs, floor, ceil } = Math, NX = 336, NZ = 252;
export type Rect = [number, number, number, number];
/** Shared by all surfaces: the light map, the ring of light that runs from the bell, and the reflection in the floor. `dim` turns all lamps down and `alarm` turns them red. */
export const U = { gi: { value: null as T.DataTexture | null }, area: { value: new T.Vector4(X0, Z0, X1 - X0, Z1 - Z0) }, dim: { value: 1 }, alarm: { value: 0 }, wave: { value: new T.Vector4(0, 0, 0, 0) }, tint: { value: new T.Color('#ffb51a') }, refl: { value: null as T.Texture | null }, rm: { value: new T.Matrix4() }, mk: { value: 0 }, px };
/** What a room has besides its lamps: dim places stay dim. */
const BASE: Partial<Record<RoomId, [number, number, number]>> = { hall: [.17, .19, .25], desks: [.12, .14, .2], street: [.16, .15, .17], lounge: [.13, .085, .06], office: [.14, .12, .12], war: [.035, .05, .09], news: [.1, .12, .17], server: [.05, .09, .13], vault: [.16, .12, .07], cinema: [.045, .035, .05], games: [.12, .09, .12], range: [.12, .13, .15], library: [.13, .09, .055], club: [.1, .045, .04] };
/** `day` runs from 0 at night to 1 at noon and lets the windows give more light. */
export function bake(solid: Block[], accent: T.Color, day = 0): void {
  const d = new Uint16Array(NX * NZ * 4), half = T.DataUtils.toHalfFloat, a = accent, sky = [.2 + day * .9, .32 + day * 1, .7 + day * .7], pool = [1, .9, .76], ao = new Float32Array(NX * NZ).fill(1), sx = (X1 - X0) / NX, sz = (Z1 - Z0) / NZ, walls = wallBlocks(WALLS.filter(w => !w.glass));
  const dark = (l: Block[], k: number, f: number): void => { for (const [x0, z0, x1, z1] of l) for (let j = max(0, floor((z0 - 1.1 - Z0) / sz)); j < min(NZ, ceil((z1 + 1.1 - Z0) / sz)); j++) for (let i = max(0, floor((x0 - 1.1 - X0) / sx)); i < min(NX, ceil((x1 + 1.1 - X0) / sx)); i++) { const x = X0 + (i + .5) * sx, z = Z0 + (j + .5) * sz, o = hypot(max(x0 - x, x - x1, 0), max(z0 - z, z - z1, 0)); ao[j * NX + i]! *= 1 - k * exp(-o * f); } }; dark(solid, .62, 4.2); dark(wallBlocks(), .4, 2.6);
  const lamps = ROOMS.flatMap(r => r.lamps.map(l => ({ ...l, r: r.id }))), near = lamps.map(l => walls.filter(b => b[0] < l.x + 9 && b[2] > l.x - 9 && b[1] < l.z + 9 && b[3] > l.z - 9));
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
    const x = X0 + (i + .5) * sx, z = Z0 + (j + .5) * sz, r = roomAt(x, z) ?? (x > 14 ? 'desks' : 'hall'), c = [...BASE[r]!], hall = r === 'hall';
    const add = (q: number[], k: number): void => { c[0]! += q[0]! * k; c[1]! += q[1]! * k; c[2]! += q[2]! * k; };
    for (let n = 0; n < lamps.length; n++) { const l = lamps[n]!, dx = x - l.x, dz = z - l.z, own = l.r === r; if (dx * dx + dz * dz > (own ? 400 : 64) || !own && !clear(l.x, l.z, x, z, near[n]!)) continue; const bar = (l.as ?? 'bar') === 'bar'; let e = 0; if (bar) for (let s = -1.3; s < 1.4; s += .65) e += 14.4 / ((dx - s) ** 2 + dz * dz + 7) ** 2; else e = 5.2 / (dx * dx + dz * dz + 3) ** 1.5; add(l.c ?? pool, e * (l.k ?? 1) * (hall ? 1.3 : 1)); }
    if (x < 0 && x > X0) add(sky, (.85 + day * .5) * exp(-(x - X0) / (2.7 + day * 2.5)));
    if (hall) { for (const lx of [-11.4, -9.8, -8.2]) add([1, .8, .58], 3.4 / ((x - lx) ** 2 + (z - 8.4) ** 2 + 2.4) ** 1.5); add([.42, .56, .9], .95 * exp(-max(0, z - BACK) / 2.1) * (abs(x) < 4.6 ? 1 : .55 * exp(-(abs(x) - 4.6) / 2))); add([.42, .56, .9], .45 * exp(-(14 - x) / 1.8)); add([a.r, a.g, a.b], .6 * exp(-max(0, z - BACK) * 1.5) + .5 * exp(-(14 - x) * 1.6)); const q = max(abs(x) - 8.6, 0), on = min(abs(abs(x) - 8.6) + max(0, abs(z + 1.4) - 4.6), abs(abs(z + 1.4) - 4.6) + q); add([a.r, a.g, a.b], .16 * exp(-on * .8)); }
    else if (r === 'desks') { add([.42, .56, .9], .8 * exp(-max(0, z - BACK) / 1.9)); add([a.r, a.g, a.b], .5 * exp(-max(0, z - BACK) * 1.5)); }
    else if (r === 'lounge') add([1.5, .55, .16], 5 / ((x + 8) ** 2 + (z - 10.6) ** 2 + 2.6) ** 1.4); else if (r === 'war') add([.2, .5, 1], .9 * exp(-(15 - x) / 1.7)); else if (r === 'cinema') add([.4, .5, .9], .7 * exp(-(32 - z) / 2.2)); else if (r === 'news') add([.35, .6, 1], .8 * exp(-(z - 10) / 1.4)); else if (r === 'office') add([.25, .75, 1], .8 / ((x + 2.4) ** 2 + max(0, abs(z - 24) - 1.6) ** 2 + 1)); else if (r === 'server') add([.1, .9, .6], .22);
    const k = j * NX + i; for (let n = 0; n < 3; n++) d[k * 4 + n] = half(c[n]!); d[k * 4 + 3] = half(max(.12, ao[k]!));
  }
  U.gi.value?.dispose(); const t = U.gi.value = new T.DataTexture(d, NX, NZ, T.RGBAFormat, T.HalfFloatType); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true;
}
/** Lets a material read the light map. `floor` also shows the room in the polished stone, `detail` gives it a real surface. */
export function room<M extends T.MeshStandardMaterial>(m: M, floor = false, detail?: Detail): M {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U); if (detail) relief(s, detail);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoom;').replace('#include <project_vertex>', '#include <project_vertex>\nvRoom=(modelMatrix*vec4(transformed,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vRoom;uniform sampler2D gi;uniform vec4 wave,area;uniform float dim,alarm;uniform vec3 tint;uniform sampler2D refl;uniform mat4 rm;uniform float mk;uniform float px;
float b2(vec2 v){v=floor(v);return fract(v.x/2.+v.y*v.y*.75);}float b8(vec2 v){return (b2(.25*v)*.25+b2(.5*v))*.25+b2(v);}`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
{ vec4 g=texture2D(gi,(vRoom.xz-area.xy)/area.zw);g.rgb*=mix(vec3(1.),vec3(1.5,.16,.12),alarm)*dim;float gm=max(g.r,max(g.g,g.b))+.001;vec3 N=inverseTransformDirection(normal,viewMatrix);float h=vRoom.y,ao=mix(g.a,1.,smoothstep(0.,.95,h));
vec3 e=g.rgb*(N.y>0.?mix(.62,1.,N.y):mix(.62,.34,-N.y))*mix(1.,.72,smoothstep(2.,4.9,h))*(1.+.9*smoothstep(4.2,4.8,h)*max(0.,-N.y));
reflectedLight.indirectDiffuse*=ao;reflectedLight.indirectSpecular*=ao*min(1.,dot(g.rgb,vec3(.6)));reflectedLight.directDiffuse*=mix(.7,1.,ao)*mix(.18,1.,smoothstep(.06,.75,gm))*mix(vec3(1.),g.rgb/gm,.6);reflectedLight.directSpecular*=smoothstep(.02,.6,gm);reflectedLight.indirectDiffuse+=e*ao*material.diffuseContribution;
float r=distance(vRoom.xz,wave.xy)-wave.z,w=exp(-r*r*(r>0.?5.:.55))*wave.w*(1.-.6*smoothstep(0.,4.5,h));totalEmissiveRadiance+=tint*step(b8(gl_FragCoord.xy/px)+.02,w*.8)*.85;
${floor ? `if(mk>0.){vec4 q=rm*vec4(vRoom,1.);vec2 uv=q.xy/q.w;float n=dot(diffuseColor.rgb,vec3(1.)),nv=max(dot(normal,normalize(vViewPosition)),0.),f=.1+.62*pow(1.-nv,3.);float l=.85+3.*smoothstep(.55,.15,n)+min(3.,length(vViewPosition)*.05);uv+=(n-.4)*.012;vec3 c=textureLod(refl,uv,l).rgb*.5+textureLod(refl,uv+vec2(.004,.007),l+.8).rgb*.3+textureLod(refl,uv-vec2(.005,.009),l+1.6).rgb*.2;totalEmissiveRadiance+=min(c,vec3(3.))*f*mk;reflectedLight.indirectSpecular*=.15;}` : ''}}`);
  };
  (m as any).customProgramCacheKey = () => (floor ? 'room-floor' : 'room') + keyOf(detail); return m;
}
