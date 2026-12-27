// The parts made of HTML: the sign, the signposts, the trail along the bottom and the atlas.
import { css, EDGE, lightYears, LY, trail, when } from './cosmos.js';
import { add, clamp, len, project } from './camera.js';
import { STOPS } from './stops.js';

export const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const arrow = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const LEFT = arrow('M19 12H5m6-6-6 6 6 6'), RIGHT = arrow('M5 12h14m-6-6 6 6-6 6');
export const color = (mpc) => css(trail(mpc));
const thumb = (p) => `<img src="data/t/${p.id}.webp" width="480" height="480" alt="" loading="lazy" decoding="async">`;

// ---------------------------------------------------------------- the sign
export class Sign {
  constructor(byId) {
    this.byId = byId;
    this.el = $('#sign');
    this.words = $('#words');
    $('#fold').onclick = () => this.fold(!this.el.classList.contains('folded'));
  }

  fold(yes) {
    this.el.classList.toggle('folded', yes);
    $('#fold').setAttribute('aria-expanded', !yes);
    $('#fold span').textContent = yes ? 'Show the sign' : 'Hide the sign';
    this.onresize?.();
  }

  write(html, c) {
    $('#fold').hidden = false;
    this.words.innerHTML = html;
    this.words.scrollTop = 0;
    this.words.classList.remove('turn');
    void this.words.offsetWidth; // restart the animation
    this.words.classList.add('turn');
    this.el.style.setProperty('--c', c || 'var(--here)');
    this.onresize?.();
  }

  stop(i) {
    const s = STOPS[i], next = STOPS[i + 1];
    this.write(`<h2>${s.name}</h2><p>${s.text}</p>
      <ul class="nears">${s.see.map((id) => this.byId[id]).map((p) => `<li><a class="near" href="#/${p.id}">${thumb(p)}<span class="name">${esc(p.name)}</span></a></li>`).join('')}</ul>
      <p class="actions">${next ? `<a class="go" href="#/${next.id}">Next stop: ${next.name}</a>` : '<a class="go" href="#/atlas">Open the atlas</a><a class="quiet" href="#/">Take me home</a>'}</p>`);
  }

  place(p, nearer, farther) {
    this.write(`<h2>${esc(p.name)}</h2><p class="hook">${esc(p.hook)}</p><p>${esc(p.text)}</p>${this.light(p)}
      <nav class="walk" aria-label="Along the trail">${nearer ? `<a href="#/${nearer.id}">${LEFT}<span>Nearer<span class="name">${esc(nearer.name)}</span></span></a>` : '<a href="#/">' + LEFT + '<span>Nearer<span class="name">Home</span></span></a>'}
      ${farther ? `<a href="#/${farther.id}"><span>Farther<span class="name">${esc(farther.name)}</span></span>${RIGHT}</a>` : ''}</nav>
      ${p.credit ? `<p class="small">Photo: ${esc(p.credit)}</p>` : ''}`, color(p.dist));
  }

  light(p) {
    return p.yr ? `<p>It is ${p.dist > 3500 ? 'now ' : ''}${lightYears(p.dist)} away. The light you are seeing left ${when(p.yr)}.</p>` : '';
  }

  /** Anything without a story of its own: a dot, a catalog galaxy, a star, a constellation. */
  plain(name, lines, c, extra = '') {
    this.write(`<h2>${esc(name)}</h2>${lines.map((l) => `<p>${esc(l)}</p>`).join('')}${extra}`, c);
  }
}

