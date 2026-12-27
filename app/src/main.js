import { dir, distOfZ, light, lightYears, LY, OLD, rad, untrail, when, yearsOf } from './cosmos.js';
import { add, Camera, clamp, dot, HOME, len, project } from './camera.js';
import { start } from './gl.js';
import { Photos, span } from './photo.js';
import { Scene } from './scene.js';
import { STOPS } from './stops.js';
import { $, Atlas, color, constellation, Pins, rainbow, Ruler, Sign } from './ui.js';

const still = matchMedia('(prefers-reduced-motion: reduce)').matches, canvas = $('#view'), stage = $('#stage');
const phone = () => innerWidth < 760;

// ---------------------------------------------------------------- where the subject may go without hiding under the sign
function free() {
  const s = $('#sign').getBoundingClientRect(), w = innerWidth, x = $('#sign').classList.contains('folded') ? 0 : s.right;
  const above = { x: 0, y: 64, w, h: Math.max(140, s.top - 72) }, beside = { x, y: 20, w: w - x, h: innerHeight - $('#trail').offsetHeight - 40 };
  return phone() || Math.min(above.w, above.h) > Math.min(beside.w, beside.h) ? above : beside; // a tablet held upright has more room above the sign
}
const middle = () => { const f = free(); return [(f.x + f.w / 2) / innerWidth * 2 - 1, 1 - (f.y + f.h / 2) / innerHeight * 2]; };
if (location.hash.length < 3) { // the poster is the same sky, so line it up with what is about to be drawn over it
  const [x, y] = middle(), size = 2.1 * Math.sqrt(innerWidth * innerHeight);
  stage.style.backgroundSize = `${size}px`;
  stage.style.backgroundPosition = `${(1 + x) / 2 * innerWidth - size / 2}px ${(1 - y) / 2 * innerHeight - size / 2}px`;
} else stage.style.backgroundImage = 'none';
const [data, sky] = await Promise.all(early); // from index.html
const places = data.places, byId = {};
for (const p of places) { p.dist = p.mpc; p.pos = dir(p.ra, p.dec).map((v) => v * p.mpc); p.kind = 'place'; byId[p.id] = p; }

const gl = start(canvas), cam = new Camera(STOPS, still), ruler = new Ruler(), sign = new Sign(byId), pins = new Pins(places), atlas = new Atlas(places, sky);
const small = Math.min(innerWidth, innerHeight) < 600, scene = gl && new Scene(gl, small), photos = gl && new Photos(gl, places, small);
let now = { kind: 'stop', i: 0 }, W, H, dpr, view, cover = 0, glow = 0, spot = [0, 0], thin = 0, wakeUntil = 0, touring = 0, visits = 0, idle = performance.now(), intro = true;
let leave, framed = 0;
const left = new Promise((r) => { leave = r; }); // the far galaxies are a big download, so they wait until somebody sets out
const wake = (ms = 120) => { wakeUntil = Math.max(wakeUntil, performance.now() + ms); };

function aimView() {
  cam.shiftTo = middle();
  if (now.wide && gl && cam.d === framed && !cam.flight) fit(); // a photo that was shown whole stays whole when the sign folds or the phone turns
  wake();
}
sign.onresize = aimView;

// Sharpness and share of dots, stepping down on machines that can't keep up.
const LEVELS = [[2, 1], [1.5, 0.8], [1.2, 0.5], [1, 0.3], [0.8, 0.15]];
let level = 0, slow = 0, loading = 0, settled = Infinity, busyAt = 0;

function resize() {
  dpr = Math.min(devicePixelRatio || 1, LEVELS[level][0], Math.sqrt(4.4e6 / (innerWidth * innerHeight)));
  if (scene) scene.share = LEVELS[level][1];
  W = canvas.width = Math.round(innerWidth * dpr);
  H = canvas.height = Math.round(innerHeight * dpr);
  scene?.resize(W, H);
  pins.pool.forEach(pins.fit);
  view = cam.view(W, H, dpr);
  sign.fit();
}

// ---------------------------------------------------------------- going places
const TITLE = document.title, entitle = (name) => { document.title = name === STOPS[0].name ? TITLE : `${name} · Lightcone`; };
const stopAt = (out) => STOPS.findIndex((s) => out < s.reach);

/** The view that shows a photographed thing whole. */
function frame(p) {
  const f = free(), [hx, hy] = photos.half(p), fill = phone() ? 1.02 : 0.94;
  cam.view(W, H, dpr);
  return { F: p.pos, d: cam.focal * Math.max(2 * hx * p.dist / (f.w * fill), 2 * hy * p.dist / (f.h * fill)), yaw: p.ra, pitch: p.dec };
}

