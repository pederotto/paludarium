// The head of a fish at work (26 Dec 2026): breathing, biting, yawning and a betta's flare, one driven sequence of the bones that move.
// Before this no fish opened its mouth or lifted a gill cover: fish hung in the water with painted faces and "ate" with shut lips.
//
// Four movements of real bones, each 0 (rest) … 1 (the widest):
//   gape     the lower jaw (dentary + anguloarticular) turns down about the quadrate-articular joint
//   prot     the premaxillae slide forward over the snout (carps, loaches, perch-like fish; not tetras, whose upper jaw is fixed)
//   hyoid    the floor of the mouth drops
//   oper     the gill covers swing out about the hyomandibula
// The order never changes: mouth, floor, gill covers, front to back, because that is what moves water through a fish.
//
// Measured:
//   - a bite: gape peaks first, then the hyoid, last the opercles (Whitlow et al. 2022, doi 10.1242/jeb.243283; zebrafish: hyoid after gape, Galindo et
//     al. 2019, doi 10.1111/ede.12299); a whole strike lasts 50 to 100 ms in basses, wrasses and catfishes, longer in bigger fish
//   - breathing: 94 a minute at rest, 145 when short of oxygen (zebrafish larvae, Rahbar et al. 2016, doi 10.1371/journal.pone.0154261); the mouth leads
//     the gill covers in every cycle (Hughes and Shelton 1958); two pumps, so water never stops
//   - zebrafish yawn, wider than they breathe, half the time with a stretch of the body, and a yawn is catching (Galotti et al. 2025, doi 10.1038/s42003-025-08004-z)
//   - a betta threatens with gill covers and the membrane under them spread and held (Simpson 1968)
// ESTIMATES (est): how rate falls with size, every opening angle, how long a yawn and a flare last, how often a fish yawns or coughs.
//
// Pure: numbers in, numbers out. sim/animals.js steps it, render/creatures/fishskel.js draws it, tools/fish/headcut.mjs builds the heads it moves.
const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
const sm = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const bump = (t, a, p, z) => (t <= a || t >= z ? 0 : t < p ? sm(a, p, t) : 1 - sm(p, z, t));

// Degrees the lower jaw opens and the gill covers swing out at 1, the share of a breath the mouth opens (a bottom sucker breathes with its lips on the glass),
// whether it flares. (est: judged on photographs of yawning and eating fish)
const HEAD = {
  neon: { jaw: 38, oper: 22, breath: 0.2 }, cardinal: { jaw: 38, oper: 22, breath: 0.2 }, ember: { jaw: 38, oper: 22, breath: 0.2 },
  cpd: { jaw: 38, oper: 22, breath: 0.2 }, tanichthys: { jaw: 40, oper: 22, breath: 0.2 }, zacco: { jaw: 40, oper: 20, breath: 0.16 },
  bedotia: { jaw: 36, oper: 20, breath: 0.18 }, guppy: { jaw: 34, oper: 22, breath: 0.2 }, pygmy: { jaw: 40, oper: 24, breath: 0.18 },
  betta: { jaw: 42, oper: 26, breath: 0.12, flare: 58 },
  bullhead: { jaw: 34, oper: 20, breath: 0.14 }, loach: { jaw: 24, oper: 18, breath: 0.22 }, cory: { jaw: 22, oper: 20, breath: 0.24 },
  oto: { jaw: 12, oper: 18, breath: 0.3 }, hillloach: { jaw: 10, oper: 16, breath: 0.3 },
};
const REST = { jaw: 34, oper: 20, breath: 0.18 };
export const headOf = (id) => HEAD[id] ?? REST;
export const HEADED = Object.keys(HEAD);

// Breaths a second of a fish L cm long: at rest, and working hard or short of oxygen (demand 0 … 1). The rise is the zebrafish's, 145 / 94.
export const breathRate = (L, demand = 0) => 1.57 * Math.pow(3.5 / Math.max(L, 1), 0.3) * 1.25 * (1 + 0.55 * clamp01(demand));
// One breath, u 0 … 1: the mouth opens and lets water in, shuts, and the gill covers follow by LAG of a breath.
export const LAG = 0.2;
export const breathGape = (u) => { const t = u - Math.floor(u); return bump(t, 0, 0.3, 0.72); };
export const breathOper = (u) => { const t = u - LAG - Math.floor(u - LAG); return bump(t, 0, 0.38, 0.85); };

// The acts: seconds for a fish of L cm, and the four movements at t (0 … 1 of it).
export const ACTS = {
  bite: { dur: (L) => 0.075 * Math.pow(Math.max(L, 1) / 5, 0.3) + 0.045,                 // (a whole strike, 0.1 s at 3 cm: at the long end of the measured ones, or a screen shows two frames of it)
    at: (t) => ({ gape: bump(t, 0, 0.3, 0.72), prot: bump(t, 0.04, 0.36, 0.8), hyoid: bump(t, 0.1, 0.5, 1), oper: bump(t, 0.28, 0.68, 1) }) },
  // (food in the mouth is worked with the throat's teeth: small quick bites behind shut lips)
  chew: { dur: (L) => 0.16 * Math.pow(Math.max(L, 1) / 5, 0.25),
    at: (t) => ({ gape: 0.3 * bump(t, 0, 0.35, 0.8), prot: 0, hyoid: 0.35 * bump(t, 0.1, 0.5, 1), oper: 0.4 * bump(t, 0.3, 0.65, 1) }) },
  yawn: { dur: () => 1.3,
    at: (t) => ({ gape: bump(t, 0, 0.42, 0.86), prot: bump(t, 0.1, 0.48, 0.86), hyoid: bump(t, 0.12, 0.55, 0.95), oper: 0.9 * bump(t, 0.25, 0.65, 1) }) },
  cough: { dur: () => 0.34,                                                                    // (the pump run hard once to rinse the gills)
    at: (t) => ({ gape: 0.45 * bump(t, 0, 0.25, 0.55), prot: 0, hyoid: 0.5 * bump(t, 0.05, 0.35, 0.8), oper: 0.85 * bump(t, 0.2, 0.5, 1) }) },
};

