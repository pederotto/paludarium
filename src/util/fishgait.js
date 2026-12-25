// How a fish swims (25 Dec 2026). The tail beats because the fish moves through the water, and by how much: speed through the water
// (not over the ground: a fish holding its place in a current is swimming), body length and the species' style give the beat, the sweep,
// the glide and the fins. Before this every fish, 1 to 12 cm, beat at the same 3.8 Hz, and at 1.6 Hz while hanging still.
//
// Measured, and used as they stand:
//   - the sweep along the body, peak to peak in body lengths (BL), s = 0 at the snout … 1 at the tail tip: 0.05 - 0.13 s + 0.28 s^2; tail
//     sweep median 0.18 BL; wavelength median 0.93 BL (subcarangiform), 0.75 (eel-like); Strouhal number median 0.29, middle half
//     0.24 … 0.35 (44 species: Di Santo et al. 2021, doi 10.1073/pnas.2113206118)
//   - speed rises with the beat rate at a constant stride (Seo et al. 2026, doi 10.1073/pnas.2616348123); stride = sweep / Strouhal = 0.62 BL
//   - small tetras swim by kicks: a short burst with a sudden acceleration, then a straight glide whose speed decays with a time constant
//     of 0.80 s, a kick about every 0.5 s at 14 cm/s (rummy-nose tetra, 3 cm: Calovi et al. 2018, doi 10.1371/journal.pcbi.1005933)
// ESTIMATES (marked `est`): how long a burst lasts, how the kicks thin out at low speed, the speed at which the tail takes over from the
// fins, fin beat rates, and every per-species departure below.
//
// Pure: numbers in, numbers out. sim/animals.js swim() steps it, draw() and the bench read it, render/creatures/instanced.js draws it.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export const STROUHAL = 0.29;
export const GLIDE_TAU = 0.8;            // s
export const ENVELOPE = [0.25, -0.65, 1.4];   // the measured sweep curve over its value at the tail tip (0.20): 0.25 at the snout, least (0.17) behind the head, 1 at the tip
export const envelope = (s) => ENVELOPE[0] + ENVELOPE[1] * s + ENVELOPE[2] * s * s;

// stride: BL a tail beat carries it; sweep: BL, tail tip, peak to peak; wave: BL, the length of the body wave; kick: swims by burst and
// glide; tail0, tail1: BL/s at which the tail starts to help the fins and at which it does the work; finHz: pectoral beats a second of a
// 3 cm fish; fin: how far the pectorals swing (0 … 1); idle: BL, the sway of the tail of a fish hanging in the water; sit: at
// rest near the floor it lies on it, tail still; kickBL: BL a kick carries at an easy pace; kickMin: BL/s below which it does not kick; maxT: s, the
// longest kick; minSweep: BL, the smallest flick; glide: s, the time constant of the glide (shorter over the ground).
const BASE = { stride: 0.62, sweep: 0.18, wave: 0.93, kick: false, tail0: 0.05, tail1: 0.45, finHz: 4, fin: 1, idle: 0.018, sit: false, kickBL: 1.2, kickMin: 0.25, maxT: 1.5, minSweep: 0.05, glide: GLIDE_TAU };
// Bottom fish scoot (est): a flick of the tail, a short slide, and they sit. Creeping along with a still tail, they slid over the ground like toys.
const SCOOT = { kick: true, sit: true, kickBL: 0.7, kickMin: 0.03, maxT: 3, minSweep: 0.12, glide: 0.35 };
const STYLE = {
  neon: { kick: true }, cardinal: { kick: true }, ember: { kick: true }, cpd: { kick: true }, tanichthys: { kick: true },
  guppy: { tail0: 0.05, tail1: 0.5 },
  betta: { tail0: 0.15, tail1: 0.9, wave: 1, finHz: 3, idle: 0.03 },                       // est: hangs and rows on its fins, long fins trail
  pygmy: { tail0: 0.2, tail1: 0.9, finHz: 5 },                                             // est: a sunfish rows on its pectorals
  cory: { ...SCOOT, finHz: 5 }, oto: { ...SCOOT, finHz: 5 },
  loach: { wave: 0.8, sweep: 0.2, stride: 0.62, fin: 0.5, sit: true },                                // est: long-bodied
  hillloach: { ...SCOOT, wave: 0.75, sweep: 0.16, stride: 0.55, fin: 0.12, idle: 0.006 },            // est: the paired fins are a sucker, not oars
  bullhead: { ...SCOOT, sweep: 0.2, fin: 0.35, finHz: 2.5, idle: 0.006 },    // est: sits on the bottom, dashes
  tadpole: { stride: 0.5, sweep: 0.2, wave: 0.85, tail0: 0, tail1: 0.15, fin: 0, idle: 0.01 },   // est: all tail
  larva: { stride: 0.5, sweep: 0.18, wave: 0.8, tail0: 0, tail1: 0.2, fin: 0, idle: 0.008 },     // est
};
const styles = {};
export const fishStyle = (id) => (styles[id] ??= { ...BASE, ...(STYLE[id] ?? {}) });

