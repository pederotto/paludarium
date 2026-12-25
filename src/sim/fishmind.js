// A swimmer's energy-aware mind (B5a). The water carries a fish (its velocity over the ground is the water's plus its own through
// the water, animals.js swim()); where it points follows where it swims, which follows where it wants to go, never the current
// itself (a fish holding its place in a current faces upstream only because holding is swimming upstream). Swimming costs power
// P(u) = BASAL + (u/Us)^3 (drag ~ u², power ~ u³), Us the fastest it keeps up; above Us it runs into a debt (fatigue F, 0 … 1) that
// it pays back slowly below. Every THINK s it weighs a few spots by the work to get there and to hold there and picks the cheapest
// (slack water, the lee of a solid, the floor's boundary layer), rides a current that goes its way, rests in slack water when tired,
// and bursts out across the flow when it is carried at the glass or the intake.
// Pure: the world comes in as callbacks (probe(x, y, z, out) the water there, ok(x, y, z) swimmable, edge(x, y, z, m) within m cm of
// the glass or the intake; sim/currentat.js makes them for the tank), its random numbers from its own seeded stream.
import { seededRng } from './swimrest.js';

// ALL GUESSES, to be tuned (nothing in the project data gives them):
export const SUSTAIN = 1.6;       // Us = SUSTAIN x cruising speed (sp.speed): the fastest it keeps up without tiring
export const BURST = 2.1;         // Ub = BURST x cruising speed: a burst (the food dart's old factor)
export const BASAL = 0.15;        // power at rest, in units of the swimming power at Us
export const FATIGUE_S = 20;      // s to fill F at twice the power it can sustain (a burst at Ub fills it in about 16 s)
export const RECOVER_S = 120;     // s to empty F while holding still
export const TIRED = 0.6, SPENT = 0.9, RESTED = 0.2;   // F at which it is tired (rests), spent (barely swims), rested again
export const THINK = 0.5;         // s between choices
export const REACH = 10;          // cm: how far the spots it weighs lie (a fish that cruises faster than 8 cm/s: 1.2 s of its way)
export const HORIZON = 10;        // s of holding a spot that the score counts
export const TIRED_HOLD = 4;      // weight on holding when tired
export const WANT = 1.5;          // pull (power x s) of the way its behaviour wants to go (wander, school)
export const SLACK = 0.3;         // slack water: slower than SLACK x Us
export const FLOW_DEFAULT = 0.5;  // sp.flow (the most current it bears, 0 … 1) for a row without one
export const OVER = 10;           // weight on water faster than Us at a spot
export const EDGE = 20;           // weight on a spot within a body length of the glass or the intake in water faster than slack
export const GRIP = 4;            // cm/s: a body lying on the floor holds against slower water
export const HYST = 0.2;          // a new spot must score this share better than the current goal
export const EDGE_S = 1.5;        // s at the glass or the intake in water faster than slack before it gives the spot up (real fish leave a
                                  // spot they cannot hold; the tank check allows 5 s)
export const FLEE_S = 2.5;        // s it swims to the spot it fled to before it weighs spots again
export const REST_LABEL = 'Resting in slack water';
export const COST = { ms: 0, frames: 0, t: null };   // time spent here and in currentAt (ms) and the frames it ran in

const now = () => globalThis.performance?.now() ?? 0;
const ZERO = Object.freeze({ x: 0, y: 0, z: 0 });
export const power = (m, u) => BASAL + (u / m.Us) ** 3;

export function fishMind(sp, phase = 0) {
  const rnd = seededRng((Math.floor((phase ?? 0) * 1e6) ^ 0x5BD1E995) >>> 0), v = sp.speed ?? 3;
  return {
    v, reach: Math.max(REACH, 1.2 * v), slow: Math.max(2, 0.25 * v), Us: SUSTAIN * v, Ub: BURST * v, flow: sp.flow ?? FLOW_DEFAULT, size: sp.size ?? 3, F: 0, work: 0, rnd,
    next: rnd() * THINK, goal: null, best: null, tired: false, resting: false, side: rnd() < 0.5 ? -1 : 1, escT: 0, edgeT: 0, fleeT: 0, _f: { x: 0, z: 0 },
    I: { dir: null, hold: true, escape: false, cap: 0, burst: 0, label: null }, _d: { x: 0, z: 0 },
    st: { t: 0, slack: 0, pin: 0, pinMax: 0, c: 0, s: 0, d: 0 },
    abort: fishAbort, settled: fishSettled,
  };
}

// The goal contract (sim/goals.js): the fish gave up its spot; it weighs the spots again at once (the banned one is no longer offered: s.ok).
// Settled (personal space bears company longer): resting in slack water.
function fishSettled() { return !!this.resting; }
function fishAbort() { this.goal = null; this.best = null; this.fleeT = 0; this.next = 0; }