// The state of one head. `flare` follows want (a betta facing a rival) with the time the covers take to spread.
export const headState = (seed = 0) => { const r = Math.abs(Math.sin(seed * 12.9898 + 4.1) * 43758.5453) % 1; return { ph: r, act: null, t: 0, dur: 1, flare: 0, idle: 20 + 80 * r, gape: 0, prot: 0, hyoid: 0, oper: 0, demand: 0, chews: 0, rnd: Math.floor(r * 233280) }; };
// (its own dice, so that a yawn never moves the simulation's)
const roll = (h) => (h.rnd = (h.rnd * 9301 + 49297) % 233280) / 233280;
export function headAct(h, act, L) { h.act = act; h.t = 0; h.dur = ACTS[act].dur(L); }

// One step. o: { L, demand (0 … 1: how hard it has swum, how poor the water is), flare (0 / 1), still (false: too busy to yawn), shut (0 / 1: a start, the
// mouth clamped), dt }. Returns true in the step a yawn begins.
export function headStep(h, id, o) {
  const P = headOf(id), dt = Math.min(o.dt, 0.1);
  h.demand += ((o.demand ?? 0) - h.demand) * Math.min(1, dt / ((o.demand ?? 0) > h.demand ? 1.5 : 12));        // (it pants on after a sprint)
  h.ph += dt * breathRate(o.L, h.demand); if (h.ph > 1e4) h.ph -= 1e4;
  const deep = P.breath * (1 + 0.7 * h.demand);
  let gape = deep * breathGape(h.ph) + 0.02, oper = 0.55 * (1 + 0.5 * h.demand) * breathOper(h.ph) * (P.breath > 0.13 ? 1 : 0.7), hyoid = 0.35 * deep * breathGape(h.ph - 0.06), prot = 0;
  let yawned = false;
  if (h.act) {
    h.t += dt;
    if (h.t >= h.dur) { h.act = null; if (h.chews > 0) { h.chews--; headAct(h, 'chew', o.L); } }
    else { const a = ACTS[h.act].at(h.t / h.dur), w = 1 - 0.85 * Math.max(a.gape, a.oper); gape = Math.max(gape * w, a.gape); oper = Math.max(oper * w, a.oper); hyoid = Math.max(hyoid, a.hyoid); prot = a.prot; }
  } else if (o.still !== false) {
    h.idle -= dt;
    if (h.idle <= 0) { const r = roll(h); yawned = r < 0.35; headAct(h, yawned ? 'yawn' : 'cough', o.L); h.idle = 45 + 150 * roll(h); }      // (est)
  }
  h.flare += ((P.flare && o.flare ? 1 : 0) - h.flare) * Math.min(1, dt / (o.flare ? 0.22 : 0.4));
  if (h.flare < 0.002) h.flare = 0;
  if (o.shut) { h.act = null; h.chews = 0; gape *= 0.1; oper *= 0.2; hyoid *= 0.2; prot = 0; }
  h.gape = gape; h.prot = prot; h.hyoid = Math.max(hyoid, 0.75 * h.flare); h.oper = oper;
  return yawned;
}
// What the drawing needs, written into out[0 … 3]: the jaw's angle and the gill covers' (radians), how far the floor of the mouth and the upper lip have gone (0 … 1).
export function headPose(h, id, out) {
  const P = headOf(id), RAD = Math.PI / 180;
  out[0] = h.gape * P.jaw * RAD; out[1] = (h.oper * P.oper * (1 - 0.7 * h.flare) + h.flare * (P.flare ?? 0)) * RAD; out[2] = h.hyoid; out[3] = h.prot;
  return out;
}

// Where a point of the head goes. The shader (fishskel.js headVertex) does the same sum; this one is for the tests and the tools' pictures.
//   w     the point's four numbers (tools/fish/headcut.mjs): [share of the jaw's turn, cm behind the gill cover's hinge, cm the upper lip slides, cm the floor drops]
//   H     { hinge: [y, z] of the jaw's joint, yc: the height the gill covers swing out from }
export function headPoint(p, w, H, pose) {
  let [x, y, z] = p;
  const a = pose[0] * w[0], c = Math.cos(a), s = Math.sin(a), dy = y - H.hinge[0], dz = z - H.hinge[1];
  y = H.hinge[0] + dy * c - dz * s; z = H.hinge[1] + dz * c + dy * s;
  y -= pose[2] * w[3] + 0.25 * pose[3] * w[2]; z += pose[3] * w[2];
  if (w[1] > 0) { const ux = x, uy = Math.min(p[1] - H.yc, 0) * 0.6, l = Math.hypot(ux, uy) || 1, o = Math.sin(pose[1]) * w[1]; x += (ux / l) * o; y += (uy / l) * o; z += (1 - Math.cos(pose[1])) * w[1]; }
  return [x, y, z];
}

// How far a model's midline stands off at z: `bend` is [[z, x], …] from the snout back, the last one 0 (the guppy strains whose model stands bent).
export function bendAt(bend, z) {
  if (z >= bend[0][0]) return bend[0][1];
  for (let i = 0; i + 1 < bend.length; i++) if (z >= bend[i + 1][0]) return bend[i + 1][1] + ((bend[i][1] - bend[i + 1][1]) * (z - bend[i + 1][0])) / (bend[i][0] - bend[i + 1][0]);
  return 0;
}