function fit() {
  const p = now, to = frame(p);
  framed = to.d;
  cam.min = Math.min(cam.min, to.d);
  cam.fly(to, 2).then((there) => { if (there && now === p) settle(p); });
}

function settle(p) { // limits while a photo is open
  const [hx, hy] = photos.half(p), S = photos.surveys[p.survey], finest = S ? 58.6 * rad / 2 ** S.order / 512 : 2 * Math.max(hx, hy) / (p.twice ? 3600 : 2400);
  cam.min = Math.min(cam.focal * finest * p.dist / 3, cam.d);
  cam.limit = { at: p.pos, x: hx * p.dist, y: hy * p.dist };
}

async function visit(t, { speed = 1, jump = false } = {}) {
  const me = ++visits, was = now;
  if (t.kind === 'stop') t = stop(t.i);
  now = t;
  framed = 0;
  cam.min = HOME;
  cam.limit = null;
  cam.drift = 0;
  cam.hold = t.kind === 'sky';
  aimed = null;
  $('#tip').hidden = true;
  let to;
  if (t.kind === 'stop') {
    const s = STOPS[t.i];
    if (!intro || t.i) sign.stop(t.i);
    to = { F: s.F, d: s.d, yaw: s.yaw, pitch: s.pitch };
    if (s.fit && gl) { const f = free(); to.d *= clamp(s.fit * cam.focal / Math.min(f.w, f.h), 1, 2.2); }
    if (!t.i && was.pos) to = { F: s.F, d: s.d }; // coming home, keep facing where you came from
  } else if (t.kind === 'sky') to = { F: [0, 0, 0], d: HOME, yaw: t.ra, pitch: t.dec };
  else if (t.view) to = { F: t.pos.map((v) => v * (t.pull ?? 1)), d: t.view, yaw: t.face?.[0] ?? t.ra, pitch: t.face?.[1] ?? t.dec };
  if (t.kind !== 'stop') { intro = false; t.write(); }
  entitle(t.name || STOPS[t.i].name);
  if (!gl) { stage.style.background = t.id && t.wide ? `#000 url(data/p/${t.id}.webp) center / contain no-repeat` : ''; const d = t.dist || STOPS[t.i]?.d || HOME; ruler.update(d, stopAt(d)); return; }
  aimView();
  if (t.wide) { to = frame(t); framed = to.d; }
  if (still || jump) { canvas.classList.remove('blink'); void canvas.offsetWidth; canvas.classList.add('blink'); }
  if (jump) cam.jump(to);
  const there = jump || await cam.fly(to, speed);
  if (me !== visits) return;
  if (t.wide) settle(t);
  if (there && t.kind === 'stop') cam.drift = 0.0011;
  idle = performance.now();
  wake(500);
  return there;
}

/** The visitor has wandered off by themselves: put up the sign for wherever that is. */
function wander(i = stopAt(cam.out)) {
  if (now.kind === 'stop' && now.i === i) return;
  now = stop(i);
  cam.min = HOME;
  cam.limit = null;
  cam.hold = intro = false;
  visits++;
  sign.stop(i);
  entitle(STOPS[i].name);
  if (location.hash.length > 2) history.replaceState(null, '', '#/');
}

// the named stars, nearest first, each with a small signpost of its own
const stars = sky.stars.map((s) => ({ ...s, id: `star/${encodeURIComponent(s.name)}`, dist: s.pc / 1e6, pos: dir(s.ra, s.dec).map((v) => v * s.pc / 1e6), plain: true })).sort((a, b) => a.dist - b.dist);
const bright = (list) => list.sort((a, b) => a.mag - b.mag), close = bright(stars.filter((s) => s.pc < 45));
const stop = (i) => ({ kind: 'stop', i, stars: i === 1 && close });

for (const p of places) p.write = () => { const i = places.indexOf(p); sign.place(p, places[i - 1], places[i + 1]); };