/** A galaxy's light spread into a rainbow, from the DESI survey itself. */
export async function rainbow(canvas, note, id, z) {
  const api = 'https://astrosparcl.datalab.noirlab.edu/api/', post = (path, body) => fetch(api + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) }).then((r) => r.json());
  // the id is larger than a JavaScript number can hold, so it is spliced into the JSON as text
  const find = await fetch(`${api}find/?limit=1`, { method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(15000),
    body: `{"outfields":["sparcl_id"],"search":[["data_release","DESI-DR1"],["specid",${id}],["specprimary",1]]}` }).then((r) => r.json());
  const [, row] = await post('spectras/?include=flux,model&format=json', [find[1].sparcl_id]), flux = row.model?.length ? row.model : row.flux;
  const W = canvas.width = 720, H = canvas.height = 108, g = canvas.getContext('2d'), n = flux.length, v = [];
  for (let x = 0; x < W; x++) { let s = 0, c = 0; for (let i = Math.floor(x / W * n); i < (x + 1) / W * n; i++) { s += flux[i] || 0; c++; } v.push(s / c); }
  // Compare each color with its surroundings, so the fingerprints stand out against an even rainbow.
  v.forEach((f, x) => {
    const near = v.slice(Math.max(0, x - 26), x + 27), mean = near.reduce((a, b) => a + b, 0) / near.length || 1, k = clamp(f / mean, 0, 3) ** 3;
    const nm = (3600 + 0.8 * x / W * n) / 10, hue = nm < 440 ? 275 - (nm - 380) * 0.5 : nm < 490 ? 245 - (nm - 440) * 1.1 : nm < 580 ? 190 - (nm - 490) * 1.45 : nm < 645 ? 60 - (nm - 580) * 0.8 : 6;
    const dim = nm < 400 ? 0.6 : nm > 700 ? clamp(1 - (nm - 700) / 420, 0.38, 1) : 1; // colors at the edge of what eyes can see
    g.fillStyle = `hsl(${hue} 92% ${clamp(50 * k * dim, 3, 88)}%)`;
    g.fillRect(x, 0, 1, H);
  });
  note.hidden = false;
}

// ---------------------------------------------------------------- signposts
export class Pins {
  pool = new Map(); shown = []; next = 0;

  constructor(places) {
    this.places = places.filter((p) => p.wide);
    this.box = $('#pins');
    this.you = { id: '', name: 'You are here', pos: [0, 0, 0], dist: 1e-6, plain: true };
  }

  el(p) {
    let e = this.pool.get(p.id);
    if (!e) {
      e = document.createElement('a');
      e.className = p.plain ? 'pin plain' : 'pin';
      e.href = `#/${p.id}`;
      e.draggable = false;
      e.style.setProperty('--c', color(p.dist));
      e.innerHTML = `${p.plain ? '' : thumb(p).replace(' loading="lazy"', '')}<span class="name">${esc(p.name)}${p.note ? `<small>${p.note}</small>` : ''}</span>`;
      this.box.append(e);
      this.pool.set(p.id, e);
    }
    return e;
  }

  /** Which places deserve a signpost right now, best first. */
  rank(v, cam, focus) {
    const home = v.home < 3e-6, t = trail(cam.out), old = new Set(this.shown);
    return this.places.filter((p) => p !== focus).map((p) => {
      const off = len(add(p.pos, cam.F, -1));
      let s;
      if (focus?.wide) { // inside a photo, only mark what is in the picture
        const size = 2 * Math.tan(focus.wide * Math.PI / 360) * focus.dist;
        return off < size * 0.42 && p.wide < focus.wide / 3 && Math.abs(p.dist / focus.dist - 1) < 0.35 ? { p, s: off } : null;
      }
      if (home) s = (FAMOUS.indexOf(p.id) + 1 || 60) / 60;
      else if (p.dist < 0.02 !== cam.out < 0.3 && !(p.dist < 0.1 && cam.out < 1)) return null;
      else s = Math.abs(trail(p.dist) - t) * 3 + (off > cam.d * 1.6 ? 0.5 : 0) + (FAMOUS.includes(p.id) ? 0 : 0.12);
      return { p, s: s - (old.has(p) ? 0.12 : 0) };
    }).filter(Boolean).sort((a, b) => a.s - b.s).map((x) => x.p);
  }