// One kick, of period T: the burst (share b of it) speeds the fish up, the glide slows it with GLIDE_TAU. The way covered from the start of the
// kick to c (0 … 1), as a share of the kick's way: 1 at the end, so a kicking fish covers what its mean speed says, whatever the time step.
export function kickWay(c, b, T, tau = GLIDE_TAU) {
  const n = Math.floor(c); c -= n;
  const r = Math.max((1 - b) * T / tau, 1e-3), k = Math.exp(r);
  const lo = 1 / (b * (1 + k) / 2 + (1 - b) * (k - 1) / r), hi = lo * k;
  const way = c < b ? lo * c + (hi - lo) * c * c / (2 * b) : b * (lo + hi) / 2 + hi * (1 - b) / r * (1 - Math.exp(-r * (c - b) / (1 - b)));
  return n + way;
}

// The kick at U BL/s for a fish of L cm: its period, the burst's share, the tail's beat rate in the burst and its sweep. The burst has to give,
// over the whole period, the thrust that a steady beat at the same speed gives: thrust goes with (rate x sweep)^2.
const BEATS = 1.5;                        // est: tail beats in a burst (a half over, so the next kick starts to the other side)
// (est: a tetra's kick carries 1.2 BL at an easy pace; 2.3 at the measured 4.7 BL/s, the 0.45 s floor)
export function kickOf(U, L, st = BASE) {
  const T = clamp(st.kickBL / Math.max(U, 0.05), 0.45, st.maxT), Tb = Math.min(0.22 * Math.sqrt(Math.max(L, 0.5) / 3), 0.5 * T), hz = BEATS / Tb;
  return { T, b: Tb / T, hz, sweep: clamp(STROUHAL * U * Math.sqrt(2 * T / Tb) / hz, st.minSweep, 0.24) };
}

// `seed`: 0 … 2 pi, so a school does not beat in step.
export const fishGaitState = (seed = 0) => ({ phase: seed, c: (seed * 0.618) % 1, sweep: 0, fins: 1, finPh: seed * 1.7 % TAU, hz: 0, kicking: false });

// One step. u: speed through the water (cm/s), L: body length (cm), dt: s, steady: it must not coast (a dart, a flight, holding in a current),
// still: lying on the floor. Returns how much of u x dt the body moves in this step (1 on average: a kick surges and glides).
export function fishGaitStep(g, st, { u = 0, L = 3, dt = 0, steady = false, still = false }) {
  if (!(dt > 0)) return 1;
  const U = u / Math.max(L, 0.3), tail = still ? 0 : smooth(st.tail0, st.tail1, U);
  let sweep, hz, way = 1, soft = Math.min(1, dt / 0.12);
  const kicking = st.kick && !steady && !still && U > st.kickMin;
  if (kicking) {
    if (!g.kicking) g.c = 0;
    const K = kickOf(U, L, st), c0 = g.c, c1 = c0 + dt / K.T;
    way = (kickWay(c1, K.b, K.T, st.glide) - kickWay(c0, K.b, K.T, st.glide)) / (c1 - c0);
    g.c = c1 % 1;
    const on = g.c < K.b;
    // (the beat is tied to the burst: it goes from BEATS x 2 pi x share of the burst, whatever the frame rate)
    hz = (Math.min(c1, K.b) - Math.min(c0, K.b)) / K.b * BEATS / dt;
    sweep = st.idle * 0.5 + (on ? K.sweep * Math.sin(Math.PI * g.c / K.b) : 0);
    soft = 1;
  } else {
    hz = still ? 0 : Math.max(U / st.stride, 0.45);          // (hanging in the water: a slow sway of the tail)
    sweep = still ? 0 : st.idle + (st.sweep - st.idle) * tail;
  }
  g.kicking = kicking;
  g.phase = (g.phase + Math.min(hz * dt, 0.3) * TAU) % (TAU * 1024);     // (never more than a third of a beat a frame: a faster one reads as a slower one backwards)
  g.sweep += (sweep - g.sweep) * soft;
  g.hz = hz;
  // The pectorals row while it hangs or creeps and fold back as the tail takes over.
  const fins = st.fin * (still ? 0.1 : kicking && st.sit ? 0.25 : 1 - 0.85 * tail);
  g.fins += (fins - g.fins) * Math.min(1, dt / 0.25);
  g.finPh = (g.finPh + Math.min(st.finHz * Math.sqrt(3 / Math.max(L, 1)) * dt, 0.3) * TAU) % TAU;
  return way;
}

// The numbers the shader takes: the body wave's half sweep at the tail tip in mesh cm (`len`: the mesh's length), and the pectorals' phase
// and strength in one float (instanced.js unpacks it).
export const waveAmp = (g, len) => 0.5 * g.sweep * len;
export const FIN_Q = 8;
export const packFins = (g) => Math.round(clamp(g.fins, 0, 1) * 15) * FIN_Q + g.finPh;