// ---------------------------------------------------------------- galaxies without a page of their own
const KIND = { 0: 'galaxy', 1: 'giant old galaxy', 2: 'galaxy busy making stars', 3: 'quasar', 4: 'galaxy from Euclid’s new map', 5: 'quasar', 6: 'baby galaxy, found by Webb' };
function galaxy({ ra, dec, z, dist = distOfZ(z), kind = 0, id, name, wide, radius }) {
  const known = places.find((p) => p.wide && p.dist > 0.02 && Math.abs(p.dec - dec) < 0.04 && Math.abs(p.ra - ra) * Math.cos(dec * rad) < 0.04 && Math.abs(p.dist / dist - 1) < 0.3);
  if (known) return known;
  const yr = yearsOf(dist), stretch = z ?? dist / 4450, where = constellation(sky, ra, dec);
  const p = { kind: 'galaxy', ra, dec, dist, yr, pos: dir(ra, dec).map((v) => v * dist), ar: 1, name: name || `A ${KIND[kind]} in ${where}`,
    wide: wide || clamp((radius ? radius * 3.1 : 0.09 * (1 + stretch)) / dist / rad, 36 / 3600, 3) };
  p.sharper = kind === 6 ? ['webb', 'hubble'] : kind === 4 ? ['euclid'] : [];
  p.faint = kind === 6;
  if (!name) p.ring = Math.max(2.6 / 3600 * rad * dist, 0.014 * (1 + stretch)); // around this one, and not its neighbors
  p.write = () => {
    const lines = [], quasar = kind === 3 || kind === 5;
    if (quasar) lines.push('A quasar is a giant black hole in the middle of a galaxy, swallowing gas so fast that the glow outshines all the stars around it.');
    lines.push(light(dist, yr, name ? 'It' : 'The one in the middle'));
    if (stretch > 0.03) lines.push(`${dist > OLD ? 'The same growth' : 'Space has grown since then, and'} stretched that light to ${(1 + stretch).toFixed(stretch < 1 ? 2 : 1)} times its length.`);
    if (!name) lines.push('It has a catalog number and no name. There is a fair chance you are the first person ever to stop and look at it.');
    sign.plain(p.name, lines, color(dist), (id ? '<canvas class="rainbow" id="rainbow" role="img" aria-label="The spectrum of this galaxy"></canvas><p class="small" id="rainbow-note" hidden>Its light, spread into a rainbow by DESI. The dark gaps and bright lines are the fingerprints of its atoms, and they show how far away it is.</p>' : '')
      + `<div class="way"><p class="actions"><button class="go" id="another">Show me another</button><a class="quiet" href="#/${STOPS[stopAt(dist)].id}">What’s around it</a></p></div><p class="small" id="credit">${credit(p)}</p>`);
    $('#another').onclick = () => another(name ? 'card' : dist < 1500 ? 'near' : 'deep');
    if (id) rainbow($('#rainbow'), $('#rainbow-note'), id, z).catch(() => $('#rainbow')?.remove());
  };
  return p;
}

const credit = (p) => (p.credit ? `Photo: ${p.credit}` : p.none || '');

/** Find a picture of any spot in the sky: a quick one first, then a sharper survey if there is one. */
async function findPicture(p) {
  if (p.photo || !photos) return;
  let down = false;
  const look = async (s) => { const url = await photos.find(s, p); down ||= url === undefined; return url; };
  if (p.photo = await look('legacy')) { p.survey = p.dec > 32 ? 'panstarrs' : 'legacy'; p.credit = 'DESI Legacy Imaging Surveys'; wake(600); }
  for (const s of p.photo ? p.sharper : [...p.sharper, ...(p.wide > 0.08 ? ['dss', 'panstarrs'] : ['panstarrs', 'dss'])]) {
    const url = await look(s);
    if (url) { Object.assign(p, { photo: url, survey: s, credit: photos.surveys[s].credit, dark: photos.image(url).b.black }); wake(600); break; }
  }
  if (!p.credit) p.none = down ? 'The picture server is not answering. Try again in a minute.' : 'No survey has a public picture of this spot yet.';
  else if (p.faint && p.credit.includes('Legacy')) p.credit += '. It was taken from the ground, and the baby galaxy in the middle is too faint to show up. Only Webb can see it.';
  if (now === p && $('#credit')) $('#credit').textContent = credit(p);
}

const tidy = (name) => name.replace(/^([A-Za-z]+)0*(\d)/, '$1 $2'); // NGC0891 -> NGC 891
async function open(hit) {
  if (hit.name === 'card' || hit.name === 'local') {
    const L = scene.layers.local.meta, d = len(hit.at), dec = Math.asin(hit.at[2] / d) / rad, ra = (Math.atan2(hit.at[1], hit.at[0]) / rad + 360) % 360;
    return go(`at/${ra.toFixed(5)},${dec.toFixed(5)},${d.toPrecision(5)}mpc${hit.name === 'card' ? `,${L.names[hit.index]},${(hit.radius).toPrecision(3)}` : ''}`);
  }
  const buf = await (await fetch(`data/side/${hit.name}/${Math.floor(hit.index / 4096)}.bin?v=${scene.layers[hit.name].meta.v}`)).arrayBuffer(), n = buf.byteLength / 20, i = hit.index % 4096;
  const f = (k) => new Float32Array(buf, n * (8 + 4 * k), n)[i], id = new BigInt64Array(buf, 0, n)[i];
  go(`at/${f(0).toFixed(5)},${f(1).toFixed(5)},${f(2).toFixed(5)},${hit.kind || 0},${id}`);
}

