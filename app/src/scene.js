// Everything that is drawn: the sky from home, stars, galaxies, first light. Photos live in photo.js.
// View space is x right, y up, z forward, in the layer's own unit, relative to the eye, so there are no
// near or far planes and one camera works from 1 light-year to 100 billion.
import { bind, bitmap, program, target, texture } from './gl.js';
import { EDGE, rgb, trail } from './cosmos.js';
import { family, grow } from './photo.js';

const PC = 1e-6; // a parsec in Mpc
const FULL = `void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);uv=p*.5+.5;ndc=p;gl_Position=vec4(p,0,1);}`;
const PLACE = `
uniform mat3 uR; uniform vec4 uProj, uPick;
vec4 place(vec3 p){vec4 c=vec4(p.xy*uProj.xy+uProj.zw*p.z,0.,p.z);c.xy=(c.xy-uPick.xy*c.w)*uPick.zw;return c;}`;
const POINT_IN = `layout(location=0) in vec3 aPos; layout(location=1) in vec2 aAB;
uniform vec3 uEye; uniform float uQ, uPx, uFade;`;
// ids for picking are packed into rgb; 0 means nothing
const ID = `uniform int uBase; flat out vec4 vId; void setId(){int i=uBase+gl_VertexID+1;vId=vec4(float(i&255),float((i>>8)&255),float((i>>16)&255),255.)/255.;}`;

// galaxies: brightness from crowding, color from distance to home, and a focus band at the distance you look at
const WEB = `${PLACE}${POINT_IN}
uniform float uUnit, uFar; uniform vec4 uSpot; uniform vec4 uSize; uniform vec4 uFocus; uniform vec2 uWeight; uniform sampler2D uRamp;
out vec3 vCol; ${ID}
void main(){
  vec3 w=aPos*uQ, p=uR*(w-uEye);
  gl_Position=vec4(2,2,2,1); gl_PointSize=1.; vCol=vec3(0); vId=vec4(0);
  if(p.z<=0.) return;
  float k=(p.z-uFocus.x)*uFocus.y, seen=uFocus.z+(1.-uFocus.z)*exp(-k*k);
  bool mine=aAB.y==uSpot.x;
  float s=uSize.x*uPx/p.z, px=clamp(s,uSize.y,uSize.z), thin=min(1.,s/uSize.y);
  float near=smoothstep(.02,.12,p.z*uFocus.w), R=max(length(w)*uUnit,1e-9);
  vCol=texture(uRamp,vec2((log(R)/2.302585+7.)/12.,.5)).rgb*uSize.w*uFade*seen*thin*near*uWeight.x*exp(aAB.x*uWeight.y)*mix(1.,clamp(R/900.,.06,2.5),uFar)*mix(1.,mine?uSpot.z:uSpot.w,uSpot.y);
  gl_Position=place(p); gl_PointSize=mine?px*(1.+uSpot.y*uSpot.z*.06):px;
  if(seen*near>.3) setId();
}`;
// stars: real brightness falls with distance; color is the star's own
const STAR = `${PLACE}${POINT_IN}
uniform float uLimit, uMin, uGrow; out vec3 vCol; ${ID}
vec3 tint(float t){t=t/255.*4.-.5;return t<.8?mix(vec3(.62,.72,1.),vec3(1.,.96,.9),clamp((t+.3)/1.1,0.,1.)):mix(vec3(1.,.96,.9),vec3(1.,.62,.34),clamp((t-.8)/1.9,0.,1.));}
void main(){
  vec3 p=uR*(aPos*uQ*uGrow-uEye);
  gl_Position=vec4(2,2,2,1); gl_PointSize=1.; vCol=vec3(0); vId=vec4(0);
  if(p.z<=0.) return;
  float m=aAB.x/255.*25.-10.+5.*(log(length(p))/2.302585-1.), f=pow(10.,-.4*(m-uLimit));
  float big=pow(max(f,1.),.3);
  gl_PointSize=min(uMin*big,uMin*9.);
  vCol=tint(aAB.y)*uFade*min(f,1.)*mix(1.,1.6,clamp(big-1.,0.,1.));
  gl_Position=place(p); setId();
}`;
const DOT = `in vec3 vCol; flat in vec4 vId; uniform int uIds; out vec4 o;
void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;if(uIds==1){if(vId.a==0.)discard;o=vId;return;}r=1.-r;o=vec4(vCol*r*r*1.5,1);}`;

