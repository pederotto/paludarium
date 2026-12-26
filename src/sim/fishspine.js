// The backbone of a fish and the muscles along it (25 Dec 2026): one bone a vertebra from the back of the skull to the tail base, a skull that
// does not bend, the rays of the tail fin behind. Before this a fish was one stretchy piece: the shader pushed it sideways, so its head
// sheared with the wave, its tail grew by up to a tenth in every beat, and its flesh neither swelled nor thinned as it bent.
//
// Measured, and used as they stand:
//   - the path the midline takes: util/fishgait.js ENVELOPE and the wave's length (44 species: Di Santo et al. 2021, doi 10.1073/pnas.2113206118).
//     The joints are read off that path. What they come to was measured apart from it, on a largemouth bass (Jayne and Lauder 1995, J. Exp. Biol.
//     198, 1575-1587: skull end at 0.20 of the length, joints 0.0188 apart): 0.63, 1.10 and 2.45 degrees a joint at 0.435, 0.572 and 0.719 of the
//     length at 2.4 BL/s, the sideways swing 0.3 to 0.4 of a beat ahead of the bend. tests/fishspine.test.mjs holds this file to those numbers
//   - when the red muscle works (same paper): on at the front as that side is longest, 0.065 to 0.17 of a beat before it near the tail; for 0.45 of a beat
//     at the front, 0.335 near the tail; its strength goes up fourfold from 0.7 to 2.4 BL/s. White muscle is silent in steady swimming and joins in
//     bursts (bluegill: Jayne and Lauder 1994, doi 10.1007/BF00217443); in an escape one whole side fires at once
//   - vertebrae: danio 30-32, bullhead 31-34, betta 29-34, Opsariichthys (for the pale chub) 38-41 (FishBase); the first four of a carp, tetra, loach or
//     catfish carry the Weberian ossicles and hardly bend (zebrafish)
// ESTIMATES (marked `est`): the other counts, how much of the body is skull, how a turn passes down the body.
//
// Pure: numbers in, numbers out. sim/animals.js keeps the bend of its turns, render/creatures/fishskel.js draws the result.
import { envelope, fishStyle } from '../util/fishgait.js';

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const smooth = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };

export const RAYS = 8;                   // stations along the tail fin
export const NODES = 56;                 // most joints a plan may have (n + RAYS + 1)
export const PIVOT = 0.38;               // the body is laid out from here (its centre of mass, a share of its length): nose and tail bend about it
const RAMP = 6;                          // joints over which the stiff head passes into the wave
const RAY_LAG = 1.485;                   // rad of the wave a body length of tail fin trails by (the guppy's, judged against the owner's videos)

// n: vertebrae behind the skull; tail: where the flesh ends and the tail fin starts, a share of the drawn length (measured on each model with
// tools/steps/fish-outline.mjs; tests/fishbuild.test.mjs holds the built ones to their own bodies); skull: the skull's share of that body; stiff: vertebrae behind the skull that do not bend.
const O = 4;                             // (the Weberian apparatus)
const PLAN = {
  neon: { n: 33, tail: 0.81, skull: 0.22, stiff: O }, cardinal: { n: 33, tail: 0.81, skull: 0.22, stiff: O }, ember: { n: 31, tail: 0.81, skull: 0.22, stiff: O },   // est: counts
  cpd: { n: 31, tail: 0.81, skull: 0.22, stiff: O },
  tanichthys: { n: 33, tail: 0.82, skull: 0.21, stiff: O },          // est: count
  zacco: { n: 40, tail: 0.82, skull: 0.21, stiff: O },
  cory: { n: 27, tail: 0.77, skull: 0.26, stiff: O + 1 },           // est: count
  oto: { n: 28, tail: 0.805, skull: 0.24, stiff: O + 1 },             // est: count
  loach: { n: 36, tail: 0.715, skull: 0.24, stiff: O },                // est: count
  hillloach: { n: 34, tail: 0.82, skull: 0.19, stiff: O },           // est: count
  bullhead: { n: 32, tail: 0.84, skull: 0.28 },
  bedotia: { n: 36, tail: 0.83, skull: 0.22 },                       // est: count
  guppy: { n: 28, tail: 0.62, skull: 0.22 },                         // est: count
  betta: { n: 31, tail: 0.56, skull: 0.26 },
  pygmy: { n: 25, tail: 0.785, skull: 0.26 },                         // est: count
  tadpole: { n: 24, tail: 0.94, skull: 0.45 },                       // est: head and trunk in one ball; the tail bends by its notochord, not by vertebrae
  larva: { n: 40, tail: 0.95, skull: 0.16 },                         // est
};
const REST = { n: 32, tail: 0.82, skull: 0.23, stiff: 0 };
export const SPINED = Object.keys(PLAN);