/** Fly to any dot of a layer, or to any nearby galaxy that has a photo. */
function another(name) {
  const L = scene?.layers[name === 'card' ? 'local' : name], any = (n) => Math.floor(Math.random() * n);
  if (!L?.chunks.length) return lucky();
  if (name !== 'card') return open(scene.dot(name, any(L.chunks[0].n)));
  const c = scene.cards[any(scene.cards.length)];
  open({ name, index: c[7], at: c.slice(0, 3), radius: c[6] });
}

// ---------------------------------------------------------------- addresses
const go = (hash) => { location.hash = `#/${hash}`; };
async function route(first) {
  touring = 0;
  let path = location.hash.slice(2);
  try { path = decodeURIComponent(path); } catch { /* a mangled link, which will lead home */ }
  const [a, b] = path.split('/'), opt = { jump: first === true && !!a && a !== 'atlas' };
  if (a === 'atlas') { atlas.cameFrom ||= first !== true; atlas.open(b === 'find'); return; }
  if (atlas.el.open) atlas.el.close();
  atlas.cameFrom = false;
  if (byId[a]) return visit(byId[a], opt);
  const i = STOPS.findIndex((s) => s.id === a);
  if (i > 0) return visit({ kind: 'stop', i }, opt);
  if (a === 'star') {
    const i = stars.findIndex((x) => x.name === b), s = stars[i];
    if (s) {
      const f = sky.figures.find((x) => x.name === constellation(sky, s.ra, s.dec));
      return visit({ ...s, kind: 'sky', ring: s.dist * (phone() ? 0.036 : 0.022), write: () => sign.plain(s.name, [`This star is ${lightYears(s.dist)} away. The light reaching you tonight left ${when(s.dist * LY)}.`], color(s.dist),
        `<div class="way">${f ? `<p class="actions"><a class="go" href="#/constellation/${f.id}">See ${f.name}</a></p>` : ''}${sign.walk(stars[i - 1], stars[i + 1])}</div>`) });
    }
  }
  if (a === 'constellation') {
    const f = sky.figures.find((x) => x.id === b);
    if (f) {
      const [x, y, z] = f.at, ra = Math.atan2(y, x) / rad, dec = Math.asin(z) / rad, corners = [];
      for (let i = 0; i < f.seg.length; i += 3) { const c = f.seg.slice(i, i + 3); if (Math.abs(len(c) - 100) > 0.02) corners.push(c); } // exactly 100 parsecs means no star there, see pipeline/stars.py
      corners.sort((a, b) => len(a) - len(b));
      const deep = len(corners.at(-1)) / 1e6, near = len(corners[0]) / 1e6, on = (c, s) => dot(c, dir(s.ra, s.dec)) / len(c) > 0.999998, mine = bright(stars.filter((s) => corners.some((c) => on(c, s))));
      for (const [c, name] of [[corners[0], 'Nearest star'], [corners.at(-1), 'Farthest star']]) if (!mine.some((s) => on(c, s))) mine.unshift({ id: `constellation/${f.id}`, name, pos: c.map((v) => v / 1e6), dist: len(c) / 1e6, plain: true, key: name + f.id });
      const words = (away) => {
        sign.plain(f.name, away ? [`From the side it falls apart. What looks flat from home is ${lightYears(deep)} deep, and it only makes a picture if you stand at one end.`]
          : [`These stars only look like neighbors. The nearest is ${lightYears(near)} away, the farthest ${lightYears(deep)}.`], undefined, `<div class="way"><p class="actions"><button class="go" id="side">See it from ${away ? 'home' : 'the side'}</button></p></div>`);
        $('#side').onclick = () => {
          words(!away);
          cam.fly(!away ? { F: f.at.map((v) => v * deep / 2), d: deep * (phone() ? 1.1 : 0.75), yaw: ra + 90, pitch: 12 } : { F: [0, 0, 0], d: HOME, yaw: ra, pitch: dec }).then(() => wake(500));
        };
      };
      return visit({ kind: 'sky', figure: f.id, name: f.name, ra, dec, stars: mine, write: () => words(false) });
    }
  }
  if (a === 'named') {
    const n = (await (await fetch('data/names.json')).json())[+b];
    if (n) {
      const g = galaxy({ name: n[0], ra: n[2], dec: n[3], dist: n[4], wide: n[5] / 60 * 1.7 });
      if (g.sharper) findPicture(g);
      return visit(g, opt);
    }
  }
  if (a === 'at' && b) {
    const [ra, dec, z = '', k, id] = b.split(','), near = z.endsWith('mpc');
    if (+ra >= 0 && +ra < 360 && Math.abs(dec) <= 90 && parseFloat(z) > 0) {
      const g = near ? galaxy({ ra: +ra, dec: +dec, dist: parseFloat(z), name: /^[A-Z]+\d[\w+-]{0,12}$/.test(k) && tidy(k), radius: +id }) // only a catalog number, or a link could put any words on the sign
        : galaxy({ ra: +ra, dec: +dec, z: +z, kind: +k, id: +k < 4 && /^\d+$/.test(id) ? id : null });
      if (g.sharper) findPicture(g);
      return visit(g, opt);
    }
  }
  return visit({ kind: 'stop', i: 0 }, { jump: first === true });
}
addEventListener('hashchange', route);
document.addEventListener('click', (e) => { // following a link to where the address already points should still go there
  const a = e.target.closest?.('a[href^="#/"]');
  if (!a) return;
  if (a.id === 'shut' && atlas.cameFrom) { e.preventDefault(); history.back(); return; }
  if (a.getAttribute('href') === (location.hash || '#/')) { e.preventDefault(); route(); }
});

