// Real photographs standing at their real places in space, always turned to face you.
// When you stop to look closer, the CDS in Strasbourg cuts a sharper picture of just what is in view.
import { bind, bitmap, program, texture } from './gl.js';
import { rad } from './cosmos.js';
import { add, clamp, dot } from './camera.js';

const VS = `layout(location=0) in vec2 aXY; uniform vec4 uAt,uWin; out vec2 vUv,vP;
void main(){vUv=vec2(aXY.x,-aXY.y)*.5+.5;vP=uWin.xy+aXY*uWin.zw;gl_Position=vec4(uAt.xy+vP*uAt.zw,0,1);}`;
// mode 0: the photo carries its own soft edge. 1: borrow the edge of the photo underneath. 2: fade out towards a rounded square
const FS = `in vec2 vUv,vP; uniform sampler2D uTex,uMask; uniform vec3 uBlack; uniform float uA,uSolid; uniform int uMode; out vec4 o;
void main(){vec4 c=texture(uTex,vUv);
  if(uMode==0){o=vec4(c.rgb*uA,c.a*uA*uSolid);return;}
  vec3 b=max(c.rgb-uBlack,0.)/(1.-uBlack);
  if(uMode==1){o=vec4(b,uSolid)*texture(uMask,vec2(vP.x,-vP.y)*.5+.5).a*uA;return;}
  b=c.rgb/max(max(c.r,max(c.g,c.b)),.001)*max(b.r,max(b.g,b.b)); // keep the pixel's own color, or faint grain turns into red, green and blue specks
  vec2 q=vP*vP;o=vec4(b,uSolid)*(1.-smoothstep(.55,1.,sqrt(sqrt(q.x*q.x+q.y*q.y))))*uA;}`;
const WHOLE = [0, 0, 1, 1];

export const span = (p) => 2 * Math.tan(p.wide * rad / 2) * p.dist; // the photo's longer side in Mpc
/** Distant galaxies are drawn larger than life so you can see what they are; nearby they shrink to true size. */
export const grow = (size, z) => clamp((z / (4 * size)) ** 0.62, 1, 24);
/** Our galaxy, Andromeda and Triangulum share one scale, so they can be compared. They hold their size on screen from `hold` (0.08 Mpc) to 24 times as far away. */
export const family = (z, hold, lift = 1) => 1 + (clamp(z / hold, 1, 24) - 1) * lift;

/** Ask for a window of a survey, box = [left, bottom, right, top] in tangents from the middle of p, at px pixels per tangent. */
export function slice(hips, p, box, px) {
  const wcs = { NAXIS: 2, NAXIS1: Math.round((box[2] - box[0]) * px), NAXIS2: Math.round((box[3] - box[1]) * px), CTYPE1: 'RA---TAN', CTYPE2: 'DEC--TAN', CUNIT1: 'deg', CUNIT2: 'deg',
    CRVAL1: p.ra, CRVAL2: p.dec, CRPIX1: 0.5 - box[0] * px, CRPIX2: 0.5 - box[1] * px, CDELT1: -1 / px / rad, CDELT2: 1 / px / rad };
  return `https://alasky.cds.unistra.fr/hips-image-services/hips2fits?${new URLSearchParams({ hips, format: 'jpg', wcs: JSON.stringify(wcs) })}`;
}

/** The color of empty sky around the edge of a picture, how much there is to see in it, and whether part of it is missing. */
function measure(b) {
  const n = 48, g = new OffscreenCanvas(n, n).getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = false; // single pixels, so that the grain of a noisy picture counts too
  g.drawImage(b, 0, 0, n, n);
  const d = g.getImageData(0, 0, n, n).data, edge = [[], [], []];
  let top = 0, white = 0;
  for (let i = 0; i < n * n; i++) {
    const c = d.subarray(i * 4, i * 4 + 3), rim = Math.min(i % n, n - 1 - i % n, Math.floor(i / n), n - 1 - Math.floor(i / n)) < 5;
    top = Math.max(top, ...c);
    if (rim) { c.forEach((v, k) => edge[k].push(v)); if (Math.min(...c) > 253) white++; }
  }
  const black = edge.map((e) => e.sort((x, y) => x - y)[Math.floor(e.length * 0.8)]);
  return { black: black.map((v) => Math.min(90, v * 1.12 + 7)), contrast: top - Math.min(...black), torn: white > 30 }; // the cutout service paints missing sky white
}

export class Photos {
  images = new Map(); cuts = []; frame = 0; live = []; surveys = {};