// galaxies that carry their own photo, one quad each, always facing you
const CARD = `${PLACE}
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aCell; layout(location=2) in float aRad;
uniform vec3 uEye, uSkip; uniform float uPx, uSheet, uFade, uDim; out vec2 vUv; out float vA;
void main(){
  vec3 p=uR*(aPos-uEye); gl_Position=vec4(2,2,2,1); vA=0.; vUv=vec2(0);
  if(p.z<=0.||aCell.z!=uSheet||distance(aPos,uSkip)<aRad*2.5) return;
  float grow=clamp(pow(length(p)/(8.*aRad),.62),1.,24.), half_=aRad*1.45*grow, px=half_*uPx/p.z;
  vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1);
  vA=uFade*smoothstep(1.5,5.,px)*(1.-uDim*smoothstep(1.5,4.,length(p))); if(vA<=0.) return;
  vUv=aCell.xy+vec2(q.x,1.-q.y)*(uSheet==0.?vec2(1./32.):vec2(1./64.,1./32.));
  p.xy+=(q*2.-1.)*half_; gl_Position=place(p);
}`;
const CARD_F = `in vec2 vUv; in float vA; uniform sampler2D uTex; out vec4 o; void main(){o=vec4(texture(uTex,vUv).rgb*vA*1.25,1);}`;

// our own galaxy from outside: a picture 0.04 Mpc across, lying in the plane of the disk with home where the Sun is
const DISK = `${PLACE} uniform vec3 uEye; uniform mat3 uGal; uniform float uGrow; out vec2 vUv;
void main(){vUv=vec2(gl_VertexID&1,gl_VertexID>>1);gl_Position=place(uR*(vec3(.7036-vUv.y,.4998-vUv.x,0.)*.04*uGrow*uGal-uEye));}`;
const DISK_F = `in vec2 vUv; uniform sampler2D uTex; uniform float uFade; out vec4 o; void main(){o=vec4(texture(uTex,vUv).rgb*uFade,1);}`;

const LINE = `${PLACE} layout(location=0) in vec3 aPos; uniform vec3 uEye; void main(){vec3 p=uR*(aPos-uEye);gl_Position=place(p);}`;

// the sky as seen from home, a flat longitude/latitude map in galactic coordinates
const RAY = `in vec2 uv,ndc; out vec4 o; uniform mat3 uR,uGal; uniform vec4 uProj; uniform sampler2D uTex; uniform float uFade,uLod;
vec3 ray(){return normalize(transpose(uR)*vec3((ndc-uProj.zw)/uProj.xy,1.));}
vec3 map(vec3 v){v=uGal*v;return textureLod(uTex,vec2(.5-atan(v.y,v.x)/6.2831853,.5-asin(clamp(v.z,-1.,1.))/3.14159265),uLod).rgb;}`;
const SKY_F = `${RAY} void main(){vec3 c=map(ray());c=max(c-.018,0.);o=vec4(pow(c,vec3(.92))*1.3*uFade,1);}`;
// first light: a sphere around home. From outside, the near side is a thin shell you can see through
const CMB_F = `${RAY} uniform vec3 uEye; uniform float uRad,uGlow; uniform vec4 uSpot;
vec3 heat(float t){t=clamp((t-.5)*1.8+.5,0.,1.);return t<.5?mix(vec3(.07,.0,.05),vec3(.6,.03,.15),t*2.):t<.8?mix(vec3(.6,.03,.15),vec3(1.,.34,.2),(t-.5)/.3):mix(vec3(1.,.34,.2),vec3(1.,.83,.62),(t-.8)/.2);}
void main(){vec3 d=ray();float b=dot(uEye,d),r2=dot(uEye,uEye),h=b*b-r2+1.;o=vec4(0,0,0,1);
  if(h<0.){if(b<0.)o.rgb=vec3(1.,.3,.26)*exp(-(sqrt(r2-b*b)-1.)*26.)*.42*uFade;return;}
  h=sqrt(h);float t1=-b+h,t0=-b-h;if(t1<0.)return;
  vec3 v=normalize(uEye+d*t1);float rim=1.-abs(dot(v,d));vec3 col=heat(map(v).r)*(uGlow+.5*pow(rim,3.));
  if(t0>0.){vec3 n=normalize(uEye+d*t0);float e=1.-abs(dot(n,d));col=col*.5+heat(map(n).r)*(.05+1.25*pow(e,2.))+vec3(1.,.3,.26)*.42*pow(e,9.);}
  o=vec4(col*uFade,1);}`;