// ---------------------------------------------------------------- the guided flight, and luck
async function takeOff() {
  const me = touring = performance.now();
  intro = false;
  for (let i = 1; i < STOPS.length; i++) {
    if (!await visit({ kind: 'stop', i }, { speed: 0.75 }) || touring !== me) return;
    history.replaceState(null, '', `#/${STOPS[i].id}`);
    await new Promise((r) => setTimeout(r, 9000)); // time to read the sign, and the same as in style.css
    if (touring !== me) return;
  }
  touring = 0;
}
$('#take-off').onclick = takeOff;
const seen = new Set();
const lucky = $('#surprise').onclick = () => {
  if (scene?.layers.deep && Math.random() < 0.2) return another(Math.random() < 0.6 ? 'near' : 'deep');
  if (seen.size > places.length - 5) seen.clear();
  let p;
  do p = places[Math.floor(Math.random() * places.length)]; while (seen.has(p.id) || p === now);
  seen.add(p.id);
  go(p.id);
};

// ---------------------------------------------------------------- hands on
let aimed = null, wheelAt = 0, pace = 1;
const taken = () => { touring = 0; intro = false; cam.drift = 0; idle = performance.now(); if (cam.flight) { cam.stop(); if (now.wide) settle(now); } };
const photoSize = () => (now.wide && photos ? span(now) / Math.max(1e-30, dot(add(now.pos, view.eye, -1), view.f)) * view.focal / dpr : 0);
const mode = () => (now.wide && photoSize() > Math.min(innerWidth, innerHeight) * 0.6 ? 'pan' : cam.out < 3e-5 ? 'look' : 'orbit');

/** Decide what a zoom towards (x, y) is heading for. */
function aim(x, y) {
  aimed = null;
  cam.towards = null;
  if (now.wide && photoSize() > 220) {
    const z = dot(add(now.pos, view.eye, -1), view.f), ox = (x * dpr - W / 2 * (1 + view.proj[2])) / view.focal * z, oy = (H / 2 * (1 - view.proj[3]) - y * dpr) / view.focal * z;
    cam.anchor(now.pos);
    cam.towards = add(add(add(view.eye, view.f, z), view.r, ox), view.u, oy);
    return;
  }
  const pin = pins.near(x, y, view, 90);
  if (pin) aimed = pin;
  else {
    const hit = cam.out > 0.2 && scene.pick(view, x * dpr, y * dpr);
    if (hit?.at) aimed = { hit, pos: hit.at, dist: len(hit.at) };
  }
  if (aimed && cam.d > HOME * 1.01) { cam.anchor(aimed.pos); cam.towards = aimed.pos; }
}
function wheel(e) {
  const words = $('#words');
  if (e.target.closest('#sign') && words.scrollHeight > words.clientHeight + 2) return; // a long sign scrolls itself
  e.preventDefault();
  taken();
  const since = performance.now() - wheelAt, px = clamp(e.deltaY * (e.deltaMode ? 18 : 1), -240, 240);
  pace = since > 400 ? 1 : Math.min(2, pace + Math.abs(px) / 1800); // keep scrolling and you pick up speed
  const k = px * (e.ctrlKey ? 0.011 : now.wide ? 0.0026 : 0.0036 * pace);
  if (k < 0 && since > 260) aim(e.clientX, e.clientY);
  if (k > 0) { aimed = null; cam.towards = null; }
  wheelAt = performance.now();
  cam.push = clamp(cam.push + k, -1.2, 1.2);
}
addEventListener('wheel', (e) => { if (!atlas.el.open) wheel(e); }, { passive: false });