// Fatigue and work of swimming at u cm/s through the water for dt s.
export function fishEnergy(m, u, dt) {
  const x = (u / m.Us) ** 3;
  m.F = Math.min(1, Math.max(0, m.F + (x > 1 ? (x - 1) / FATIGUE_S : -(1 - x) / RECOVER_S) * dt));
  m.work += (BASAL + x) * dt;
  return m.F;
}

// The water that moves the body: all of it, except that a body lying on the floor grips against water slower than GRIP.
// (grip: what this species holds against: a hillstream loach's fins are a sucker)
export const fishCarry = (w, resting, grip = GRIP) => (resting && Math.hypot(w.x, w.y, w.z) < grip ? ZERO : w);

// Its own velocity through the water (into out; out may be d) for the ground velocity d its behaviour asks for, in water w, within cap.
// mode 0 travel: the ground speed with the least work per distance (faster when the water helps: riding); d = 0: it drifts.
// mode 1 urgent (dart, flight, wall): exactly d over the ground. mode 2 hold: d = 0 means keep its place (swim against w).
// Water it cannot make way against: it swims across the flow, toward d's side, at the cap.
const G = [0, 0, 0];
export function fishOwn(m, d, w, cap, mode, out) {
  const t0 = now(), dx = d.x, dy = d.y, dz = d.z, dl = Math.hypot(dx, dz), wl = Math.hypot(w.x, w.z);
  let ox = dx - w.x, oz = dz - w.z;
  if (m.fleeT > 0 && mode !== 1) { ox = m._f.x * m.v - w.x; oz = m._f.z * m.v - w.z; }   // leaving the glass: its own way, whatever pulls
  else if (dl < 1e-3 && mode !== 2) ox = oz = 0;
  else if (mode === 0 && dl >= 1e-3) {
    const ux = dx / dl, uz = dz / dl, wp = w.x * ux + w.z * uz;
    let n = 1, bg = 0, best = Infinity;
    G[0] = dl;
    if (wp > 0.3) { G[1] = wp + 0.3 * m.v; G[2] = wp + 0.6 * m.v; n = 3; }
    for (let pass = 0; pass < 2 && !bg; pass++) {
      if (pass) { G[0] = dl / 2; G[1] = dl / 4; n = 2; }
      for (let k = 0; k < n; k++) {
        const g = G[k], u = Math.hypot(g * ux - w.x, g * uz - w.z);
        if (g < 0.05 || u > cap) continue;
        const c = power(m, u) / g;
        if (c < best) { best = c; bg = g; }
      }
    }
    if (bg) { ox = ux * bg - w.x; oz = uz * bg - w.z; }
  }
  const ol = Math.hypot(ox, oz);
  if (ol > cap * 1.0001) {
    if (wl >= 0.5 * cap) {
      const px = -w.z / wl, pz = w.x / wl, q = dx * px + dz * pz;
      const s = dl > 1e-3 && Math.abs(q) > 0.1 * dl ? Math.sign(q) : m.side;
      ox = px * s * cap; oz = pz * s * cap;
    } else { ox *= cap / ol; oz *= cap / ol; }
  }
  out.x = ox; out.y = dy - w.y; out.z = oz;
  COST.ms += now() - t0;
  return out;
}

// The work (power x s) to get from (x, z) to (cx, cz) through water that is w here and wc there.
function travel(m, x, z, cx, cz, w, wc) {
  const dx = cx - x, dz = cz - z, D = Math.hypot(dx, dz);
  if (D < 0.5) return 0;
  const ux = dx / D, uz = dz / D, wx = (w.x + wc.x) / 2, wz = (w.z + wc.z) / 2, wp = wx * ux + wz * uz;
  let best = Infinity;
  for (let k = 0; k < 4; k++) {
    const g = k === 0 ? 0.6 * m.v : k === 1 ? m.v : k === 2 ? wp + 0.3 * m.v : wp + 0.6 * m.v;
    if (!(g > 0.1)) continue;
    const u = Math.hypot(g * ux - wx, g * uz - wz);
    if (u <= m.Ub) best = Math.min(best, power(m, u) * D / g);
  }
  return best < Infinity ? best : power(m, m.Ub) * D / (0.3 * m.v);
}