const POST = `in vec2 uv,ndc; out vec4 o; uniform sampler2D uTex,uBloom; uniform float uAmt;
void main(){vec3 c=texture(uTex,uv).rgb+texture(uBloom,uv).rgb*uAmt;float m=max(c.r,max(c.g,c.b))+1e-5,k=1.-exp(-m*1.25);
  vec3 q=c/m*k;q=mix(q,vec3(k),smoothstep(.75,1.,k)*.55);float n=fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453);o=vec4(q+(n-.5)/255.,1);}`;
const BLUR = `in vec2 uv,ndc; out vec4 o; uniform sampler2D uTex; uniform vec2 uStep; uniform float uCap;
void main(){vec3 c=vec3(0);float w[5]=float[](.227,.1946,.1216,.054,.0162);for(int i=-4;i<5;i++)c+=min(texture(uTex,uv+uStep*float(i)).rgb,vec3(uCap))*w[abs(i)];o=vec4(c,1);}`;

// equatorial -> galactic
const GAL = new Float32Array([-0.0548755604, 0.4941094279, -0.867666149, -0.8734370902, -0.44482963, -0.1980763734, -0.4838350155, 0.7469822445, 0.4559837762]);

/** Interpolate a table of [distance, value] on a log scale of distance. */
function curve(points, d) {
  if (d <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    if (d <= b[0]) return a[1] + (b[1] - a[1]) * Math.log(d / a[0]) / Math.log(b[0] / a[0]);
  }
  return points.at(-1)[1];
}

export class Scene {
  constructor(gl, small) {
    this.gl = gl;
    this.small = small; // phones: lighter textures and fewer points
    this.share = 1; // the part of each layer that is drawn; drops if frames get slow
    this.layers = {};
    this.fades = {};
    const P = (v, f) => program(gl, v, f);
    this.p = { web: P(WEB, DOT), star: P(STAR, DOT), card: P(CARD, CARD_F), disk: P(DISK, DISK_F), sky: P(`out vec2 uv,ndc;${FULL}`, SKY_F), cmb: P(`out vec2 uv,ndc;${FULL}`, CMB_F),
      post: P(`out vec2 uv,ndc;${FULL}`, POST), blur: P(`out vec2 uv,ndc;${FULL}`, BLUR),
      line: P(LINE, 'uniform vec4 uCol; out vec4 o; void main(){o=uCol;}') };
    const lut = new Uint8Array(512 * 4);
    for (let i = 0; i < 512; i++) {
      const c = rgb(trail(10 ** (i / 511 * 12 - 7))).map((v) => (v / 255) ** 1.7 * 255); // deeper than the signs, so light can add up
      lut.set([...c, 255], i * 4);
    }
    this.ramp = texture(gl, lut, { mips: false, w: 512, h: 1 });
    this.pickT = target(gl, 21, 21, false);
  }

  resize(w, h) {
    const { gl } = this;
    for (const t of this.targets || []) t.free();
    const s = (k) => [Math.max(1, Math.round(w / k)), Math.max(1, Math.round(h / k))];
    this.main = target(gl, w, h, gl.hdr);
    this.soft = [target(gl, ...s(4), gl.hdr), target(gl, ...s(4), gl.hdr), target(gl, ...s(16), gl.hdr), target(gl, ...s(16), gl.hdr)];
    this.targets = [this.main, ...this.soft];
  }