  /** `only`: show just these, instead of the best places around. */
  update(now, v, cam, { focus, most, avoid, quiet, size, only }) {
    const spot = (p) => { const q = project(v, p.pos); return q && [q[0] / v.dpr, q[1] / v.dpr - Math.min(90, size(p) * 0.42)]; }; // stand clear of the picture
    if (now > this.next) {
      this.next = now + 180;
      const small = v.w / v.dpr < 760, W = small ? 132 : 172, H = small ? 60 : 72, taken = [...avoid], pick = [];
      const list = quiet ? [] : [...(v.home > 3e-6 && (only || (cam.out < 9000 && !focus)) ? [this.you] : []), ...(only || this.rank(v, cam, focus))];
      for (const p of list) {
        const q = spot(p);
        if (!q || pick.length >= most) continue;
        const w = p.plain ? 124 : W, box = [q[0] - w / 2, q[1] - H, q[0] + w / 2, q[1]];
        if (box[0] < 6 || box[2] > v.w / v.dpr - 6 || box[1] < 74 || taken.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
        taken.push([box[0] - 10, box[1] - 8, box[2] + 10, box[3] + 8]);
        pick.push(p);
      }
      for (const p of this.shown) if (!pick.includes(p)) { const e = this.el(p); e.classList.remove('on'); e.tabIndex = -1; }
      for (const p of pick) { const e = this.el(p); e.classList.add('on'); e.tabIndex = 0; }
      this.shown = pick;
    }
    for (const p of this.shown) {
      const q = spot(p), e = this.el(p);
      if (q) e.style.transform = `translate(${q[0].toFixed(1)}px,${(q[1] - 14).toFixed(1)}px) translate(-50%,-100%)`;
    }
  }

  /** The shown signpost nearest to a point, if it is close. */
  near(x, y, v, reach) {
    let best = null;
    for (const p of this.shown) {
      const q = project(v, p.pos), r = q && Math.hypot(q[0] / v.dpr - x, q[1] / v.dpr - y);
      if (q && r < reach && !p.plain) { best = p; reach = r; }
    }
    return best;
  }
}
const FAMOUS = ['orion', 'pleiades', 'andromeda', 'large-magellanic-cloud', 'carina', 'sagittarius-a', 'trifid-lagoon', 'crab', 'omega-centauri', 'pillars', 'veil', 'm13', 'whirlpool', 'coma-cluster', 'first-deep-field', 'helix', 'treasure-chest',
  'sombrero', 'cartwheel', 'einstein-ring', 'perseus-cluster', 'hoags-object', 'bullet-cluster', 'ultra-deep-field', 'ton-618', 'earendel', 'jades-z14', 'stephans-quintet', 'm87-black-hole', 'centaurus-a', 'tarantula', 'cliffs', 'cassiopeia-a', 'ring'];

// ---------------------------------------------------------------- the trail along the bottom
export class Ruler {
  constructor() {
    const el = this.el = $('#trail'), stops = [];
    for (let i = 0; i <= 40; i++) stops.push(css(i / 40));
    el.style.background = `linear-gradient(to right, ${stops.join(',')})`;
    const edge = (i) => (i <= 0 ? 0 : i >= STOPS.length ? 100 : 50 * (trail(STOPS[i - 1].d) + trail(STOPS[i].d))); // each stop owns the stretch that is nearest to it
    el.insertAdjacentHTML('beforeend', STOPS.map((s, i) => `<a href="#/${s.id === 'home' ? '' : s.id}" tabindex="-1" draggable="false" style="left:${edge(i).toFixed(2)}%;width:${(edge(i + 1) - edge(i)).toFixed(2)}%">${s.short}</a>`).join('') + '<div id="here"><p></p></div>');
    this.here = $('#here');
    this.text = $('#here p');
  }

