// The arithmetic that would fail quietly. Run with: node --test tests/*.js
import assert from 'node:assert/strict';
import test from 'node:test';
import { basis, HOME, project, route, Camera, len } from '../app/src/camera.js';
import { dir, distOfZ, EDGE, lightYears, LY, rad, trail, untrail, when, yearsOf } from '../app/src/cosmos.js';
import { grow, slice } from '../app/src/photo.js';
import { STOPS } from '../app/src/stops.js';

const near = (a, b, share = 1e-3) => assert.ok(Math.abs(a - b) <= Math.abs(b) * share + 1e-12, `${a} is not ${b}`);

test('distances and times match the standard cosmology', () => {
  near(distOfZ(1), 3401, 2e-3); // comoving Mpc, from astropy with the same H0 and matter share
  near(EDGE, 13935, 2e-3);
  near(yearsOf(distOfZ(1)), 7.94e9, 5e-3);
  assert.equal(lightYears(1 / LY * 4.24), '4.2 light-years');
  assert.equal(when(66e6), 'around the time an asteroid ended the age of dinosaurs');
});

test('the trail runs one way and can be read backwards', () => {
  for (let t = 0; t <= 1; t += 0.01) near(trail(untrail(t)), t, 1e-9);
  STOPS.reduce((a, b) => { assert.ok(b.d > a.reach * 1.6 && b.d * 1.6 < b.reach, `${b.id} should stand well inside its own stretch`); return b; });
});

test('a flight starts where you are and ends where you are going', () => {
  for (const [w0, w1, u] of [[1, 1, 50], [HOME, 1e4, 9e3], [500, 1e-3, 700], [3, 40, 0]]) {
    const r = route(w0, w1, u);
    near(r.at(0)[1], w0, 1e-6); near(r.at(1)[1], w1, 1e-6);
    if (u) { near(r.at(0)[0], 0, 1e-6); near(r.at(1)[0], 1, 1e-6); }
  }
});

test('leaving home for anywhere lands exactly there, and scrolling out leads back to the trail', async () => {
  const cam = new Camera(STOPS, false), to = { F: dir(83.8, -5.4).map((v) => v * 4.1e-4), d: 4e-6, yaw: 83.8, pitch: -5.4 };
  const flight = cam.fly(to);
  for (let i = 0; i < 1000 && cam.flight; i++) cam.tick(16);
  assert.equal(await flight, true);
  near(cam.d, to.d); to.F.forEach((v, i) => near(cam.F[i], v));
  for (let i = 0; i < 400; i++) cam.zoom(1.1);
  assert.ok(len(cam.F) < cam.d * 0.02);
});

test('a cutout is asked for exactly where the photo hangs', () => {
  const p = { ra: 200, dec: 40 }, box = [-0.01, -0.002, 0.004, 0.006], px = 1e5, w = JSON.parse(new URL(slice('x', p, box, px)).searchParams.get('wcs'));
  assert.deepEqual([w.NAXIS1, w.NAXIS2], [1400, 800]);
  // the pixel the header puts at the photo's middle must sit at tangent (0, 0) of the box; east is left, so x runs with -RA
  near((w.CRPIX1 - 0.5) / px, -box[0], 1e-9); near((w.CRPIX2 - 0.5) / px, -box[1], 1e-9);
  assert.ok(w.CDELT1 < 0 && w.CDELT2 > 0); near(w.CDELT2 * rad * px, 1, 1e-9);
});

test('north is up, east is left, and far galaxies are only drawn larger, never smaller', () => {
  const v = { ...basis(10, 20), eye: [0, 0, 0], w: 800, h: 600, focal: 500, proj: [0, 0, 0, 0] };
  assert.ok(project(v, dir(10, 21))[1] < 300 && project(v, dir(11, 20))[0] < 400);
  assert.equal(grow(0.02, 0.01), 1); assert.ok(grow(0.02, 100) > 20 && grow(0.02, 1e4) === 24);
});
