// The eight stops on the trail. d: how far back the view stands (Mpc); F: what it looks at; yaw, pitch: which way it faces.
import { dir } from './cosmos.js';
import { HOME } from './camera.js';

const at = (ra, dec, mpc) => dir(ra, dec).map((v) => v * mpc);

export const STOPS = [
  { id: 'home', name: 'Your own sky', short: 'Your sky', d: HOME, F: [0, 0, 0], yaw: 262, pitch: -22, see: ['orion', 'pleiades', 'andromeda'],
    text: 'This is the whole night sky as the Gaia satellite sees it, nearly two billion stars at once. Drag to look around. The bright river is our own galaxy, seen from inside.' },
  { id: 'nearby-stars', name: 'The neighbors', short: 'Nearby stars', d: 3.2e-5, F: [0, 0, 0], yaw: 240, pitch: -8, see: ['rho-ophiuchi', 'pleiades', 'helix'],
    text: 'Now you are about a hundred light-years up. The lines are the constellations you know, tied to where their stars really are. From here they fall apart, because they were only ever a view from home.' },
  { id: 'milky-way', name: 'The Milky Way', short: 'Milky Way', d: 0.021, F: at(266.4, -29, 0.003), yaw: 336, pitch: -46, see: ['trifid-lagoon', 'cliffs', 'sagittarius-a'],
    text: 'Our galaxy, from above. These are a million real stars, measured one by one. They crowd around us because dust hides the far side. The Sun sits in a quiet suburb, 26,700 light-years from the middle.' },
  { id: 'andromeda-and-us', name: 'Andromeda and us', short: 'Andromeda', d: 0.98, F: at(12, 40, 0.4), yaw: 95, pitch: 8, see: ['andromeda', 'triangulum', 'tarantula'],
    text: 'Two big spirals, a smaller one and dozens of dwarfs, with a lot of nothing in between. Andromeda is falling toward us. Whether we ever collide is a coin toss, and we have at least four billion years to wait.' },
  { id: 'the-neighborhood', name: 'The neighborhood', short: 'Virgo Cluster', d: 34, F: at(187.7, 12.4, 10), yaw: 128, pitch: 12, see: ['sombrero', 'whirlpool', 'treasure-chest'],
    text: 'Every one of these is a galaxy with billions of stars, photographed and hung at its real distance. The crowd is the Virgo Cluster, the nearest big city of galaxies. We live out in its suburbs.' },
  { id: 'the-cosmic-web', name: 'The cosmic web', short: 'Cosmic web', d: 520, F: at(195, 12, 300), yaw: 195, pitch: -66, see: ['bootes-void', 'great-wall', 'coma-cluster'],
    text: 'Each dot is now a whole galaxy, and there are nearly three million of them. Gravity has pulled them into walls and threads around huge empty bubbles. The dark wedges aren’t empty, only unmeasured. Pick any dot to go and see it.' },
  { id: 'deep-time', name: 'Deep time', short: 'Deep time', d: 5600, F: [0, 0, 0], yaw: 195, pitch: -62, see: ['euclid-map', 'first-deep-field', 'ton-618'],
    text: 'Looking far means looking back. Most of the light out here set off before the Sun existed. The newest dots are from Euclid, whose first big map came out in November 2026.' },
  { id: 'first-light', name: 'First light', short: 'First light', d: 33000, F: [0, 0, 0], yaw: 195, pitch: -30, see: ['cold-spot', 'jades-z14', 'webb-needle'],
    text: 'This is as far as light lets us see, looked at from the outside. The shell is glowing fog from 380,000 years after the Big Bang, and it surrounds us in every direction. Its faint blotches grew into everything you just flew past.' },
];