const fingers = new Map();
let grip = null;
function noClick() { // a drag that ends on a link should not follow it
  const stop = (e) => { e.preventDefault(); e.stopPropagation(); };
  addEventListener('click', stop, { capture: true, once: true });
  setTimeout(() => removeEventListener('click', stop, true), 60); // not every browser sends that click, and the next one is meant
}
stage.addEventListener('pointerdown', (e) => {
  if (e.target.closest('#sign') || (e.pointerType === 'mouse' && e.button)) return;
  taken();
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
  cam.mode = mode();
  grip = { x: e.clientX, y: e.clientY, t: performance.now(), moved: fingers.size > 1, pin: e.target.closest('.pin') };
});
addEventListener('pointermove', (e) => {
  const was = fingers.get(e.pointerId);
  if (!was) { if (e.pointerType === 'mouse' && e.target === canvas) hover(e.clientX, e.clientY); else $('#tip').hidden = true; return; }
  const to = [e.clientX, e.clientY], dx = to[0] - was[0], dy = to[1] - was[1];
  if (!grip.moved && Math.hypot(to[0] - grip.x, to[1] - grip.y) < 7) return;
  if (!grip.moved) { grip.moved = true; canvas.setPointerCapture?.(e.pointerId); $('#tip').hidden = true; }
  if (fingers.size === 2) {
    const other = [...fingers].find(([id]) => id !== e.pointerId)[1], a = Math.hypot(was[0] - other[0], was[1] - other[1]), b = Math.hypot(to[0] - other[0], to[1] - other[1]);
    if (!grip.zooms) { grip.zooms = []; aim((to[0] + other[0]) / 2, (to[1] + other[1]) / 2); }
    if (a > 10 && b > 10) { cam.zoom(clamp(a / b, 0.7, 1.4), b > a ? cam.towards : null); grip.zooms.push([performance.now(), Math.log(a / b)]); }
    cam.drag(dx / 2, dy / 2, cam.mode, cam.limit);
  } else {
    cam.drag(dx, dy, cam.mode, cam.limit);
    const t = performance.now(), dt = Math.max(8, t - (grip.last || t - 16));
    grip.v = [dx / dt, dy / dt];
    grip.last = t;
  }
  fingers.set(e.pointerId, to);
  idle = performance.now();
  wake();
});
const lift = (e) => {
  if (!fingers.delete(e.pointerId)) return;
  if (fingers.size) {
    grip.moved = true;
    const z = (grip.zooms || []).filter(([t]) => performance.now() - t < 90).reduce((s, [, k]) => s + k, 0); // a brisk pinch coasts on
    if (z > 0) cam.towards = null;
    if (!still) cam.push = clamp(z * 3.3, -1.5, 1.5);
    return wake();
  }
  if (!grip.moved && e.type === 'pointerup' && !grip.pin && performance.now() - grip.t < 600) tap(e.clientX, e.clientY);
  else if (grip.v && performance.now() - grip.last < 60 && !still) cam.spin = grip.v;
  if (grip.moved && grip.pin) noClick();
  wake();
};
addEventListener('pointerup', lift);
addEventListener('pointercancel', lift);

