// One camera for every scale. It looks at a focus point F from a distance d, with north always up.
import { dir, rad, trail } from './cosmos.js';

export const HOME = 3e-7; // a light-year in Mpc: as close to home as the view gets
const FAR = 42000;
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const mix = (a, b, k) => a + (b - a) * k;
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
const turn = (a, b) => ((b - a) % 360 + 540) % 360 - 180; // the short way round, in degrees
const ease = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

export function basis(yaw, pitch) {
  const f = dir(yaw, pitch), a = yaw * rad, s = Math.sin(pitch * rad);
  return { f, r: [Math.sin(a), -Math.cos(a), 0], u: [-Math.cos(a) * s, -Math.sin(a) * s, Math.cos(pitch * rad)] };
}

/** Zoom out, travel, zoom in: the smoothest route between two views (van Wijk and Nuij, 2003). */
export function route(w0, w1, u1) {
  const p = 1.35;
  if (u1 < 1e-6 * Math.max(w0, w1)) {
    const s = Math.log(w1 / w0);
    return { length: Math.abs(s) / p, at: (k) => [k, w0 * Math.exp(s * k)] };
  }
  const r = [w0, w1].map((w, i) => -Math.asinh((w1 * w1 - w0 * w0 + (i ? -1 : 1) * p ** 4 * u1 * u1) / (2 * w * p * p * u1)));
  const length = (r[1] - r[0]) / p;
  return { length, at(k) {
    const s = p * k * length + r[0];
    return [w0 / (p * p) * (Math.cosh(r[0]) * Math.tanh(s) - Math.sinh(r[0])) / u1, w0 * Math.cosh(r[0]) / Math.cosh(s)];
  } };
}

export class Camera {
  F = [0, 0, 0]; d = HOME; tele = 1; min = HOME;
  scale = HOME; // d, but never jumping: decides which layers are shown
  shift = [0, 0]; shiftTo = [0, 0]; // moves the center of the view so the sign doesn't cover the subject
  spin = [0, 0]; push = 0; flight = null; drift = 0; hold = false; // hold: keep facing the same way while backing off

  constructor(stops, still) {
    this.stops = stops;
    this.still = still; // the visitor asked for reduced motion
    this.yaw = stops[0].yaw;
    this.pitch = stops[0].pitch;
  }

  get out() { return Math.max(this.d, len(this.F)); } // how far along the trail you are

  /** Where the trail itself would look, at viewing distance d. */
  path(d) {
    const t = trail(d), S = this.stops;
    let i = 1;
    while (i < S.length - 1 && t > trail(S[i].d)) i++;
    const a = S[i - 1], b = S[i], k = clamp((t - trail(a.d)) / (trail(b.d) - trail(a.d)), 0, 1);
    return { F: a.F.map((_, j) => d * mix(a.F[j] / a.d, b.F[j] / b.d, k)), yaw: a.yaw + turn(a.yaw, b.yaw) * k, pitch: mix(a.pitch, b.pitch, k) };
  }

  /** Multiply the distance by k. Nearing goes towards A if given; leaving always leads back to the trail. */
  zoom(k, A) {
    if (this.tele > 1 && k > 1) { this.tele = Math.max(1, this.tele / k); return; }
    if (k < 1 && !A && this.d <= this.min * 1.001 && this.min === HOME) { this.tele = Math.min(5, this.tele / k); return; }
    const d = clamp(this.d * k, this.min, FAR), a = this.path(this.d), b = this.path(d);
    k = d / this.d;
    if (A) this.F = add(A, add(this.F, A, -1), k);
    else {
      const off = add(this.F, a.F, -1), far = len(off);
      if (d > far) {
        this.F = add(b.F, off, k > 1 ? k ** -1.6 : k);
        const keep = k > 1 && !this.hold ? k ** -0.22 : 1;
        this.yaw = b.yaw + turn(a.yaw, this.yaw) * keep;
        this.pitch = b.pitch + (this.pitch - a.pitch) * keep;
      }
    }
    this.d = d;
  }

  /** Slide the depth of the focus to that of A without changing the picture. */
  anchor(A) {
    const { f } = basis(this.yaw, this.pitch), eye = add(this.F, f, -this.d), z = dot(add(A, eye, -1), f);
    if (z > 0) { this.d = z; this.F = add(eye, f, z); }
  }

  drag(dx, dy, mode, limit) {
    const { r, u } = basis(this.yaw, this.pitch), k = 1 / (this.focal * this.tele);
    if (mode === 'pan') {
      this.F = add(add(this.F, r, -dx * this.d * k), u, dy * this.d * k);
      if (limit) {
        const off = add(this.F, limit.at, -1), x = dot(off, r), y = dot(off, u);
        this.F = add(add(this.F, r, clamp(x, -limit.x, limit.x) - x), u, clamp(y, -limit.y, limit.y) - y);
      }
    } else if (mode === 'look') {
      this.yaw += dx * k / rad / Math.max(0.3, Math.cos(this.pitch * rad));
      this.pitch = clamp(this.pitch + dy * k / rad, -88, 88);
    } else {
      this.yaw -= dx * 0.2;
      this.pitch = clamp(this.pitch - dy * 0.2, -88, 88);
    }
  }

  jump(to) { Object.assign(this, { flight: null, push: 0, tele: 1, spin: [0, 0], shift: this.shiftTo, F: to.F, d: to.d, scale: to.d, yaw: to.yaw ?? this.yaw, pitch: to.pitch ?? this.pitch }); }

