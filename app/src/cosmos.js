// Distance, time and color. Distances are comoving megaparsecs (Mpc) unless a name says otherwise.
export const LY = 3.261563777e6; // light-years in a megaparsec
const OM = 0.315, C_H0 = 299792.458 / 67.4, T_H0 = 977.7922 / 67.4; // Planck 2018; c/H0 in Mpc, 1/H0 in billions of years

// redshift, distance and light-travel time, integrated once at start-up
const Z = [0], D = [0], T = [0];
for (let z = 0; z < 1100;) {
  const h = 0.002 * (1 + z), m = z + h / 2, e = Math.sqrt(OM * (1 + m) ** 3 + 1 - OM);
  D.push(D.at(-1) + C_H0 * h / e);
  T.push(T.at(-1) + T_H0 * h / e / (1 + m));
  Z.push(z += h);
}
function table(X, Y, x) {
  let lo = 0, hi = X.length - 1;
  if (x >= X[hi]) return Y[hi];
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (X[m] < x) lo = m; else hi = m; }
  return Y[lo] + (Y[hi] - Y[lo]) * (x - X[lo]) / (X[hi] - X[lo]);
}
const AGE = 13.8e9;
export const EDGE = D.at(-1); // where the first light comes from
export const distOfZ = (z) => table(Z, D, z);
export const yearsOf = (mpc) => (mpc < 5 ? mpc * LY : table(D, T, mpc) * 1e9);

export const rad = Math.PI / 180;
export const dir = (ra, dec) => {
  const c = Math.cos(dec * rad);
  return [c * Math.cos(ra * rad), c * Math.sin(ra * rad), Math.sin(dec * rad)];
};

// ---------------------------------------------------------------- the trail
// Every distance has a place on one line from 0 (home) to 1. Color, ruler and scrolling all use it.
const KNOTS = [[3e-7, 0], [3e-5, 0.13], [0.035, 0.26], [1.5, 0.385], [38, 0.5], [620, 0.635], [4800, 0.79], [EDGE, 0.93], [42000, 1]]
  .map(([d, t]) => [Math.log10(d), t]);
export function trail(mpc) {
  const x = Math.log10(Math.max(mpc, 3e-7));
  let i = 1;
  while (i < KNOTS.length - 1 && x > KNOTS[i][0]) i++;
  const [a, b] = [KNOTS[i - 1], KNOTS[i]];
  return Math.min(1, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]));
}
export function untrail(t) {
  let i = 1;
  while (i < KNOTS.length - 1 && t > KNOTS[i][1]) i++;
  const [a, b] = [KNOTS[i - 1], KNOTS[i]];
  return 10 ** (a[0] + (b[0] - a[0]) * (Math.max(0, t) - a[1]) / (b[1] - a[1]));
}

// The spectrum, near blue to far red, as OKLCH stops. All light enough for black text.
const HUES = [[0, 0.77, 0.125, 243], [0.13, 0.8, 0.125, 222], [0.26, 0.83, 0.13, 192], [0.385, 0.84, 0.165, 155],
  [0.5, 0.88, 0.19, 122], [0.6, 0.89, 0.18, 98], [0.69, 0.82, 0.165, 72], [0.79, 0.74, 0.18, 47], [0.89, 0.67, 0.205, 31], [1, 0.615, 0.22, 26]];