  /** Stream a packed point layer (see pipeline/common.py), first chunk first. */
  async load(name, limit = Infinity) {
    const { gl } = this, meta = await (await fetch(`data/${name}.json`)).json();
    const L = this.layers[name] = { meta, chunks: [], unit: meta.unit === 'pc' ? PC : 1, born: 0 };
    const one = async (f, i) => {
      const buf = await (await fetch(`data/${f}?v=${meta.v}`)).arrayBuffer(), step = meta.q ? 8 : 16, vao = gl.createVertexArray(), vbo = gl.createBuffer();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, buf, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(0, 3, meta.q ? gl.SHORT : gl.FLOAT, false, step, 0);
      gl.vertexAttribPointer(1, 2, gl.UNSIGNED_BYTE, false, step, meta.q ? 6 : 12);
      gl.bindVertexArray(null);
      L.chunks.push({ vao, buf: vbo, n: buf.byteLength / step, first: i * meta.chunk, born: performance.now() });
      if (!meta.q) L.raw = buf;
    };
    const files = meta.files.slice(0, limit);
    await one(files[0], 0);
    for (let i = 1; i < files.length; i += 3) await Promise.all(files.slice(i, i + 3).map((f, j) => one(f, i + j)));
    return L;
  }

  async loadSky() {
    this.sky = texture(this.gl, await bitmap(`data/sky${this.small ? '-small' : ''}.webp`), { repeat: true });
    this.skyW = this.small ? 4096 : 8192;
  }

  async loadSpiral() { this.spiral = texture(this.gl, await bitmap(`data/spiral${this.small ? '-small' : ''}.webp`)); }

  async loadFirstLight() { this.cmb = texture(this.gl, await bitmap('data/cmb.webp'), { repeat: true }); }

