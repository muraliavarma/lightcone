// The eight stops on the trail. d: how far back the view stands (Mpc); F: what it looks at; yaw, pitch: which way it faces;
// fit: how much room it needs, to stand farther back on a small screen; reach: where its stretch of the trail ends (Mpc).
import { dir } from './cosmos.js';
import { HOME } from './camera.js';

const at = (ra, dec, mpc) => dir(ra, dec).map((v) => v * mpc);

export const STOPS = [
  { id: 'home', name: 'Your sky', d: HOME, reach: 3e-6, F: [0, 0, 0], yaw: 262, pitch: -22, see: ['orion', 'pleiades', 'andromeda'],
    text: 'This is the whole night sky as the Gaia satellite saw it, nearly two billion stars at once. Drag to look around. The bright river is our own galaxy, seen from inside.' },
  { id: 'nearby-stars', name: 'Nearby stars', d: 3.2e-5, reach: 1.2e-3, F: [0, 0, 0], yaw: 240, pitch: -8, see: ['rho-ophiuchi', 'pleiades', 'helix'],
    text: 'Now you are about a hundred light-years up. The lines are the constellations you know, tied to where their stars really are. From here they fall apart, because they were only ever a view from home.' },
  { id: 'milky-way', name: 'The Milky Way', d: 0.04, reach: 0.2, F: at(266.4, -29, 0.0078), yaw: 160, pitch: 10, fit: 0.72, see: ['trifid-lagoon', 'cliffs', 'sagittarius-a'],
    text: 'Our galaxy from outside, where nobody has ever been. The spiral is an artist’s impression, drawn from Gaia’s measurements. The sparks around us are the real thing: a million stars, measured one by one.' },
  { id: 'andromeda-and-us', name: 'Andromeda and us', d: 0.97, reach: 5.8, F: at(4.5, 39.6, 0.51), yaw: 140, pitch: 0, fit: 0.93, see: ['andromeda', 'triangulum', 'centaurus-a'],
    text: 'Two big spirals, a smaller one and dozens of dwarfs, with a lot of nothing in between. There is even more nothing than it looks: we enlarged the galaxies so that you can see them. Andromeda is falling toward us, and whether we ever collide is a coin toss.' },
  { id: 'the-neighborhood', name: 'The neighborhood', d: 34, reach: 60, F: at(187.7, 12.4, 10), yaw: 128, pitch: 12, see: ['sombrero', 'whirlpool', 'treasure-chest'],
    text: 'Every one of these is a galaxy, most of them with billions of stars, hung at its real distance. The crowd is the Virgo Cluster, the nearest big city of galaxies. We live out in its suburbs.' },
  { id: 'the-cosmic-web', name: 'The cosmic web', d: 520, reach: 1100, F: at(195, 12, 300), yaw: 195, pitch: -66, see: ['bootes-void', 'great-wall', 'coma-cluster'],
    text: 'Each dot is now a whole galaxy, and there are nearly three million of them. Gravity has pulled them into walls and threads around huge empty bubbles. Pick any dot to go and see it.' },
  { id: 'deep-time', name: 'Deep time', d: 5600, reach: 9000, F: [0, 0, 0], yaw: 195, pitch: -62, see: ['euclid-map', 'first-deep-field', 'ton-618'],
    text: 'Looking far means looking back: most of this light set off before the Sun existed. Space has kept growing since, which is how things can be 18 billion light-years away in a universe 13.8 billion years old. The dark wedges aren’t empty, only unmeasured.' },
  { id: 'first-light', name: 'First light', d: 33000, reach: Infinity, F: [0, 0, 0], yaw: 195, pitch: -30, see: ['cold-spot', 'jades-z14', 'webb-needle'],
    text: 'This is as far as light lets us see, looked at from the outside. The shell is glowing fog from 380,000 years after the Big Bang, and it surrounds us in every direction. Faint blotches like these grew into everything you just flew past.' },
];