  update(out) {
    const W = innerWidth, t = trail(out), key = `${(t * W).toFixed(1)}|${W}`;
    if (key === this.key) return;
    this.key = key;
    const words = out * LY < 1.6 ? 'You are at home' : out > EDGE ? 'Outside everything we can see' : `${lightYears(out)} from home`;
    this.here.style.transform = `translateX(${(clamp(t, 0.004, 0.996) * W).toFixed(1)}px)`;
    if (words !== this.words) { this.text.textContent = this.words = words; this.w = this.text.offsetWidth; }
    this.text.style.transform = `translateX(${(clamp(t * W - 14, 8, W - this.w - 8) - t * W).toFixed(1)}px)`;
    const c = css(Math.round(t * 200) / 200);
    if (c !== this.c) document.documentElement.style.setProperty('--here', this.c = c);
    this.el.setAttribute('aria-valuenow', Math.round(t * 100));
    this.el.setAttribute('aria-valuetext', words);
  }
}

// ---------------------------------------------------------------- the atlas
const FILTERS = { all: 'Everything', new: 'Brand new', star: 'Star births and deaths', crash: 'Crashes', hole: 'Black holes', lens: 'Bent light', odd: 'Oddballs', big: 'The big picture' };
const BANDS = [
  ['Our own galaxy', 'home', 0.02, 'Everything in this band belongs to the Milky Way. Most of it is dust and gas, on its way to becoming stars or left behind by them.'],
  ['The neighbors', 'andromeda-and-us', 5, 'The nearest other galaxies. A few of them can be seen without a telescope, if you get away from the lights.'],
  ['The neighborhood', 'the-neighborhood', 48, 'Out to about 150 million light-years. The light in this band left while whales were learning to swim.'],
  ['The cosmic web', 'the-cosmic-web', 900, 'Galaxies in clusters, threads and voids. Crashes are common out here.'],
  ['Deep time', 'deep-time', 9000, 'Whole clusters of galaxies act as lenses out here, bending and stretching what lies behind them.'],
  ['First light', 'first-light', Infinity, 'The first few hundred million years, and the glow of the Big Bang itself.'],
];
const LARGE = new Set(['orion', 'trifid-lagoon', 'cliffs', 'andromeda', 'm81-m82', 'sombrero', 'treasure-chest', 'fornax-a', 'perseus-cluster', 'cartwheel', 'first-deep-field', 'euclid-map', 'cold-spot']);

const STAR = '<i><svg viewBox="0 0 52 52" aria-hidden="true"><path d="M26 10c1.5 10.5 5.5 14.5 16 16-10.5 1.5-14.5 5.5-16 16-1.5-10.5-5.5-14.5-16-16 10.5-1.5 14.5-5.5 16-16Z"/></svg></i>';
const GALAXY = '<i><svg viewBox="0 0 52 52" aria-hidden="true"><ellipse cx="26" cy="26" rx="18" ry="7.5" transform="rotate(-32 26 26)"/><ellipse cx="26" cy="26" rx="6" ry="4.5" transform="rotate(-32 26 26)"/></svg></i>';
/** A constellation's own lines, as seen from home. */
function figure(f) {
  const [x, y, z] = f.at, h = Math.hypot(x, y), r = [y / h, -x / h, 0], u = [-x * z / h, -y * z / h, h], P = [];
  for (let i = 0; i < f.seg.length; i += 3) {
    const v = f.seg.slice(i, i + 3), k = v[0] * x + v[1] * y + v[2] * z;
    P.push([(v[0] * r[0] + v[1] * r[1]) / k, -(v[0] * u[0] + v[1] * u[1] + v[2] * u[2]) / k]);
  }
  const lo = [0, 1].map((i) => Math.min(...P.map((p) => p[i]))), hi = [0, 1].map((i) => Math.max(...P.map((p) => p[i]))), size = Math.max(hi[0] - lo[0], hi[1] - lo[1]) || 1;
  const q = P.map((p) => [0, 1].map((i) => (26 + (p[i] - (lo[i] + hi[i]) / 2) / size * 36).toFixed(1)).join(' '));
  let d = '';
  for (let i = 0; i < q.length; i += 2) d += `M${q[i]}L${q[i + 1]}`;
  return `<i><svg viewBox="0 0 52 52" aria-hidden="true"><path d="${d}"/></svg></i>`;
}

export class Atlas {
  constructor(places, sky) {
    this.el = $('#atlas');
    this.places = places;
    this.sky = sky;
    const tile = (p) => `<li data-id="${p.id}" data-tags="${p.tags.join(' ')}"><a class="tile" href="#/${p.id}">${thumb(p)}<span class="name">${esc(p.name)}</span>${esc(p.hook)}</a></li>`;
    let from = 0;
    $('#bands').innerHTML = BANDS.map(([name, stop, to, text]) => {
      const list = places.filter((p) => p.dist >= from && p.dist < to), c = css(trail(Math.sqrt(list[0].dist * list.at(-1).dist)));
      from = to;
      return `<section class="band" style="--c:${c}"><div class="about"><h3>${name}</h3><p>${text}</p><p><a class="go" href="#/${stop === 'home' ? '' : stop}">See it in the view</a></p></div><ul class="tiles">${list.map(tile).join('')}</ul></section>`;
    }).join('');
    const box = $('.filters');
    box.innerHTML = Object.entries(FILTERS).map(([k, v]) => `<button data-k="${k}" aria-pressed="${k === 'all'}">${v}</button>`).join('');
    box.onclick = (e) => { const k = e.target.dataset.k; if (k) this.filter(k); };
    const input = this.input = $('#find');
    input.oninput = () => this.search(input.value);
    input.onkeydown = (e) => { if (e.key === 'Enter') $('#found a')?.click(); };
    addEventListener('resize', () => { if (this.el.open) this.fit(); });
    this.el.addEventListener('cancel', (e) => { e.preventDefault(); $('#shut').click(); });
  }