// The backbone of species `id`, with everything that does not change from frame to frame worked out: for a half sweep of 1 at the tail tip, the
// sideways slope of every bone as Sm sin(phase) + Cm cos(phase). `tail` overrides the plan's (a guppy strain's tail is as long as its genes make it).
const plans = new Map();
export function spinePlan(id, tail = null) {
  const P = { ...REST, ...(PLAN[id] ?? {}) };
  if (tail != null) P.tail = clamp(Math.round(tail * 100) / 100, 0.4, 0.95);
  const key = `${id}|${P.tail}`;
  if (plans.has(key)) return plans.get(key);
  const st = fishStyle(id), K = TAU / st.wave, h = P.skull * P.tail, n = P.n, N = n + RAYS, ds = (P.tail - h) / n, fds = (1 - P.tail) / RAYS;
  const s = new Float64Array(N + 1);
  for (let k = 0; k <= N; k++) s[k] = k <= n ? h + k * ds : P.tail + (k - n) * fds;
  const arg = (x) => K * x + (x > P.tail ? RAY_LAG * (x - P.tail) : 0);
  const zS = (x) => -envelope(x) * Math.cos(arg(x)), zC = (x) => envelope(x) * Math.sin(arg(x));       // (the measured path: envelope x sin(K s - phase))
  const Sm = new Float64Array(N), Cm = new Float64Array(N);
  for (let k = 0; k < N; k++) { const d = s[k + 1] - s[k]; Sm[k] = (zS(s[k + 1]) - zS(s[k])) / d; Cm[k] = (zC(s[k + 1]) - zC(s[k])) / d; }
  // The skull and the stiff bones behind it are one piece. It lies between the line from the snout to its end and the direction the wave leaves it
  // in, and the joints behind it take up the rest.
  const b = P.stiff, e = s[b], hS = 0.5 * ((zS(e) - zS(0)) / e + Sm[b]), hC = 0.5 * ((zC(e) - zC(0)) / e + Cm[b]);
  for (let k = 0; k < b + RAMP; k++) { const w = k < b ? 0 : smooth((k - b + 1) / (RAMP + 1)); Sm[k] = hS + (Sm[k] - hS) * w; Cm[k] = hC + (Cm[k] - hC) * w; }
  let ip = 0; while (ip < n - 1 && s[ip + 1] < PIVOT) ip++;
  // (it is hung on the measured path where the wave has fully taken over, so all behind that place lies on it exactly)
  const j = Math.min(b + RAMP, n);
  let pS = zS(s[j]), pC = zC(s[j]);
  for (let k = Math.min(ip, j); k < Math.max(ip, j); k++) { const w = ip < j ? -ds : ds; pS += Sm[k] * w; pC += Cm[k] * w; }
  const o = { id, n, N, head: h, tail: P.tail, stiff: b, ds, fds, s, Sm, Cm, hS, hC, ip, pS, pC };
  plans.set(key, o);
  return o;
}

// The bend of a turn or an escape along the body: BEND_N places from the skull (0) to the tail base (1), each the curvature there times the body's length
// (radians a body length), positive when nose and tail go to the +x side.
export const BEND_N = 8;
const bendAt = (c, x) => { const u = clamp(x, 0, 1) * (BEND_N - 1), i = Math.min(BEND_N - 2, Math.floor(u)); return c[i] + (c[i + 1] - c[i]) * (u - i); };

// Poses the backbone: phase of the beat, `half` half the sweep of the tail tip in body lengths, `c` the bend of a turn (above) or null. Writes 4 numbers a
// joint from out[o]: where it is (to the +x side, behind the snout's place at rest; body lengths) and which way the body points there (sin, cos about
// the vertical). Every bone keeps its length whatever the bend.
const _sn = new Float64Array(NODES), _cn = new Float64Array(NODES);
export function poseSpine(P, phase, half, c, out, o = 0) {
  const { N, n, ip, Sm, Cm, s } = P, sp = Math.sin(phase) * half, cp = Math.cos(phase) * half;
  for (let k = 0; k < N; k++) { const m = clamp(Sm[k] * sp + Cm[k] * cp, -0.95, 0.95); _sn[k] = -m; _cn[k] = Math.sqrt(1 - m * m); }
  const hm = clamp(P.hS * sp + P.hC * cp, -0.95, 0.95);
  let hs = -hm, hc = Math.sqrt(1 - hm * hm);
  if (c) {
    // (the bend adds up from the pivot outwards; the tail fin's rays carry on with what the tail base has, fading: no muscle, only their stiffness)
    const span = P.tail - P.head;
    let th = 0;
    const turn = (k) => { const a = Math.sin(th), b = Math.cos(th), x = _sn[k], y = _cn[k]; _sn[k] = x * b + y * a; _cn[k] = y * b - x * a; };
    const c0 = (k) => (k > n ? bendAt(c, 1) * (1 - (k - n) / RAYS) * 0.5 * P.fds : bendAt(c, (s[k] - P.head) / span) * (k < P.stiff ? 0 : 1) * P.ds);
    for (let k = ip; k < N; k++) { if (k > ip) th -= c0(k); else th = -0.5 * c0(k); turn(k); }
    th = 0.5 * c0(ip);
    for (let k = ip - 1; k >= 0; k--) { if (k < ip - 1) th += c0(k + 1); turn(k); }
    if (ip > 0) th += c0(0);
    const a = Math.sin(th), b = Math.cos(th), x = hs; hs = x * b + hc * a; hc = hc * b - x * a;
  }
  // places: from the pivot, bone by bone
  const px = half ? P.pS * sp + P.pC * cp : 0, pz = s[ip];
  let x = px, z = pz;
  for (let k = ip; k <= N; k++) {
    const q = o + k * 4; out[q] = x; out[q + 1] = z;
    if (k < N) { const d = k < n ? P.ds : P.fds; x -= _sn[k] * d; z += _cn[k] * d; }
  }
  x = px; z = pz;
  for (let k = ip - 1; k >= 0; k--) { x += _sn[k] * P.ds; z -= _cn[k] * P.ds; const q = o + k * 4; out[q] = x; out[q + 1] = z; }
  // which way the body points at a joint: between its two bones; at the skull, the skull's own way
  out[o + 2] = hs; out[o + 3] = hc;
  for (let k = 1; k < N; k++) { const a = _sn[k - 1] + _sn[k], b = _cn[k - 1] + _cn[k], r = 1 / Math.hypot(a, b), q = o + k * 4; out[q + 2] = a * r; out[q + 3] = b * r; }
  const q = o + N * 4; out[q + 2] = _sn[N - 1]; out[q + 3] = _cn[N - 1];
  return out;
}
// Where the snout is, from a pose written at out[o]: the skull is one piece ahead of joint 0.
export const snoutOf = (P, out, o = 0) => [out[o] + out[o + 2] * P.head, out[o + 1] - out[o + 3] * P.head];