// Weigh the spots: stay, the goal, the slackest spot seen, the way it wants to go, three at random within REACH.
const TURNS = [0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2, 2.6, -2.6, Math.PI];      // radians off the way it wanted
const CX = new Float64Array(8), CZ = new Float64Array(8), WV = { x: 0, y: 0, z: 0 };
function choose(m, s) {
  const { x, y, z, w, want } = s;
  let n = 0;
  CX[n] = x; CZ[n++] = z;
  const gk = m.goal ? n : -1;
  if (m.goal) { CX[n] = m.goal.x; CZ[n++] = m.goal.z; }
  if (m.best && Math.hypot(m.best.x - x, m.best.z - z) > 2 * m.reach) m.best = null;
  if (m.best) { CX[n] = m.best.x; CZ[n++] = m.best.z; }
  const wn = want ? Math.hypot(want.x, want.z) : 0, wk = wn > 1e-3 ? n : -1;
  m.turned = null;
  if (wk >= 0) {
    // The way it wants to go; when that ends in the glass or a bank, or from slack water in a jet it would not hold in, it turns along it, to the nearest open way
    // (m.turned: the heading, for its wander). (That spot used to be dropped or to lose, staying put was then the cheapest, and fish hung before the back glass or
    // beside the filter's return for up to two and a half minutes.)
    const h = Math.atan2(want.x, want.z), r = 0.6 * m.reach;
    const slack = Math.hypot(w.x, w.z) < SLACK * m.Us;
    const open = (px, pz) => { if (!s.ok(px, y, pz) || (s.clear && !s.clear(x, y, z, px, pz))) return false; if (!slack) return true; const wc = s.probe(px, y, pz, WV), cl = Math.hypot(wc.x, wc.z); return cl < 0.4 * m.Us || (cl < 0.7 * m.Us && m.flow >= 0.9); };
    CX[n] = x + want.x / wn * r; CZ[n] = z + want.z / wn * r;
    if (!open(CX[n], CZ[n])) for (const o of TURNS) {
      const k = h + o * m.side, px = x + Math.sin(k) * r, pz = z + Math.cos(k) * r;
      if (open(px, pz)) { CX[n] = px; CZ[n] = pz; m.turned = k; break; }
    }
    n++;
  }
  for (let k = 0; k < 3; k++) { const a = m.rnd() * 2 * Math.PI, r = m.reach * Math.sqrt(m.rnd()); CX[n] = x + Math.sin(a) * r; CZ[n++] = z + Math.cos(a) * r; }
  let ways = 0, bi = 0, bs = Infinity, cur = Infinity, bh = Infinity, bhi = -1;
  for (let k = 0; k < n; k++) {
    const cx = CX[k], cz = CZ[k];
    if (k > 0 && (!s.ok(cx, y, cz) || (s.clear && !s.clear(x, y, z, cx, cz)))) continue;
    if (k > 0 && Math.hypot(cx - x, cz - z) > 1.5) ways++;
    const wc = k === 0 ? w : s.probe(cx, y, cz, WV), cl = Math.hypot(wc.x, wc.z), hold = power(m, cl);
    if (k > 0 && cl >= SLACK * m.Us && s.edge?.(cx, y, cz, m.size)) continue;   // never a goal at the glass or the intake in moving water
    const sc = travel(m, x, z, cx, cz, w, wc) + hold * HORIZON * (m.tired ? TIRED_HOLD : 1)
      + (1 - m.flow) * Math.max(0, cl - m.flow * m.Us) + OVER * Math.max(0, cl - m.Us) - (k === wk ? WANT : 0)
      + (cl >= SLACK * m.Us && s.edge?.(cx, y, cz, m.size) ? EDGE : 0);
    if (k === gk) cur = sc;
    if (sc < bs) { bs = sc; bi = k; }
    if (hold < bh) { bh = hold; bhi = k; }
  }
  m.boxed = !ways;                                                       // nowhere to swim to at this height: it goes over (swim())
  if (bhi >= 0) { m.best ??= { x: 0, z: 0 }; m.best.x = CX[bhi]; m.best.z = CZ[bhi]; }
  if (gk >= 0 && bi !== gk && bs > cur - HYST * Math.abs(cur) - 0.05) return;
  m.goal ??= { x: 0, z: 0 };
  m.goal.x = CX[bi]; m.goal.z = CZ[bi];
}

// Give up a spot at the glass or the intake in moving water: the nearby spot (8 ways, 2 body lengths out) with the slowest water off the
// edge, else straight up the current; it swims there (fishOwn) and weighs spots again after FLEE_S.
function flee(m, s, wl) {
  const { x, y, z, w } = s, r = 2 * m.size + 2;
  let bs = Infinity, bx = x - w.x / wl * r, bz = z - w.z / wl * r;
  for (let k = 0; k < 8; k++) {
    const a = (k + m.rnd() * 0.5) * Math.PI / 4, cx = x + Math.sin(a) * r, cz = z + Math.cos(a) * r;
    if (!s.ok(cx, y, cz)) continue;
    const wc = s.probe(cx, y, cz, WV), sc = Math.hypot(wc.x, wc.z) + (s.edge?.(cx, y, cz, m.size) ? 100 : 0);
    if (sc < bs) { bs = sc; bx = cx; bz = cz; }
  }
  m.goal ??= { x: 0, z: 0 };
  m.goal.x = bx; m.goal.z = bz;
  m.fleeT = FLEE_S; m.next = FLEE_S; m.edgeT = 0;
}