  filter(k) {
    this.input.value = '';
    this.search('');
    for (const b of $('.filters').children) b.setAttribute('aria-pressed', b.dataset.k === k);
    for (const band of $('#bands').children) {
      const li = [...band.querySelectorAll('li')];
      li.forEach((x) => { x.hidden = k !== 'all' && !x.dataset.tags.split(' ').includes(k); });
      band.hidden = li.every((x) => x.hidden);
    }
    this.el.scrollTop = 0;
    this.fit();
  }

  /** Lay every band out in full rows: some with one big picture and two rows of small ones, the rest small and wide. */
  fit() {
    for (const ul of document.querySelectorAll('.tiles')) {
      this.order ||= new Map([...document.querySelectorAll('.tiles li')].map((x, i) => [x, i]));
      const all = [...ul.children].sort((a, b) => this.order.get(a) - this.order.get(b)), li = all.filter((x) => !x.hidden), n = li.length;
      const C = getComputedStyle(ul).gridTemplateColumns.split(' ').length, size = 2 * C - 3; // tiles in a block with one big picture
      li.forEach((x) => { x.className = ''; });
      let f = Math.min(li.filter((x) => LARGE.has(x.dataset.id)).length, Math.ceil(n / (3 * C)), Math.floor(n / size));
      const rest = (k) => n - k * size, rows = (k) => Math.ceil(rest(k) / C), good = (k) => rest(k) === 0 || rows(k) * C <= 2 * rest(k);
      while (f > 0 && !good(f)) f--;
      if (!good(f)) { li.forEach((x) => { x.className = 'large'; }); continue; }
      let queue = [...li], wide = rows(f) * C - rest(f), left = rows(f), side = 0;
      const out = [], blocks = f + left;
      for (let i = 0; i < blocks; i++) {
        if (f && i % Math.max(1, Math.round(blocks / f)) === 0 || !left) {
          const star = queue.find((x) => LARGE.has(x.dataset.id)) || queue[0], block = queue.filter((x) => x !== star).slice(0, size - 1);
          star.className = 'large';
          block.splice(side ? C - 2 : 0, 0, star);
          side = 1 - side;
          f--;
          out.push(...block);
          queue = queue.filter((x) => !block.includes(x));
        } else {
          const w = Math.ceil(wide / left), row = queue.splice(0, C - w);
          const fit = row.filter((x) => !LARGE.has(x.dataset.id)); // the best pictures don't survive a wide crop
          (i % 2 ? fit.slice(0, w) : fit.slice(-w)).forEach((x) => { if (w) x.className = 'wide'; });
          wide -= w;
          left--;
          out.push(...row);
        }
      }
      ul.append(...out, ...all.filter((x) => x.hidden));
    }
  }