  /** Travel to a view. Resolves true on arrival, false if the visitor took over. */
  fly(to, speed = 1) {
    this.stop();
    if (this.still) { this.jump(to); return Promise.resolve(true); }
    const from = { F: this.F, d: this.d, yaw: this.yaw, pitch: this.pitch, tele: this.tele };
    const dy = turn(this.yaw, to.yaw ?? this.yaw), dp = (to.pitch ?? this.pitch) - this.pitch;
    const eye = add(this.F, basis(this.yaw, this.pitch).f, -this.d), end = add(to.F, basis(to.yaw ?? this.yaw, to.pitch ?? this.pitch).f, -to.d);
    const leaving = len(eye) < 1e-5 && len(to.F) > 4 * to.d, coming = len(to.F) < 1e-9 && to.d <= HOME && len(this.F) > 4 * this.d;
    let length, at;
    if (leaving || coming) {
      // Between home and a place, speed up out of one and slow down into the other, all in a straight line.
      const [far, near] = leaving ? [end, to.d] : [eye, this.d], L = len(far) + near, half = L / 2, n1 = Math.log(half / HOME), n2 = Math.log(half / near);
      const way = far.map((v) => v / len(far));
      length = (n1 + n2) / 1.35;
      at = (k) => {
        const x = (leaving ? k : 1 - k) * (n1 + n2), s = x < n1 ? HOME * Math.exp(x) : L - half * Math.exp(n1 - x);
        this.d = Math.min(s, L - s);
        this.F = add(way.map((v) => v * s), basis(this.yaw, this.pitch).f, this.d);
      };
    } else {
      const gap = add(to.F, from.F, -1), way = route(from.d, to.d, len(gap));
      length = way.length;
      at = (k) => { const [u, w] = way.at(k); this.F = add(from.F, gap, u); this.d = w; };
    }
    const ms = clamp(700 + length * 330, 1300, 6500) / speed, angle = Math.hypot(dy, dp);
    return new Promise((done) => {
      this.flight = { t: 0, ms: Math.max(ms, angle * 12 / speed), done, step: (t) => {
        const k = ease(t), head = ease(clamp(t / (leaving ? 0.6 : 1), 0, 1));
        this.yaw = from.yaw + dy * head;
        this.pitch = from.pitch + dp * head;
        this.tele = mix(from.tele, 1, Math.min(1, t * 3));
        at(k);
        if (t >= 1) Object.assign(this, { F: to.F, d: to.d });
      } };
    });
  }

  /** The visitor took over. */
  stop() {
    const f = this.flight;
    this.flight = null;
    this.push = 0;
    this.spin = [0, 0];
    f?.done(false);
  }

  /** Advance by dt milliseconds. Returns whether anything moved. */
  tick(dt) {
    const before = [this.d, ...this.F, this.yaw, this.pitch, this.tele, ...this.shift, this.scale];
    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt / f.ms);
      f.step(f.t);
      if (f.t === 1) { this.flight = null; f.done(true); }
    } else {
      if (Math.abs(this.push) > 1e-4) {
        const step = this.push * (1 - Math.exp(-dt / 90));
        this.push -= step;
        this.zoom(Math.exp(step), this.towards);
      } else this.push = 0;
      if (this.spin[0] || this.spin[1]) {
        this.drag(this.spin[0] * dt, this.spin[1] * dt, this.mode, this.limit);
        const slow = Math.exp(-dt / 240);
        this.spin = this.spin.map((v) => (Math.abs(v) < 0.004 ? 0 : v * slow));
      }
      if (this.drift && !this.still) this.yaw += this.drift * dt;
    }
    const ease_ = 1 - Math.exp(-dt / 260);
    this.shift = this.shift.map((v, i) => { const n = v + (this.shiftTo[i] - v) * ease_; return Math.abs(n - this.shiftTo[i]) < 1e-4 ? this.shiftTo[i] : n; });
    const gap = Math.log(this.d / this.scale), most = dt / 110;
    this.scale = Math.abs(gap) < 1e-4 ? this.d : this.scale * Math.exp(clamp(gap, -most, most));
    return before.some((v, i) => v !== [this.d, ...this.F, this.yaw, this.pitch, this.tele, ...this.shift, this.scale][i]);
  }

  /** Everything the renderer needs. w, h in device pixels. */
  view(w, h, dpr) {
    this.focal = 0.75 * Math.sqrt(w * h) / dpr;
    const b = basis(this.yaw, this.pitch), focal = this.focal * dpr * this.tele, eye = add(this.F, b.f, -this.d), { r, u, f } = b;
    return { ...b, eye, d: this.scale, home: len(eye), tele: this.tele, focal, w, h, dpr, cover: 0,
      lift: clamp(Math.log(len(eye) / 0.03) / 2.6, 0, 1), // 0 in our own galaxy, where everything is true to scale, 1 once you are well out of it
      hold: 0.08 * Math.max(1, Math.sqrt(h / w)), // see family() in photo.js; on an upright phone the galaxies have to share a narrow screen
      R: [r[0], u[0], f[0], r[1], u[1], f[1], r[2], u[2], f[2]], proj: [focal / (w / 2), focal / (h / 2), ...this.shift] };
  }
}

/** Where a point lands on screen, in device pixels, and its depth. Null when it is behind you. */
export function project(v, p) {
  const q = add(p, v.eye, -1), z = dot(q, v.f);
  if (z <= 0) return null;
  return [v.w / 2 * (1 + v.proj[2]) + dot(q, v.r) / z * v.focal, v.h / 2 * (1 - v.proj[3]) - dot(q, v.u) / z * v.focal, z];
}
