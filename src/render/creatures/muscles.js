// The visible muscles of a skinned frog (docs/MUSCLES.md): each frame, after its bones, the state of every visible belly is written
// into the instance's row of the bone texture, two bellies to a texel after the bones, for the vertex shader (skin.js skinVertex) to push
// the skin over it out or in. The state comes from the muscle layer, not from a joint angle: the belly's muscle-tendon length in this
// pose (content/anuranmuscles.js, tendons wrapped over the knee and ankle), its fibres in equilibrium with the tendon at the activation
// the motion asks for (musculo.js fibreState, `excitation`), and the belly keeping its volume as its fibres shorten or lengthen
// (bellyChange: thicker and bunched toward its origin, or thinner and drawn out). Texel: [dR / R0, slide (belly lengths)] twice.
// A sheet (the flank wall) moves the skin otherwise: thicker as its fibres shorten, and drawn in by its tension.
import { anuranMuscleSet, anuranFrames, muscleUnit, musclePathLength, visibleSlots, excitation, MOTOR, MAX_SLOTS } from '../../content/anuranmuscles.js';
import { fibreState, bellyChange, movePoint } from '../../util/musculo.js';

// on: off with ?nomuscle (the bellies stay at rest: the skin as the bones alone draw it), for side-by-side checks; writes: a count the
// probes read as their stamp (tools/steps/muscle-look.mjs).
export const MUSCLES = { on: typeof location === 'undefined' || !/[?&]nomuscle\b/.test(location.search), writes: 0 };
if (typeof window !== 'undefined') window.__muscles = MUSCLES;

export const MUSCLE_TEXEL0 = 72;               // a frog's bones fill texels 0 ... 71 of its row (up to 24 bones: 17 on a sitting frog, 18 with the trunk split, 22 with fingers and a shoulder girdle, 24 with a jaw and tongue)
export const MUSCLE_TEXELS = MAX_SLOTS / 2;    // the bellies follow, two to a texel: the shader reads a belly's swell and slide only

// The bellies of a baked frog skeleton, or null when the template does not fit it.
export function bellyRig(skel) {
  if ((skel.plan ?? 'anuran') !== 'anuran' || skel.bones.length * 3 > MUSCLE_TEXEL0) return null;
  const set = anuranMuscleSet(skel);
  if (!set) return null;
  const F = anuranFrames(skel);
  const items = visibleSlots().map((k, slot) => {
    const mu = set.find((m) => m.id + m.side === k);
    if (!mu) return null;
    mu._F = F;
    const u = muscleUnit(mu, skel), f0 = fibreState(u, u.L0, MOTOR.tone);
    return { mu, u, slot, lf0: f0.lf };
  }).filter(Boolean);
  return { skel, F, items };
}

// The motion a pose belongs to, for one side: the swimming body's stroke (each leg its own phase) or leap, the sitting body's hop, walk or rest, a movement that names itself
// (`move`), a one-body frog stepping its planted feet (`feet`), striking, or sitting. `t` is the hind leg's phase, `f` the foreleg's own when it has one.
const legPhase = (o) => (o?.u > 0 ? 0.25 * o.u : 0.6);          // (a planted foot of the land stepper, util/steps.js: in the swing its share of it, else mid stance)
export function motionOf(st, stroke, side) {
  // (the trunk's channels, for the longissimus and the flank: its side, and the spine's yaw and pitch in degrees)
  const L = side === 'L', tr = { side: L ? -1 : 1, yaw: st?.trunk?.[0] ?? 0, pitch: st?.trunk?.[1] ?? 0 };
  // (an activation mode a poser asks for, with each limb's own phase and strength; absent = the motions below)
  const mv = st?.move;
  if (mv) return { ...tr, mode: mv.mode, t: (L ? mv.pL : mv.pR) ?? 0, amp: (L ? mv.ampL : mv.ampR) ?? 1, ...(mv.fL != null ? { f: L ? mv.fL : mv.fR, fAmp: (L ? mv.ampFL : mv.ampFR) ?? 1 } : null) };
  if (stroke) {
    if (st?.legA && st.t != null) return { ...tr, mode: 'leap', t: st.t };
    if (st?.legA) {                                              // (a one-body frog on land: it strikes, steps, or sits. Until 26 Dec 2026 all three read as the middle of a leap)
      if ((st.strikeT ?? 0) > 0) return { ...tr, mode: 'lunge', t: 0, amp: st.root?.k ?? 0 };
      if (st.feet) { const k = L ? '-1' : '1'; return { ...tr, mode: 'step', t: legPhase(st.feet['h' + k]), amp: 1, f: legPhase(st.feet['f' + k]), fAmp: 1 }; }
      return { ...tr, mode: 'sit', t: 0 };
    }
    const p = L ? st?.pL : st?.pR;
    return { ...tr, mode: 'swim', t: p == null ? 0.45 : p - Math.floor(p) };
  }
  if ((st?.hop ?? 0) > 0.01) return { ...tr, mode: 'hop', t: 0 };
  if ((st?.calm ?? 1) >= 0.5) return { ...tr, mode: 'sit', t: 0 };
  // (walking, the arms' own phases: the gait swings a foot over the first half of its cycle, the left fore with the right hind: skeleton.js footOffset)
  if (st.phase == null) return { ...tr, mode: 'walk', t: 0 };
  const u0 = (st.phase + (L ? 0 : Math.PI)) / (2 * Math.PI), u = u0 - Math.floor(u0);
  return { ...tr, mode: 'walk', t: 0, f: u < 0.5 ? 0.5 * u : 0.25 + 1.5 * (u - 0.5), fAmp: 1 - (st.calm ?? 0) };
}

// Where a belly's state goes in the row: two to a texel, the even slot in its .xy, the odd one in its .zw.
export const bellyTexel = (slot) => MUSCLE_TEXEL0 + (slot >> 1);
export const bellyChannel = (slot) => (slot & 1) * 2;

// The bellies' state for a pose: bones turned by R[b] (3 x 3, row-major) about their rest heads, now at H[b]; written into `out` from
// the instance's row start `o`. (`it.a`: the activation, for the probes: the last frog written.)
export function writeBellies(B, R, H, head, out, o, st, stroke) {
  const at = (b, p) => movePoint(R[b], head[b], H[b], p);
  const ctx = { L: motionOf(st, stroke, 'L'), R: motionOf(st, stroke, 'R') };
  MUSCLES.writes++;
  if (!MUSCLES.on) { out.fill(0, o + MUSCLE_TEXEL0 * 4, o + (MUSCLE_TEXEL0 + MUSCLE_TEXELS) * 4); return; }
  const cache = {};
  for (const it of B.items) {
    const L = musclePathLength(it.mu, B.skel, at, B.F, undefined, cache), a = it.a = excitation(it.mu.def, ctx[it.mu.side]);
    const f = fibreState(it.u, L, a, 0, 14), c = bellyChange(1, it.u.lb, it.lf0, f.lf, Math.cos(f.alpha)), sh = it.mu.def.sheet;
    const p = o + bellyTexel(it.slot) * 4 + bellyChannel(it.slot);
    // (a sheet's thickness grows with the shortening itself, a belly's radius with its root; under tension the wall draws in)
    const swell = sh ? (sh.thick / sh.amp) * ((1 + c.dR) ** 2 - 1) - sh.draw * (a - MOTOR.tone) : c.dR;
    out[p] = Math.max(-0.5, Math.min(0.8, swell)); out[p + 1] = sh ? 0 : Math.max(-0.4, Math.min(0.4, c.slide));
  }
}