  open(find) {
    if (!this.el.open) this.el.showModal();
    this.fit();
    this.names ||= fetch('data/names.json').then((r) => r.json(), () => []);
    if (find) this.input.focus(); else $('#shut').focus({ preventScroll: true });
  }

  async search(q) {
    const flat = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9*]+/g, ' ').trim(), want = flat(q), box = $('#found');
    $('#bands').hidden = $('#about').hidden = $('.filters').hidden = !!want;
    box.hidden = !want;
    if (!want) return;
    this.el.scrollTop = 0;
    const names = await this.names;
    if (flat(this.input.value) !== want) return;
    const tight = want.replace(/ /g, ''), hits = [], known = new Set();
    const test = (text, bonus, make) => {
      const f = flat(text), all = ` ${f} `, squeezed = ` ${text.toLowerCase().replace(/([a-z])\s+(\d)/g, '$1$2')} `;
      const s = f === want ? 100 : all.includes(` ${want} `) || squeezed.includes(` ${tight} `) ? 80 : all.includes(` ${want}`) || squeezed.includes(` ${tight}`) ? 60 : want.length > 3 && f.includes(want) ? 30 : 0;
      if (s) hits.push([s + bonus, make]);
    };
    for (const p of this.places) {
      test(`${p.name} ${p.aka || ''}`, 15, () => ({ href: p.id, name: p.name, text: p.hook, img: thumb(p), dist: p.dist }));
      if (want.length > 3) test(p.hook + ' ' + p.text, -25, () => ({ href: p.id, name: p.name, text: p.hook, img: thumb(p), dist: p.dist }));
      for (const a of (p.aka || '').match(/(NGC|IC) \d+/g) || []) known.add(a);
    }
    STOPS.forEach((s) => test(`${s.name} ${s.short}`, 10, () => ({ href: s.id === 'home' ? '' : s.id, name: s.name, text: 'A stop on the trail', dist: s.d })));
    for (const f of this.sky?.figures || []) test(f.name, 5, () => ({ href: `constellation/${f.id}`, name: f.name, text: 'Constellation', dist: 1e-4, img: figure(f) }));
    for (const s of this.sky?.stars || []) test(s.name, 8, () => ({ href: `star/${encodeURIComponent(s.name)}`, name: s.name, text: `Star, ${lightYears(s.pc / 1e6)} away`, dist: s.pc / 1e6, img: STAR }));
    names.forEach((n, i) => { if (!known.has(n[1].match(/(NGC|IC) \d+/)?.[0] || n[0])) test(`${n[0]} ${n[1]}`, Math.min(4, n[5] / 5), () => ({ href: `named/${i}`, name: n[0], text: `Galaxy${n[1] ? `, also ${n[1]}` : ''}, ${lightYears(n[4])} away`, dist: n[4], img: GALAXY })); });
    const seen = new Set(), rows = hits.sort((a, b) => b[0] - a[0]).map((h) => h[1]()).filter((h) => !seen.has(h.href) && seen.add(h.href)).slice(0, 30);
    box.innerHTML = rows.length ? `<ol>${rows.map((h) => `<li><a class="hit" href="#/${h.href}" style="--c:${color(h.dist)}">${h.img || '<i></i>'}<span><span class="name">${esc(h.name)}</span><small>${esc(h.text)}</small></span></a></li>`).join('')}</ol>`
      : `<p>Nothing here is called “${esc(q)}”. Try a constellation, a bright star, or a number like M31 or NGC 4565.</p>`;
  }
}