// One step of the mind. s = { dt, x, y, z, w (the water here), want ({x, z}, the way its behaviour wants to go, or null), probe, ok,
// edge }. Returns m.I = { dir ({x, z} toward its goal, length min(1, distance / 2 cm), or null), hold (within 1 cm: keep station), escape, cap, burst (speed limits through the
// water: steady, and for a dart or an escape), label }.
export function fishThink(m, s) {
  const t0 = now(), I = m.I, { x, y, z, w } = s, wl = Math.hypot(w.x, w.z);
  if (m.F > TIRED) m.tired = true; else if (m.F < RESTED) m.tired = false;
  const look = Math.max(2, 1.5 * wl);
  I.escape = wl > m.Us || (wl > SLACK * m.Us && !!s.edge?.(x + w.x / wl * look, y, z + w.z / wl * look, m.size));
  if (I.escape && m.escT <= 0) {                     // out across the flow, to the slower side (kept for a second)
    const px = -w.z / wl * 4, pz = w.x / wl * 4;
    const a = s.ok(x + px, y, z + pz) ? Math.hypot(...Object.values(s.probe(x + px, y, z + pz, WV))) : Infinity;
    const b = s.ok(x - px, y, z - pz) ? Math.hypot(...Object.values(s.probe(x - px, y, z - pz, WV))) : Infinity;
    if (a !== b) m.side = a < b ? 1 : -1;
    m.escT = 1;
  }
  m.edgeT = wl >= SLACK * m.Us && s.edge?.(x, y, z, m.size) ? m.edgeT + s.dt : 0;
  if (m.edgeT > EDGE_S && m.fleeT <= 0) flee(m, s, wl);
  m.next -= s.dt;
  I.turned = null;
  if (m.next <= 0) { m.next = Math.max(m.next + THINK, 0.1); choose(m, s); I.turned = m.turned; I.boxed = m.boxed; }
  const g = m.goal, dx = g ? g.x - x : 0, dz = g ? g.z - z : 0, dl = Math.hypot(dx, dz), there = !g || dl < 1;
  m.resting = m.tired && there && wl < SLACK * m.Us;
  if (dl < 1e-3) I.dir = null; else { const k = Math.min(1, dl / m.slow) / dl; m._d.x = dx * k; m._d.z = dz * k; I.dir = m._d; }   // slows on the last 2 cm (a fast fish: a quarter second's way)
  I.hold = there;
  if (m.fleeT > 0) {
    m.fleeT = dl < 1 ? 0 : m.fleeT - s.dt;
    if (dl > 1e-3) { m._f.x = dx / dl; m._f.z = dz / dl; }
    I.hold = false; I.escape = true;
  }
  I.cap = m.F > SPENT ? 0.5 * m.Us : m.tired ? 0.8 * m.Us : m.Us;
  I.burst = m.F > SPENT ? 0.8 * m.Us : m.tired ? m.Us : m.Ub;
  I.label = m.resting ? REST_LABEL : null;
  COST.ms += now() - t0;
  return I;
}

// After the move: energy, and the numbers the tank check reads (time, time in slack water, the longest stretch held at the glass or the
// intake in moving water, heading against the flow weighted by the ground covered). t: the frame's clock (counts frames for COST).
export function fishAfter(m, a, w, dt, edge, t) {
  const t0 = now(), v = a.vel, st = m.st;
  fishEnergy(m, Math.hypot(v.x, v.y, v.z), dt);
  m.escT -= dt;
  const wl = Math.hypot(w.x, w.z), gd = Math.hypot(v.x + w.x, v.z + w.z) * dt;
  st.t += dt;
  if (wl < SLACK * m.Us) st.slack += dt;
  if (wl >= SLACK * m.Us && edge?.(a.pos.x, a.pos.y, a.pos.z, m.size)) { st.pin += dt; st.pinMax = Math.max(st.pinMax, st.pin); } else st.pin = 0;
  if (wl > 0.5 && gd > 0) { const r = a.yaw - Math.atan2(w.x, w.z); st.c += Math.cos(r) * gd; st.s += Math.sin(r) * gd; st.d += gd; }
  if (t !== COST.t) { COST.t = t; COST.frames++; }
  COST.ms += now() - t0;
}
