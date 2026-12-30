/** The picture on its way to the screen: reflection in the floor, light that spills over bright things, tones and a dark edge. Sharp things stay sharp. */
import * as T from 'three';
import { U } from './light.ts';
const VS = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (fs: string, u: Record<string, T.IUniform>): T.ShaderMaterial => new T.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: 'varying vec2 v;' + fs, depthTest: false, depthWrite: false, toneMapped: false });
export class Post {
  private hdr: T.WebGLRenderTarget; private mir: T.WebGLRenderTarget; private l: T.WebGLRenderTarget[] = []; private cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); private quad = new T.Mesh(new T.PlaneGeometry(2, 2)); private sc = new T.Scene(); private rc = new T.PerspectiveCamera(); private r: T.WebGLRenderer;
  private down = pass('uniform sampler2D t;uniform vec2 d;uniform float cut;void main(){vec3 c=texture2D(t,v).rgb*4.+texture2D(t,v+d).rgb+texture2D(t,v-d).rgb+texture2D(t,v+vec2(d.x,-d.y)).rgb+texture2D(t,v+vec2(-d.x,d.y)).rgb;c/=8.;c=min(c,vec3(6.));float m=max(c.r,max(c.g,c.b));if(cut>0.)c*=smoothstep(cut,cut+.9,m);gl_FragColor=vec4(c,1.);}', { t: { value: null }, d: { value: new T.Vector2() }, cut: { value: 0 } });
  private up = pass('uniform sampler2D t;uniform vec2 d;uniform float k;void main(){vec3 c=(texture2D(t,v+vec2(d.x,0.)*2.).rgb+texture2D(t,v-vec2(d.x,0.)*2.).rgb+texture2D(t,v+vec2(0.,d.y)*2.).rgb+texture2D(t,v-vec2(0.,d.y)*2.).rgb)+2.*(texture2D(t,v+d).rgb+texture2D(t,v-d).rgb+texture2D(t,v+vec2(d.x,-d.y)).rgb+texture2D(t,v+vec2(-d.x,d.y)).rgb);gl_FragColor=vec4(c/12.*k,1.);}', { t: { value: null }, d: { value: new T.Vector2() }, k: { value: .8 } });
  /** Neutral tones: everything below .76 keeps its colour, so charts look as they are drawn. */
  private out = pass(`uniform sampler2D t,b;uniform float glow,kick;uniform vec2 s;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 tone(vec3 c){const float S=.76,D=.15;float p=max(c.r,max(c.g,c.b));if(p<S)return c;float d=1.-S,n=1.-d*d/(p+d-S);c*=n/p;float g=1.-1./(D*(p-n)+1.);return mix(c,vec3(n),g);}
void main(){vec2 q=v-.5;vec3 c;if(kick>.002){vec2 o=q*dot(q,q)*kick*.05;c=vec3(texture2D(t,v+o).r,texture2D(t,v).g,texture2D(t,v-o).b);}else c=texture2D(t,v).rgb;c+=texture2D(b,v).rgb*glow;c*=1.+kick*.25;c*=1.-.42*smoothstep(.32,.92,length(q*vec2(1.,.92)));c=tone(max(c,0.));float l=dot(c,vec3(.21,.72,.07));c=mix(vec3(l),c,1.06);c+=vec3(-.004,.0,.011)*(1.-smoothstep(0.,.35,l));gl_FragColor=vec4(max(c,0.),1.);
#include <colorspace_fragment>
gl_FragColor.rgb+=(h(gl_FragCoord.xy)-.5)/255.*1.6; gl_FragColor*=texture2D(t,v).a;}`, { t: { value: null }, b: { value: null }, glow: { value: .34 }, kick: { value: 0 }, s: { value: new T.Vector2() } });
  kick = 0;
  constructor(r: T.WebGLRenderer) {
    this.r = r; const h = { type: T.HalfFloatType, depthBuffer: false } as const; this.hdr = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: 4 }); this.mir = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter }); for (let i = 0; i < 6; i++) this.l.push(new T.WebGLRenderTarget(4, 4, h)); this.quad.frustumCulled = false; this.sc.add(this.quad); U.refl.value = this.mir.texture;
  }
  size(w: number, h: number): void { const q = (k: number): [number, number] => [Math.max(2, Math.round(w / k)), Math.max(2, Math.round(h / k))]; this.hdr.setSize(...q(1)); this.mir.setSize(...q(2)); this.l.forEach((t, i) => t.setSize(...q(2 ** (i + 1)))); }
  private draw(m: T.ShaderMaterial, to: T.WebGLRenderTarget | null, add = false): void { this.quad.material = m as never; const a = this.r.autoClear; m.transparent = add; m.blending = add ? T.AdditiveBlending : T.NoBlending; this.r.autoClear = !add; this.r.setRenderTarget(to); this.r.render(this.sc, this.cam); this.r.autoClear = a; }
  /** The room seen from below the floor, cut off at the floor. */
  private mirror(scene: T.Scene, cam: T.PerspectiveCamera, hide: T.Object3D[]): void {
    const c = this.rc, e = cam.matrixWorld.elements; c.position.set(e[12]!, -e[13]!, e[14]!); c.up.set(-e[4]!, e[5]!, -e[6]!).multiplyScalar(-1); const at = new T.Vector3(e[12]! - e[8]!, -(e[13]! - e[9]!), e[14]! - e[10]!); c.up.set(e[4]!, -e[5]!, e[6]!); c.lookAt(at); c.updateMatrixWorld(); c.projectionMatrix.copy(cam.projectionMatrix); c.projectionMatrix.elements[8]! *= -1;
    U.rm.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse);
    const pl = new T.Plane(new T.Vector3(0, 1, 0), 0).applyMatrix4(c.matrixWorldInverse), k = new T.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant), p = c.projectionMatrix.elements, q = new T.Vector4((Math.sign(k.x) + p[8]!) / p[0]!, (Math.sign(k.y) + p[9]!) / p[5]!, -1, (1 + p[10]!) / p[14]!); k.multiplyScalar(2 / k.dot(q)); p[2] = k.x; p[6] = k.y; p[10] = k.z + 1; p[14] = k.w; c.projectionMatrixInverse.copy(c.projectionMatrix).invert();
    const was = hide.map(o => o.visible); hide.forEach(o => { o.visible = false; }); const mk = U.mk.value; U.mk.value = 0; this.r.setRenderTarget(this.mir); this.r.clear(); this.r.render(scene, c); U.mk.value = mk; hide.forEach((o, i) => { o.visible = was[i]!; });
  }
  render(scene: T.Scene, cam: T.PerspectiveCamera, hide: T.Object3D[], mirror: boolean): void {
    const r = this.r, S = this.l; if (mirror) this.mirror(scene, cam, hide); r.setRenderTarget(this.hdr); r.clear(); r.render(scene, cam); let src: T.WebGLRenderTarget = this.hdr;
    S.forEach((t, i) => { const u = this.down.uniforms; u.t!.value = src.texture; u.d!.value.set(1 / src.width, 1 / src.height); u.cut!.value = i ? 0 : .95; this.draw(this.down, t); src = t; });
    for (let i = S.length - 1; i > 0; i--) { const u = this.up.uniforms, a = S[i]!; u.t!.value = a.texture; u.d!.value.set(.5 / a.width, .5 / a.height); this.draw(this.up, S[i - 1]!, true); }
    const o = this.out.uniforms; o.t!.value = this.hdr.texture; o.b!.value = S[0]!.texture; o.kick!.value = this.kick; this.draw(this.out, null);
  }
  dispose(): void { U.refl.value = null; for (const t of [this.hdr, this.mir, ...this.l]) t.dispose(); for (const m of [this.down, this.up, this.out]) m.dispose(); this.quad.geometry.dispose(); }
}