  async loadLocal() {
    const { gl } = this, L = await this.load('local'), n = L.meta.n, f = new Float32Array(L.raw), u = new Uint16Array(L.raw), rows = [];
    for (let i = 0; i < n; i++) {
      const s = u[i * 8 + 7];
      if (s === 65535) continue;
      const sheet = s < L.meta.big ? 0 : 1, k = sheet ? s - L.meta.big : s, per = sheet ? 64 : 32;
      rows.push([f[i * 4], f[i * 4 + 1], f[i * 4 + 2], k % per / per, Math.floor(k / per) / 32, sheet, L.meta.radius[s], s]);
    }
    this.cards = rows;
    const data = new Float32Array(rows.flatMap((r) => r.slice(0, 7))), vao = this.cardVao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    for (const [at, size, off] of [[0, 3, 0], [1, 3, 12], [2, 1, 24]]) {
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, gl.FLOAT, false, 28, off);
      gl.vertexAttribDivisor(at, 1);
    }
    gl.bindVertexArray(null);
    const s = this.small ? '-small' : '';
    this.sheets = await Promise.all(['a', 'b'].map(async (k) => texture(gl, await bitmap(`data/galaxies-${k}${s}.webp?v=${L.meta.v}`))));
  }

  setFigures(figures) {
    const { gl } = this, data = new Float32Array(figures.flatMap((f) => f.seg));
    this.figN = data.length / 3;
    this.figAt = new Map(); // where each constellation's lines are in the buffer
    figures.reduce((n, f) => { this.figAt.set(f.id, [...(this.figAt.get(f.id) || []), [n, f.seg.length / 3]]); return n + f.seg.length / 3; }, 0);
    this.figVao = gl.createVertexArray();
    gl.bindVertexArray(this.figVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  // how each layer looks at the distance `d` you are viewing from
  look(v) {
    const d = v.d, dpr = v.dpr, dim = (1 - 0.9 * v.cover) * (1 - v.glow), tilt = Math.abs(GAL[2] * v.eye[0] + GAL[5] * v.eye[1] + GAL[8] * v.eye[2]) / v.home;
    return {
      spiral: curve([[4e-3, 0], [0.018, 1], [60, 1], [200, 0]], v.home) * Math.min(1, Math.max(0, tilt * 5 - 0.3)) * dim, // edge on, a flat picture gives itself away
      sky: curve([[1e-5, 1], [2.2e-4, 0]], v.home) * dim,
      lines: curve([[2e-5, 1], [1.6e-4, 0]], v.home) * (v.tele > 3 ? 0 : 1) * dim,
      figure: v.figure ? curve([[2e-3, 1], [5e-3, 0]], v.home) * dim : 0,
      bright: { fade: curve([[1e-4, 1], [3e-3, 0]], v.home) * dim, limit: curve([[1e-6, 6.6], [3e-5, 7.4], [3e-4, 9.5], [3e-3, 13]], v.home), min: 1.5 * dpr },
      milkyway: { fade: curve([[5e-6, 0], [1.5e-4, 0.5], [2e-3, 0.4], [0.015, 0.14], [0.04, 0.06], [0.6, 0.05], [3, 0]], v.home) * dim,
        limit: curve([[1e-4, 9.5], [1e-3, 13.2], [1e-2, 15.8], [0.05, 17.8], [0.5, 21.5]], v.home), min: 1.35 * dpr, part: curve([[0.04, 1], [0.3, 0.12], [1, 0.03]], v.home) },
      local: { fade: curve([[0.02, 0], [0.8, 0.35], [40, 0.5], [160, 0.3], [420, 0]], d) * dim, size: [0.02, 1.5 * dpr, 4 * dpr, 1.5], focus: [0.6, 1], weight: [0.12, 2.6 / 255] },
      cards: curve([[0.03, 0], [0.4, 1], [170, 1], [420, 0]], d) * dim,
      dim: curve([[1.6, 0.95], [6, 0]], v.home), // near Andromeda, the galaxies far behind step back
      near: { fade: curve([[12, 0], [40, 0.12], [170, 1], [8000, 1], [30000, 0.7]], d) * dim, far: curve([[900, 0], [2600, 1]], d), part: curve([[1500, 1], [6000, 0.45], [15000, 0.12], [30000, 0.05]], d),
        size: [0.35, 1.45 * dpr, 6 * dpr, curve([[60, 2.4], [250, 1.9], [600, 0.95], [2600, 0.42], [6000, 0.3], [30000, 0.12]], d) * (1 + v.thin)],
        focus: [curve([[60, 0.5], [250, 0.16], [600, 0.075], [4000, 0.09]], d) * (1 - 0.6 * v.thin), curve([[60, 0.6], [250, 0.1], [900, 0.035], [6000, 0.05]], d) * (1 - v.thin)], weight: [0.05, 5.6 / 255] },
      deep: { fade: curve([[250, 0], [1200, 0.55], [3500, 1], [40000, 1]], d) * dim, part: curve([[6000, 1], [15000, 0.35], [30000, 0.1]], d),
        size: [1.2, 1.45 * dpr, 6 * dpr, curve([[900, 1.1], [5000, 1.3], [12000, 0.7], [33000, 0.42]], d)],
        focus: [curve([[900, 0.3], [4000, 0.14], [20000, 0.2]], d), curve([[900, 0.16], [4000, 0.08], [20000, 0.14]], d)], weight: [0.1, 4.2 / 255] },
      cmb: Math.max(curve([[6000, 0], [14000, 0.6], [24000, 1]], v.home) * (1 - v.spot[1]) * (1 - 0.9 * v.cover), v.glow),
    };
  }

  common(v, unit, pick) {
    return { uR: v.R, uProj: v.proj, uPick: pick || [0, 0, 1, 1], uPx: v.focal, uEye: v.eye.map((e) => e / unit) };
  }

  points(v, k, pick) {
    const { gl, p } = this, now = performance.now();
    let base = pick ? 0 : -1;
    this.pickMap = pick ? [] : this.pickMap;
    for (const name of ['bright', 'milkyway', 'local', 'near', 'deep']) {
      const L = this.layers[name], o = k[name];
      if (!L || o.fade < 0.004) continue;
      if (pick && (name === 'milkyway' || name === 'bright')) continue;
      const star = L.unit === PC, prog = star ? p.star : p.web, u = this.common(v, L.unit, pick);
      u.uQ = L.meta.q || 1;
      u.uIds = pick ? 1 : 0;
      if (star) Object.assign(u, { uLimit: o.limit, uMin: o.min, uGrow: family(v.home, v.hold) });
      else {
        bind(gl, 0, this.ramp);
        Object.assign(u, { uRamp: 0, uUnit: L.unit, uFar: o.far || 0, uSize: o.size, uWeight: o.weight, uFocus: [v.d, 1 / (o.focus[0] * v.d), o.focus[1], 1 / v.d], uSpot: [...v.spot, ...(v.spot[0] === 6 ? [10, 0.15] : [1.5, 0.4])] });
      }
      prog.use(u);
      // Dots are shuffled, so the first part of a file is a fair sample. A layer that covers a small patch needs only a part.
      const part = o.part ?? 1, share = part * (L.raw ? 1 : this.share);
      for (const c of L.chunks) {
        const n = Math.ceil(c.n * share);
        prog.set('uFade', o.fade * Math.min(1, (now - c.born) / 900) / part / (share / part) ** 0.6);
        if (pick) { prog.set('uBase', base); this.pickMap.push({ name, base, first: c.first, n }); base += n; }
        gl.bindVertexArray(c.vao);
        gl.drawArrays(gl.POINTS, 0, n);
      }
    }
  }

  full(prog, u) { prog.use(u); this.gl.bindVertexArray(this.gl.empty); this.gl.drawArrays(this.gl.TRIANGLES, 0, 3); }

  draw(v) {
    const { gl, p } = this, k = this.look(v), W = this.main.w, H = this.main.h;
    // light that adds up, in high dynamic range
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.main.fb);
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    this.points(v, k);
    gl.disable(gl.BLEND);
    // glow
    const [a, b, c, d] = this.soft;
    const blur = (src, dst, x, y, cap) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fb);
      gl.viewport(0, 0, dst.w, dst.h);
      bind(gl, 0, src.tex);
      this.full(p.blur, { uTex: 0, uStep: [x / dst.w, y / dst.h], uCap: cap });
    };
    blur(this.main, a, 1, 0, 6); blur(a, b, 0, 1, 6);
    blur(b, c, 1, 0, 6); blur(c, d, 0, 1, 6);
    // put it on screen over the sky
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, W, H);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const ray = { uR: v.R, uProj: v.proj, uGal: GAL, uTex: 0 };
    if (this.sky && k.sky > 0.002) {
      bind(gl, 0, this.sky);
      this.full(p.sky, { ...ray, uFade: k.sky, uLod: Math.max(0, Math.log2(this.skyW / 6.2832 / v.focal)) });
    }
    if (this.cmb && k.cmb > 0.002) {
      bind(gl, 0, this.cmb);
      this.full(p.cmb, { ...ray, uFade: k.cmb, uLod: 0.5, uEye: v.eye.map((e) => e / EDGE), uRad: 1, uGlow: curve([[9000, 0.5], [20000, 0.5], [40000, 0.62]], v.home) + 0.3 * v.glow });
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR); // screen
    if (this.spiral && k.spiral > 0.004) {
      bind(gl, 0, this.spiral);
      p.disk.use({ ...this.common(v, 1), uGal: GAL, uGrow: family(v.home, v.hold), uTex: 0, uFade: k.spiral });
      gl.bindVertexArray(gl.empty);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    bind(gl, 1, d.tex);
    bind(gl, 0, this.main.tex);
    this.full(p.post, { uTex: 0, uBloom: 1, uAmt: 0.45 });
    if (this.figVao && k.lines + k.figure > 0.01) {
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      p.line.use({ ...this.common(v, PC), uCol: [0.72, 0.86, 1, 0.3 * k.lines] });
      gl.bindVertexArray(this.figVao);
      gl.drawArrays(gl.LINES, 0, this.figN);
      for (let i = 0; v.figure && i < 9; i++) { // graphics cards only draw hairlines, so a bold one is nine of them side by side
        p.line.use({ uPick: [(i % 3 - 1) * v.dpr * 1.3 / v.w, (Math.floor(i / 3) - 1) * v.dpr * 1.3 / v.h, 1, 1], uCol: [0.55, 0.8, 1, 0.3 * k.figure] });
        for (const [at, n] of this.figAt.get(v.figure) || []) gl.drawArrays(gl.LINES, at, n);
      }
    }
    if (this.sheets && k.cards > 0.01) {
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
      gl.bindVertexArray(this.cardVao);
      this.sheets.forEach((t, i) => {
        bind(gl, 0, t);
        p.card.use({ ...this.common(v, 1), uTex: 0, uSheet: i, uFade: k.cards, uDim: k.dim, uSkip: v.skip || [1e9, 0, 0] });
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.cards.length);
      });
    }
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(null);
  }

  /** The photographed nearby galaxy under the pointer, if any. */
  card(v, x, y) {
    if (!this.cards || this.look(v).cards < 0.3) return null;
    let best = null;
    for (const r of this.cards) {
      const e = [r[0] - v.eye[0], r[1] - v.eye[1], r[2] - v.eye[2]], z = v.f[0] * e[0] + v.f[1] * e[1] + v.f[2] * e[2];
      if (z <= 0) continue;
      const px = (v.r[0] * e[0] + v.r[1] * e[1]) / z * v.focal, py = (v.u[0] * e[0] + v.u[1] * e[1] + v.u[2] * e[2]) / z * v.focal;
      const off = Math.hypot(v.w / 2 * (1 + v.proj[2]) + px - x, v.h / 2 * (1 - v.proj[3]) - py - y), size = r[6] * grow(2 * r[6], z) * v.focal / z;
      if (size > 2.5 * v.dpr && off < Math.max(size, 9 * v.dpr) && (!best || off / size < best.off)) best = { off: off / size, name: 'card', index: r[7], at: r.slice(0, 3), radius: r[6] };
    }
    return best;
  }

  /** What is under the pointer? x, y in device pixels from the top left. Returns { name, index } or null. */
  pick(v, x, y) {
    const { gl, pickT: t } = this, n = t.w, k = this.look(v);
    const card = this.card(v, x, y); // galaxies with a photo are big targets, so try those first
    if (card) return card;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
    gl.viewport(0, 0, n, n);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.BLEND);
    this.points(v, k, [x / v.w * 2 - 1, 1 - y / v.h * 2, v.w / n, v.h / n]);
    const buf = new Uint8Array(n * n * 4);
    gl.readPixels(0, 0, n, n, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindVertexArray(null);
    let id = 0, near = 1e9;
    for (let i = 0; i < n * n; i++) {
      const q = buf[i * 4] | buf[i * 4 + 1] << 8 | buf[i * 4 + 2] << 16, r = (i % n - n / 2) ** 2 + (Math.floor(i / n) - n / 2) ** 2;
      if (q && r < near) { near = r; id = q; }
    }
    if (!id) return null;
    const m = this.pickMap.findLast((q) => q.base < id);
    return this.dot(m.name, m.first + id - 1 - m.base);
  }

  /** Read a dot's place and kind back from the graphics card. */
  dot(name, index) {
    const { gl } = this, L = this.layers[name], c = L.chunks.find((q) => index >= q.first && index < q.first + q.n), step = L.raw ? 16 : 8, rec = new DataView(new ArrayBuffer(16));
    gl.bindBuffer(gl.ARRAY_BUFFER, c.buf);
    gl.getBufferSubData(gl.ARRAY_BUFFER, (index - c.first) * step, rec, 0, step);
    const at = [0, 1, 2].map((k) => (L.raw ? rec.getFloat32(k * 4, true) : rec.getInt16(k * 2, true) * L.meta.q));
    return { name, index, at, kind: rec.getUint8(L.raw ? 13 : 7) };
  }
}