  constructor(gl, places, small) {
    this.gl = gl;
    this.room = small ? 9e7 : 2.6e8; // bytes of pictures to keep on the graphics card
    this.places = places.filter((p) => p.wide);
    this.prog = program(gl, VS, FS);
    this.quad = gl.createVertexArray();
    gl.bindVertexArray(this.quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  image(url, signal) {
    let i = this.images.get(url);
    if (!i) {
      this.images.set(url, i = {});
      const forget = () => { if (this.images.get(url) === i) this.images.delete(url); };
      i.ready = bitmap(url, { signal }).then((b) => {
        Object.assign(i, { w: b.width, bytes: b.width * b.height * 5.4, b: measure(b), tex: texture(this.gl, b), born: performance.now() });
        b.close();
        this.wake?.();
      }, () => { i.none = true; if (signal?.aborted) forget(); else setTimeout(forget, 8000); }); // a failed picture may be asked for again later
    }
    i.used = this.frame;
    return i;
  }

  /** Half the size on the sky, as tangents: [right, up]. */
  half(p) {
    const s = Math.tan(p.wide * rad / 2);
    return p.ar >= 1 ? [s, s / p.ar] : [s * p.ar, s];
  }

  /** Draw whatever is big enough to see. `focus` is what the visitor is looking at, `cover` comes back as how much it fills the view. */
  draw(v, focus) {
    const { gl } = this, now = performance.now();
    this.frame++;
    const list = this.places.includes(focus) || !focus?.wide ? this.places : [...this.places, focus], out = [];
    for (const p of list) {
      const q = add(p.pos, v.eye, -1), z = dot(q, v.f), size = span(p);
      if (z <= 0) continue;
      const big = p === focus ? 1 : 0, g = p.dist > 0.3 && p.dist < 1.2 ? family(z, v.hold, v.lift) : p.dist > 0.02 ? 1 + (grow(size, z) - 1) * v.lift : 1, px = size * g / z * v.focal;
      const x = dot(q, v.r) / z * v.proj[0] + v.proj[2], y = dot(q, v.u) / z * v.proj[1] + v.proj[3];
      const reach = px / Math.min(v.w, v.h) + 1;
      // From home the panorama already shows these, so a photo only takes over as you get closer.
      let a = clamp((px / v.dpr - 14) / (v.home < 1e-4 && !big ? 220 : 40), 0, 1);
      if (!big) a *= clamp(1.4 - px / Math.max(v.w, v.h) / 25, 0, 1); // so close to something else that this is one giant pixel
      if (!big && p.dist > 0.02 && p.dist < 0.3) a *= clamp(2 - v.home / 0.12, 0, 1); // the Magellanic Clouds would end up inside the enlarged Milky Way
      if (a > 0 && Math.abs(x) < reach && Math.abs(y) < reach) out.push({ p, z, g, px, x, y, a, big });
    }
    out.sort((a, b) => b.z - a.z);
    const main = out.find((o) => o.big), shy = main ? clamp(1.8 - main.px / Math.min(v.w, v.h) * 3, 0, 1) : 1;
    let cover = 0;
    this.live = [];
    gl.bindVertexArray(this.quad);
    for (const o of out.slice(-24)) {
      if (main && o.px > main.px) o.a *= shy; // a wide photo steps back for the thing you are visiting inside it
      const { p, px } = o, h = this.half(p), full = o.big && (p.photo || (p.id && `data/p/${p.id}.webp`)), k = p.dist * o.g / o.z;
      const at = [o.x, o.y, v.proj[0] * k, v.proj[1] * k], solid = o.big ? clamp((px / v.dpr - 60) / 100, 0, 1) : clamp((px / v.dpr - 260) / 300, 0, 1);
      const quad = (img, half, mode, black = [0, 0, 0], win = WHOLE) => {
        const fade = clamp((now - img.born) / 450, 0, 1);
        if (fade < 1) this.wake?.();
        bind(gl, 0, img.tex);
        this.prog.use({ uTex: 0, uMask: 1, uAt: [at[0], at[1], at[2] * half[0], at[3] * half[1]], uWin: win, uA: o.a * fade, uSolid: solid, uMode: mode, uBlack: black.map((c) => c / 255) });
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      };
      const photo = full && this.image(full);
      if (p.id && !(photo?.tex && now - photo.born > 450)) {
        const t = this.image(`data/t/${p.id}.webp`), m = Math.min(...h) * 0.9; // thumbnails leave out the faded rim
        if (t.tex) quad(t, [m, m], 2);
      }
      if (photo?.tex) {
        if (p.photo) quad(photo, h, 2, photo.b.black); else quad(photo, h, 0);
        this.sharpen(v, p, h, at, photo, quad);
      }
      if (o.big) cover = clamp((px / Math.min(v.w, v.h * 1.6) - 0.35) / 0.5, 0, 1) * o.a;
      this.live.push({ p, x: v.w / 2 * (1 + o.x), y: v.h / 2 * (1 - o.y), px });
    }
    gl.bindVertexArray(null);
    this.tidy();
    return cover;
  }

  /** Lay sharper windows over the photo, and once the view rests ask for one of exactly what is on screen. */
  sharpen(v, p, half, at, photo, quad) {
    const S = this.surveys[p.survey], now = performance.now();
    if (this.cuts.of !== p) { this.stop?.abort(); this.cuts = Object.assign([], { of: p }); }
    if (p.id) bind(this.gl, 1, photo.tex);
    for (const c of this.cuts) {
      if (!c.img.tex || (!p.id && c.img.b.torn)) continue;
      c.img.used = this.frame;
      quad(c.img, half, p.id ? 1 : 2, p.black || (p.dark ||= c.img.b.black), c.win);
    }
    if (!S && !p.twice) return;
    const see = [-1, -1, 1, 1].map((e, i) => clamp((e - at[i % 2]) / at[2 + i % 2], -half[i % 2], half[i % 2])), w = see[2] - see[0], h = see[3] - see[1];
    if (!(w > 0 && h > 0)) return;
    // big pictures take the server longer, so a quick one comes first (pixels per tangent, for at most this many pixels across)
    const has = photo.w / 2 / Math.max(...half), finest = p.twice ? has * 2 : 2 ** S.order * 512 / 58.6 / rad, want = [1000, 2100].map((most) => Math.min(at[2] * v.w / 2, finest, most / Math.max(w, h)))
      .find((px) => has < px * 0.8 && !this.cuts.some((c) => c.px > px * 0.7 && see.every((e, i) => (i < 2 ? c.box[i] <= e + w * 0.01 : c.box[i] >= e - w * 0.01))));
    if (!want) return;
    const key = see.map((e) => (e / w).toFixed(3)).join();
    if (key !== this.key) { this.key = key; this.since = now; this.stop?.abort(); }
    if (now - this.since < 250) return this.wake?.();
    this.stop = new AbortController();
    const box = p.twice ? [-half[0], -half[1], ...half] : see.map((e, i) => clamp(e + (i < 2 ? -0.08 : 0.08) * w, -half[i % 2], half[i % 2])); // a little extra, so small moves need nothing new
    const c = { box, px: p.twice ? finest : want, img: p.twice ? this.image(`data/p/${p.id}-2x.webp`) : this.image(slice(S.url, p, box, want), this.stop.signal), win: [0, 1].flatMap((i) => (box[i] + box[i + 2]) / 2 / half[i]).concat([0, 1].map((i) => (box[i + 2] - box[i]) / 2 / half[i])) };
    const { cuts, stop } = this;
    cuts.push(c);
    cuts.sort((a, b) => a.px - b.px);
    this.busy = stop;
    setTimeout(() => { if (this.busy === stop) this.busy = null; }, 2e4); // it may still come, but nobody is waiting for it anymore
    c.img.ready.then(() => { if (this.busy === stop) this.busy = null; if (stop.signal.aborted) cuts.splice(cuts.indexOf(c), 1); this.wake?.(); });
  }

  /** A picture of the whole field around p from one survey: null if it has never been there, undefined if its server is down. */
  async find(name, p) {
    const s = Math.tan(p.wide * rad / 2), url = name === 'legacy' // their own server is the quickest, and covers the north too
      ? `https://www.legacysurvey.org/viewer/cutout.jpg?ra=${p.ra.toFixed(6)}&dec=${p.dec.toFixed(6)}&layer=ls-dr${p.dec > 32 ? 9 : 10}&size=512&pixscale=${(p.wide * 3600 / 512).toFixed(4)}`
      : slice(this.surveys[name].url, p, [-s, -s, s, s], 300 / s);
    const i = this.image(url, AbortSignal.timeout(2e4));
    await i.ready;
    return i.none ? undefined : i.tex && !i.b.torn && i.b.contrast > 14 ? url : null;
  }

  /** Forget the pictures that have gone unseen the longest. */
  tidy() {
    if (this.frame % 60) return;
    let sum = 0;
    for (const [k, i] of [...this.images].sort((a, b) => b[1].used - a[1].used)) {
      sum += i.bytes || 0;
      if (sum < this.room || !i.tex || i.used > this.frame - 120) continue;
      this.gl.deleteTexture(i.tex);
      this.images.delete(k);
      const n = this.cuts.findIndex((c) => c.img === i);
      if (n >= 0) this.cuts.splice(n, 1);
    }
  }
}