function oklch(l, c, h) {
  const a = c * Math.cos(h * rad), b = c * Math.sin(h * rad);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3, M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3,
    S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S].map((v) => {
    v = Math.min(1, Math.max(0, v));
    return Math.round(255 * (v < 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
  });
}
export function rgb(t) {
  let i = 1;
  while (i < HUES.length - 1 && t > HUES[i][0]) i++;
  const a = HUES[i - 1], b = HUES[i], k = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
  return oklch(...[1, 2, 3].map((j) => a[j] + (((j === 3 ? ((b[j] - a[j] + 540) % 360) - 180 : b[j] - a[j])) * k)));
}
export const css = (t) => `rgb(${rgb(t).join(' ')})`;

// ---------------------------------------------------------------- words
const round = (v) => (v >= 100 ? Math.round(v / 5) * 5 : v >= 20 ? Math.round(v) : Math.round(v * 10) / 10);
/** 1234567 -> "1.2 million" */
export function big(n) {
  if (n >= 1e12) return `${round(n / 1e12)} trillion`;
  if (n >= 1e9) return `${round(n / 1e9)} billion`;
  if (n >= 1e6) return `${round(n / 1e6)} million`;
  if (n >= 1e4) return (Math.round(n / 1000) * 1000).toLocaleString('en');
  return (n >= 1000 ? Math.round(n / 50) * 50 : n >= 10 ? Math.round(n) : Math.round(n * 10) / 10).toLocaleString('en');
}
export const lightYears = (mpc) => `${big(mpc * LY)} light-years`;

// What was going on when the light left, nearest match on a log scale. [years ago, phrase]
// Dots lie at every distance, so each phrase has to be true all the way to the middle of its neighbors.
const WHEN = [
  [390, 'when Rembrandt was painting in Amsterdam'], [404, 'when the Mayflower was crossing the Atlantic'], [417, 'when Galileo first turned a telescope on the sky'], [433, 'when Shakespeare was writing his first plays'], [444, 'when Galileo was a teenager'],
  [460, 'when Shakespeare was a toddler'], [483, 'when Copernicus was working out that the Earth goes around the Sun'], [498, 'when Henry VIII was king of England'], [505, 'when Magellan’s ships were sailing around the world'],
  [534, 'around when Columbus crossed the Atlantic'], [550, 'when Leonardo da Vinci was a young painter'], [586, 'when Gutenberg was inventing his printing press'], [605, 'when Joan of Arc was a child'], [650, 'when Chaucer was at work in London'],
  [695, 'when the Aztecs were founding their capital'], [732, 'when Marco Polo was on his way home from China'], [766, 'when Kublai Khan was coming to power'],
  [810, 'when Genghis Khan was conquering his way across Asia'], [863, 'when Paris was starting to build Notre-Dame'], [960, 'when the Normans were conquering England'],
  [1020, 'when Vikings were landing in North America'], [1084, 'when England was only just becoming one kingdom'], [1218, 'when Charlemagne ruled most of western Europe'],
  [1340, 'when the great Maya cities were at their height'], [1500, 'soon after Hagia Sophia was built'], [1616, 'when the Visigoths sacked Rome'], [1700, 'when Constantine ruled Rome'],
  [1832, 'when China’s Han dynasty was falling apart'], [1946, 'when the Colosseum was brand new'], [1983, 'when the Romans were invading Britain'], [2070, 'when Julius Caesar ruled Rome'],
  [2240, 'when China’s first emperor was joining up the Great Wall'], [2400, 'when Plato was teaching in Athens'], [2550, 'in the time of Confucius and the Buddha'],
  [2800, 'around the first Olympic Games'], [3350, 'when Tutankhamun ruled Egypt'], [3780, 'when Hammurabi was writing down his laws'],
  [4450, 'soon after the great pyramids went up'], [5250, 'when people in Sumer were inventing writing'], [6500, 'about a thousand years before the wheel'],
  [7500, 'when farming was spreading across Europe'], [11500, 'as the last ice age was ending'], [15000, 'as the great ice sheets were melting'],
  [19000, 'when people were painting the caves at Lascaux'], [24000, 'in the depths of the last ice age'], [180000, 'when our species was still young'],
  [450000, 'before our own species appeared'], [2.6e6, 'when our ancestors were chipping simple stone tools'], [4.2e6, 'when our ancestors were learning to walk upright'],
  [6e6, 'when our ancestors and those of chimpanzees were going separate ways'], [12e6, 'long before there were humans, when apes roamed Europe'],
  [23e6, 'when the first apes appeared'], [30e6, 'when a rhino relative as heavy as three elephants walked the Earth'], [40e6, 'when whales had only just moved into the sea'],
  [50e6, 'when the ancestors of whales still walked on land'], [55e6, 'about ten million years after the dinosaurs died out'], [61e6, 'about five million years after the dinosaurs died out'],
  [66e6, 'around the time an asteroid ended the age of dinosaurs'], [80e6, 'when dinosaurs still had millions of years to go'], [130e6, 'when the first flowers were opening'],
  [152e6, 'around the time of Stegosaurus'], [175e6, 'when dinosaurs were growing into giants'], [230e6, 'when the first dinosaurs were finding their feet'],
  [252e6, 'around the worst extinction of all time'], [280e6, 'when Dimetrodon, with a sail on its back, was the top predator'], [305e6, 'when giant dragonflies flew through the coal forests'],
  [375e6, 'when the first fish were crawling ashore'], [430e6, 'when plants were only just spreading over bare land'], [500e6, 'when trilobites ruled the sea floor'],
  [545e6, 'when animals were first growing shells'], [600e6, 'when the very first animals were appearing'], [680e6, 'around the time Earth froze almost from pole to pole'],
  [820e6, 'when the land was bare rock and the sea belonged to microbes'], [1.05e9, 'when the most advanced life on Earth was seaweed'], [1.8e9, 'when nearly all life on Earth was single cells'],
  [2.2e9, 'when oxygen was first filling Earth’s air'], [3e9, 'when all life on Earth was microbes'], [3.5e9, 'when life on Earth was only just getting started'], [4.2e9, 'when Earth’s first oceans were new'],
];
export function when(years) {
  if (years > 13.79e9) return '380,000 years after the Big Bang';
  if (years > 9e9) return `when the universe was only ${big(AGE - years)} years old`;
  if (years > 4.75e9) return `${big(years - 4.57e9)} years before the Sun existed`;
  if (years > 4.4e9) return 'around the time the Sun and Earth were forming';
  if (years < 380) return `around the year ${new Date().getFullYear() - Math.round(years)}`;
  let best = WHEN[0];
  for (const w of WHEN) if (Math.abs(Math.log(w[0] / years)) < Math.abs(Math.log(best[0] / years))) best = w;
  return best[1];
}

export const OLD = 1000; // Mpc: beyond this, space has grown enough during the trip that "far" and "long ago" stop matching
/** Two sentences on how far away something is and when its light left. */
export const light = (mpc, years, it = 'It') => `${it} is ${mpc > OLD ? 'now ' : ''}${lightYears(mpc)} away${mpc > OLD ? ', because space kept growing while its light was on the way' : ''}. The light you are seeing left ${when(years)}.`;