function tap(x, y) {
  if (!scene || cover > 0.6) return;
  const big = photos.live.findLast((l) => l.p !== now && l.p.id && l.px / dpr > 26 && Math.hypot(l.x / dpr - x, l.y / dpr - y) < l.px / dpr / 2);
  if (big) return go(big.p.id);
  const hit = cam.out > 0.2 && scene.pick(view, x * dpr, y * dpr);
  if (hit) return open(hit);
  const s = skyAt(x, y);
  if (s) go(s.to);
}
/** The named star or constellation under the pointer, while the sky still looks like it does from home. */
function skyAt(x, y) {
  if (cam.out > 3e-5) return null;
  const spot = (v) => { const q = project(view, v); return q && [q[0] / dpr - x, q[1] / dpr - y]; };
  let best = null, reach = 18;
  for (const s of sky.stars) {
    const q = spot(dir(s.ra, s.dec).map((v) => v * s.pc / 1e6)), r = q && Math.hypot(...q);
    if (q && r < reach) { reach = r; best = { name: s.name, to: `star/${encodeURIComponent(s.name)}` }; }
  }
  if (best) return best;
  reach = 12;
  for (const f of sky.figures) for (let i = 0; i < f.seg.length; i += 6) {
    const a = spot(f.seg.slice(i, i + 3).map((v) => v / 1e6)), b = spot(f.seg.slice(i + 3, i + 6).map((v) => v / 1e6));
    if (!a || !b) continue;
    const w = [b[0] - a[0], b[1] - a[1]], k = clamp(-(a[0] * w[0] + a[1] * w[1]) / (w[0] ** 2 + w[1] ** 2 || 1), 0, 1), r = Math.hypot(a[0] + w[0] * k, a[1] + w[1] * k);
    if (r < reach) { reach = r; best = { name: f.name, to: `constellation/${f.id}` }; }
  }
  return best;
}
let hoverAt = 0;
function hover(x, y) {
  const t = performance.now(), tip = $('#tip');
  if (t - hoverAt < 70 || !scene || cam.flight) return;
  hoverAt = t;
  const c = cam.out > 0.2 && cover < 0.4 && scene.card(view, x * dpr, y * dpr), name = c ? tidy(scene.layers.local.meta.names[c.index]) : cover < 0.4 && skyAt(x, y)?.name;
  canvas.classList.toggle('over', !!name);
  tip.hidden = !name;
  if (name) { tip.textContent = name; tip.style.transform = `translate(${Math.min(x + 14, innerWidth - tip.offsetWidth - 8)}px,${y + 16}px)`; }
}