// --- turns ---------------------------------------------------------------------------------------------------------------------------------------
// A fish going round a bend lies along its own path: the bend of the path (how fast it turns over how fast it swims) starts at the skull and passes back
// along the body as it swims through. Hanging in the water it has no path: it curls as it rows itself round, and the bend passes back at SLIDE.
const SLIDE = 2.5, CREEP = 1.2, DEEPEST = 1.7;      // BL/s, BL/s, radians a body length (est)
export const turnBendState = () => ({ c: new Float32Array(BEND_N), now: 0 });
const _c = new Float32Array(BEND_N);
export function turnBendStep(b, P, yawRate, U, dt) {
  if (!(dt > 0)) return b;
  const want = clamp(yawRate / Math.max(U, CREEP), -DEEPEST, DEEPEST);
  b.now += (want - b.now) * Math.min(1, dt / 0.06);
  const back = Math.max(SLIDE, U) * dt / (P.tail - P.head) * (BEND_N - 1);       // places the bend moves back in this step
  for (let i = 0; i < BEND_N; i++) {
    const u = i - back;
    if (u <= 0) _c[i] = b.c[0] + (b.now - b.c[0]) * clamp(-u / Math.max(back, 1e-6), 0, 1);
    else { const j = Math.min(BEND_N - 2, Math.floor(u)); _c[i] = b.c[j] + (b.c[j + 1] - b.c[j]) * (u - j); }
  }
  b.c.set(_c);
  return b;
}

// --- muscles -------------------------------------------------------------------------------------------------------------------------------------
// How far joint k is bent (radians, positive: hollow on the +x side, a fish's left) in steady swimming with half a sweep of `half`.
export function jointBend(P, k, phase, half) {
  const a = k > 0 ? P.Sm[k - 1] : P.hS, b = k > 0 ? P.Cm[k - 1] : P.hC;
  return ((P.Sm[k] - a) * Math.sin(phase) + (P.Cm[k] - b) * Math.cos(phase)) * half;
}
// The red muscle beside joint k at this phase, [left, right], 0 or 1: when each side is on.
const lerpIn = (x, x0, x1, a, b) => a + (b - a) * clamp((x - x0) / (x1 - x0), 0, 1);
export const burst = (s) => ({ on: -lerpIn(s, 0.32, 0.774, 0, 0.12), dur: lerpIn(s, 0.32, 0.774, 0.45, 0.335) });     // beats: from the time that side is longest
export function redMuscle(P, k, phase) {
  const S = P.Sm[k] - (k > 0 ? P.Sm[k - 1] : P.hS), C = P.Cm[k] - (k > 0 ? P.Cm[k - 1] : P.hC), top = Math.atan2(S, C);     // (the phase at which the left side is shortest)
  const { on, dur } = burst(P.s[k]), at = (long) => { const u = (phase - long) / TAU - on; return u - Math.floor(u) < dur ? 1 : 0; };
  return [at(top + Math.PI), at(top)];
}
// How hard it works, 0 … 1: red muscle with speed (BL/s), white muscle only in a burst.
export const redEffort = (U) => (U <= 0 ? 0 : clamp(0.2 + (U - 0.7) * 0.38, 0.05, 1));
// How much longer (+) or shorter (-) the muscle at offset x (body lengths, + = left) of a joint bent by c (radians a body length) is than at rest.
export const strain = (c, x) => -c * x;
