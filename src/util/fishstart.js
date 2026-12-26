// A fish's escape (the fast start, 25 Dec 2026): frightened, it bends into a C on the side away from the danger (stage 1), its tail flips
// through to the other side and drives it off (stage 2), and it glides (stage 3). The turn comes out of the bend and the speed out of the tail.
//
// Measured, and used as they stand:
//   - the three stages; stages 1 and 2 last 42 ms together in a fish of 3.45 cm; in a school a third have reacted within 20 ms of the
//     scare and two thirds within 100 ms (blue-green chromis: Nadler et al. 2018, doi 10.1242/bio.031997)
//   - the glide: a small tetra's speed decays with a time constant of 0.80 s from 14 cm/s (Calovi et al. 2018, doi 10.1371/journal.pcbi.1005933).
//     Drag goes with the speed squared, so that is a glide of du/dt = -u^2 / D with D = 14 x 0.8 = 11.2 cm for 3 cm of fish: 3.7 body lengths
// ESTIMATES (marked `est`): how the 42 ms grow with length, how far it bends, the top speed, who follows whom, how long it stays wary.
//
// Pure: numbers in, numbers out. sim/animals.js fishEscape() steps it, sim/fishspine.js lays the backbone along the bend.

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (x) => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };

export const GLIDE_BL = 3.7;                                        // body lengths: D above
export const stages = (L) => 0.042 * (Math.max(L, 0.5) / 3.45) ** 0.75;   // s, stages 1 and 2 (est: the exponent)
export const topSpeed = (L) => 45 * Math.sqrt(Math.max(L, 0.5) / 3);      // cm/s (est)
export const RECOVER = [2.5, 4.5];                                  // s before it can be startled again (est)
export const WARY = 5;                                              // s it swims on faster and closer to the others (est)
export const FOLLOW = { r: 2.5, share: 0.85 };                      // body lengths within which a schoolmate's start sets it off, and how often (est)

// How long after the scare it reacts (s), for a random number 0 … 1: a third within 20 ms, two thirds within 100 ms, the rest by 250 ms (est).
export const latency = (r) => (r < 1 / 3 ? 0.06 * r : r < 2 / 3 ? 0.02 + 0.24 * (r - 1 / 3) : 0.1 + 0.45 * (r - 2 / 3));

// A new escape: L cm, from heading yaw (radians) to heading `to`, `room` cm of free water that way, u the speed it had.
// It leaves only as fast as it can glide to a stop in the room it has.
export function escapeStart({ L, yaw, to, room, u = 0, side = 1 }) {
  let turn = Math.atan2(Math.sin(to - yaw), Math.cos(to - yaw));
  if (Math.abs(turn) > 3) turn = Math.abs(turn) * side;            // (straight behind it: either way round)
  const T = stages(L), D = GLIDE_BL * L, end = 1.2 * L, top = Math.min(topSpeed(L), end * Math.exp(clamp(room, 0, 12 * D) / D));
  return { t: 0, L, T1: 0.55 * T, T2: 0.45 * T, y0: yaw, turn, s: turn < 0 ? -1 : 1, bend: clamp(0.9 + 0.55 * Math.abs(turn), 1, 2.5), u0: u, top: Math.max(top, end), end, D, u, yaw, c: 0, done: false };
}

// One step. Sets e.yaw (heading), e.u (cm/s through the water), e.c (the whole body's bend, radians: its curvature times its length, positive to
// the side of positive yaw) and e.done. Stages 1 and 2 are read off the clock, so a slow frame lands where a fast one would.
export function escapeStep(e, dt) {
  const t0 = e.t; e.t += dt;
  const T = e.T1 + e.T2;
  if (e.t < e.T1) {
    const k = ease(e.t / e.T1);
    e.yaw = e.y0 + 0.55 * e.turn * k; e.c = e.s * e.bend * k; e.u = e.u0 + (0.15 * e.top - e.u0) * k;
  } else if (e.t < T) {
    const k = ease((e.t - e.T1) / e.T2);
    e.yaw = e.y0 + e.turn * (0.55 + 0.45 * k); e.c = e.s * e.bend * (1 - 1.35 * k); e.u = e.top * (0.15 + 0.85 * k);
  } else {
    const g0 = Math.max(t0, T), g = e.t - g0;                      // the glide: du/dt = -u^2 / D, solved over the step
    if (t0 < T) { e.yaw = e.y0 + e.turn; e.u = e.top; }
    e.u = e.u / (1 + e.u * g / e.D);
    e.c = -0.35 * e.s * e.bend * Math.exp(-(e.t - T) / (0.6 * T));
    e.done = e.u <= e.end;
  }
  return e;
}

// The bend along the body, x = 0 at the skull … 1 at the tail base, as radians a body length (sim/fishspine.js poseSpine takes BEND_N of them). In stage 1
// one whole side pulls at once (measured: the first burst starts at the same time all along the fish, Jayne and Lauder 1996, Amer. Zool. 36, 642-655),
// the middle bending most; the pull of stage 2 on the other side runs from head to tail, so the tail is still hooked round when the head has straightened.
// (est: the middle's share, and that the wave of stage 2 takes 0.7 of it to reach the tail)
const mid = (x) => 0.55 + 0.7 * Math.sin(Math.PI * clamp(0.12 + 0.76 * x, 0, 1));
export function startBend(e, x) {
  const B = e.s * e.bend * mid(x) * 1.35, T = e.T1 + e.T2;
  if (e.t < e.T1) return B * ease(e.t / e.T1);
  const lag = 0.7 * e.T2 * x, t = e.t - e.T1 - lag;
  if (t <= 0) return B;
  if (t < e.T2) return B * (1 - 1.35 * ease(t / e.T2));
  return -0.35 * B * Math.exp(-(t - e.T2) / (0.6 * T));
}