addEventListener('keydown', (e) => {
  if (atlas.el.open || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key, step = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[k], onTrail = document.activeElement === ruler.el;
  if (k === '/') { e.preventDefault(); return go('atlas/find'); }
  if (k === 'Escape') { if (now.kind !== 'stop') go(STOPS[stopAt(cam.out)].id === 'home' ? '' : STOPS[stopAt(cam.out)].id); return; }
  if (k === 'Home') return go('');
  if (k === 'PageDown' || k === 'PageUp') { const i = clamp(stopAt(cam.out) + (k === 'PageDown' ? 1 : -1), 0, STOPS.length - 1); e.preventDefault(); return go(i ? STOPS[i].id : ''); }
  if (onTrail && step) { e.preventDefault(); taken(); cam.push = clamp(cam.push + (step[0] || -step[1]) * -0.5, -2.5, 2.5); return wake(); }
  if (k === '+' || k === '=' || k === '-') { taken(); if (k !== '-') aim(innerWidth / 2 * (1 + cam.shift[0]), innerHeight / 2 * (1 - cam.shift[1])); else cam.towards = null; cam.push = clamp(cam.push + (k === '-' ? 0.35 : -0.35), -2.5, 2.5); return wake(); }
  if (step && document.activeElement?.closest('#sign') == null) { e.preventDefault(); taken(); cam.mode = mode(); cam.spin = [step[0] * 0.5, step[1] * 0.5]; wake(); }
});

// dragging along the trail
let sliding = null;
const slide = (e) => {
  const d = untrail(clamp(e.clientX / innerWidth, 0, 1)), p = cam.path(d);
  touring = 0;
  wander(stopAt(d));
  cam.fly({ F: p.F, d }, 6);
};
ruler.el.addEventListener('pointerdown', (e) => { if (e.button) return; sliding = { x: e.clientX, moved: false }; });
addEventListener('pointermove', (e) => {
  if (!sliding || (!sliding.moved && Math.abs(e.clientX - sliding.x) < 5)) return;
  sliding.moved = true;
  ruler.el.setPointerCapture?.(e.pointerId);
  slide(e);
});
addEventListener('pointerup', () => { if (sliding?.moved) noClick(); sliding = null; });

/** A ring around things too big or too faint to notice by themselves. */
function circle() {
  const q = now.ring && !cam.flight && project(view, now.pos), r = q && now.ring / q[2] * view.focal / dpr, e = $('#ring');
  e.classList.toggle('on', !!q);
  if (q) e.style.cssText = `width:${2 * r}px;height:${2 * r}px;transform:translate(${q[0] / dpr - r}px,${q[1] / dpr - r}px)`;
}

// ---------------------------------------------------------------- every frame
let last = performance.now();
function tick(t) {
  requestAnimationFrame(tick);
  const dt = Math.min(60, t - last);
  last = t;
  sign.el.classList.toggle('touring', !!touring && !cam.flight);
  if (atlas.el.open || document.hidden) return;
  if (cam.drift && t - idle > 60000) cam.drift = 0; // stop burning power when nobody is watching
  const moved = cam.tick(dt);
  if (cam.out > 2 * HOME) leave();
  const bare = loading && cam.out > 0.3 && !(scene.layers.near?.chunks.length && scene.sheets), busy = $('#busy');
  busy.textContent = bare ? 'Fetching the galaxies' : 'Fetching a sharper picture';
  if (!moved && t > wakeUntil) { busy.hidden = !bare; return; }
  view = cam.view(W, H, dpr);
  const lean = (v, to) => (Math.abs(to - v) < 0.004 ? to : v + (to - v) * (1 - Math.exp(-dt / 450)));
  if (now.only) spot[0] = now.only;
  if (glow !== +!!now.glow || spot[1] !== +!!now.only || thin !== +!!now.thin) wake();
  Object.assign(view, { cover, figure: now.figure, glow: glow = lean(glow, +!!now.glow), spot: spot = [spot[0], lean(spot[1], +!!now.only)], thin: thin = lean(thin, +!!now.thin) }); // some places pick out the first light, one telescope's galaxies or a thin slice
  view.skip = now.wide ? now.pos : null;
  scene.draw(view);
  cover = photos.draw(view, now);
  const out = now.wide || now.view ? now.dist : cam.out;
  ruler.update(out, stopAt(out));
  circle();
  const s = $('#sign').getBoundingClientRect(), quiet = !!cam.flight, only = now.stars || (now.kind === 'sky' || now.view ? [] : null);
  pins.update(t, view, cam, { focus: now.kind === 'stop' || now.kind === 'sky' ? null : now, quiet, only, size: (p) => (photos.live.find((l) => l.p === p)?.px || 0) / dpr, most: phone() ? 4 : 8, avoid: [[s.left - 8, s.top - 8, s.right + 8, innerHeight], [0, innerHeight - 100, innerWidth, innerHeight]],
    hearts: photos.live.filter((l) => l.p !== now && l.px > 90 * dpr).map(({ x, y, px }) => [x - px / 10, y - px / 10, x + px / 10, y + px / 10].map((e) => e / dpr)) });
  if (!cam.flight) {
    if (now.kind === 'stop' || (now.wide && photoSize() < 46) || (now.view && (cam.d > now.view * 3 || cam.d < now.view / 6)) || (now.kind === 'sky' && cam.out > (now.figure ? 4e-3 : 6e-4))) wander();
    if (aimed && cam.push < 0) {
      const away = len(add(aimed.pos, view.eye, -1));
      if (cam.d <= HOME * 1.01 ? cam.tele > 1.7 : away < Math.max(12 * (aimed.wide ? span(aimed) : 0), aimed.hit ? 3 : 0)) { const a = aimed; aimed = null; cam.push = 0; if (a.hit) open(a.hit); else go(a.id); }
    }
  }
  if (photos.busy) wake(200); else busyAt = t;
  busy.hidden = !bare && t - busyAt < 700;
  if (moved && !loading && t > settled) {
    slow = dt > (level ? 40 : 26) ? slow + 1 : Math.max(0, slow - 0.5); // a steady 30 frames a second may just be a phone saving power, so that costs one step at most
    if (slow > 24 && level < LEVELS.length - 1) { level++; slow = 0; resize(); }
  }
}

window.lightcone = { cam, scene, photos, visit, get view() { return view; } }; // for poking at from the console

if (gl) {
  photos.surveys = data.surveys;
  photos.wake = () => wake(500);
  addEventListener('resize', resize);
  resize();
  canvas.addEventListener('webglcontextlost', () => { if (performance.now() > 20000) location.reload(); else go('atlas'); }); // so soon means this device can't take it, and reloading would never end
  scene.setFigures(sky.figures);
  if (!location.hash.slice(2) || location.hash === '#/atlas') cam.jump(STOPS[0]); // look at home while the rest loads
  requestAnimationFrame(tick);
  const few = scene.small, soon = async (p) => { // a missing layer never stops the rest
    loading++;
    await p.catch((e) => console.warn(e));
    loading--;
    settled = performance.now() + 2500;
    wake(1200);
  };
  await Promise.all([scene.loadSky(), scene.load('bright')]).catch((e) => console.warn(e));
  canvas.classList.add('ready');
  wake(1500);
  route(true);
  soon(scene.load('milkyway', few ? 2 : 9));
  soon(scene.loadSpiral());
  soon(scene.loadLocal());
  await left;
  await soon(scene.load('near', few ? 3 : 99));
  soon(scene.loadFirstLight());
  soon(scene.load('deep', few ? 2 : 99));
} else {
  $('#bands').insertAdjacentHTML('beforebegin', '<p id="flat">The flight needs WebGL, which this browser has switched off or doesn’t have. The atlas and all its pictures still work.</p>');
  if (location.hash.length < 3) go('atlas'); else route(true);
}
