// The life of a plant's leaves on the graphics card (numbers and packing: util/plantlife.js, which this repeats). Per vertex `organ` =
// [the place its leaf grows from, the leaf's direction, slope, place in the queue and rank in one float]; per plant `iLife` =
// [clock, health, grown, 64 * flower stem + how far a dead plant has rotted]. The leaf is moved in the plant's own axes, BEFORE the
// instance matrix puts the plant in the tank, so it hooks into setupPosition (a positionNode comes after the matrix). It passes the
// fragment stage how yellow, how brown and how new the leaf is; plantLifeTint() colours it from the tip inward.
import * as THREE from 'three/webgpu';
import { Fn, attribute, positionLocal, normalLocal, varyingProperty, float, vec2, vec3, vec4, mix, smoothstep, step, clamp, saturate, floor, mod, fract, sin, cos, max, length, uniform, dot } from 'three/tsl';
import { windows } from '../util/plantlife.js';

const vWhole = varyingProperty('float', 'vPlantWhole');   // 1 on parts that are no leaf of their own
const vLife = varyingProperty('vec4', 'vPlantLife');   // yellow, brown, new, along the leaf (0 base … 1 tip)
const HALF = Math.PI / 2;

export function plantLifeMove(L) {
  const { E, O } = windows(L), shoot = L.kind === 'shoot', still = L.kind === 'still';
  const W = uniform(new THREE.Vector4(E, O, L.lift, L.sag));
  return Fn(() => {
    const og = attribute('organ', 'vec4'), S = attribute('iLife', 'vec4'), sw = attribute('sway', 'float').toVar();
    const w = og.w, isOrg = step(0, w), isScape = step(w, -1.5);
    const k = max(w, 0).toVar(), k1 = floor(k.div(32)).toVar(), k2 = floor(k1.div(64)).toVar();
    const rank = mod(k, 32).div(31), phase = mod(k1, 64).div(64), el = mod(k2, 32).div(31).mul(HALF), az = floor(k2.div(32)).mul(Math.PI * 2 / 128);
    const ill = saturate(float(1).sub(S.y)).toVar(), dead = fract(S.w).toVar(), scape = floor(S.w).div(64).toVar();
    const a = (still ? mix(float(0.35), float(0.62), phase) : fract(S.x.add(phase))).toVar();
    const o0 = float(1).sub(W.y).sub(ill.mul(0.45)).toVar();
    const gone = smoothstep(0, 0.3, dead).toVar();
    const yellow = max(smoothstep(o0, o0.add(W.y.mul(0.5)), a), smoothstep(0.35, 0.95, ill)).toVar();
    const brown = max(smoothstep(o0.add(W.y.mul(0.4)), float(1).sub(W.y.mul(0.1)), a).mul(still ? 0 : 1), gone).toVar();
    const limp = max(smoothstep(0.3, 0.95, ill).mul(0.8), gone).toVar();
    const p = positionLocal.toVar(), n = normalLocal.toVar();
    // --- a leaf (or a cane with its leaves), about the place it grows from ---
    const q = p.sub(og.xyz).toVar(), ox = cos(az), oz = sin(az);
    const o = q.x.mul(ox).add(q.z.mul(oz)).toVar(), sd = q.z.mul(ox).sub(q.x.mul(oz)).toVar(), y = q.y.toVar();
    const no = n.x.mul(ox).add(n.z.mul(oz)), ns = n.z.mul(ox).sub(n.x.mul(oz));
    const here = smoothstep(rank.mul(0.72), rank.mul(0.72).add(0.2), S.z);
    const born = still ? float(1) : smoothstep(W.x.mul(-0.08), W.x, a).mul(float(1).sub(smoothstep(float(1).sub(W.y.mul(0.12)), 1, a)));
    const roll = (still ? float(1) : smoothstep(W.x.mul(0.4), W.x.mul(1.4), a).mul(0.82).add(0.18)).mul(float(1).sub(brown.mul(0.45)));
    const size = here.mul(born).toVar();
    sd.mulAssign(size.mul(roll)); y.mulAssign(size);
    if (shoot) { o.mulAssign(size.mul(roll)); y.subAssign(limp.max(brown).mul(length(vec2(o, sd))).mul(0.7)); }     // a cane rises as a spear and its leaves open out; dying, they hang
    else o.mulAssign(size);
    const young = still ? float(0) : float(1).sub(smoothstep(W.x.mul(0.3), W.x.mul(2.6), a));
    const old = still ? float(0) : smoothstep(o0, 1, a);
    const th = shoot ? old.mul(W.w).mul(-0.5).sub(limp.mul(0.25))
      : young.mul(W.z).mul(float(HALF).sub(el)).mul(0.8).sub(max(old.mul(W.w), limp.mul(W.w.add(0.2))).mul(el.add(0.3)).mul(sw.mul(0.65).add(0.35)));
    const ct = cos(th), st = sin(th);
    const o2 = o.mul(ct).sub(y.mul(st)), y2 = o.mul(st).add(y.mul(ct)), no2 = no.mul(ct).sub(n.y.mul(st)), ny2 = no.mul(st).add(n.y.mul(ct));
    const leafP = og.xyz.add(vec3(o2.mul(ox).sub(sd.mul(oz)), y2, o2.mul(oz).add(sd.mul(ox))));
    const leafN = vec3(no2.mul(ox).sub(ns.mul(oz)), ny2, no2.mul(oz).add(ns.mul(ox)));
    // --- a flower stem: up with the bud, withered after the flower ---
    const fade = saturate(scape.sub(1));
    const stem = smoothstep(0, 1, scape).mul(float(1).sub(smoothstep(0.55, 0.98, fade))).mul(step(0.01, scape));
    const stemP = og.xyz.add(q.mul(stem));
    // --- the lasting body: wilting, its outer parts hang ---
    const bodyP = vec3(p.x, p.y.mul(float(1).sub(limp.mul(sw).mul(0.3))), p.z);
    const r = mix(mix(bodyP, stemP, isScape), leafP, isOrg).toVar();
    // --- a dead plant collapses on itself as it rots ---
    const fall = smoothstep(0.35, 1, dead);
    r.y.mulAssign(float(1).sub(fall.mul(0.78))); r.xz.mulAssign(fall.mul(0.12).add(1));
    vLife.assign(vec4(yellow.mul(mix(float(1), isOrg, step(ill, 0.3))), max(brown.mul(max(isOrg, step(0.001, dead))), isScape.mul(smoothstep(0.1, 0.8, fade)).mul(0.62)), young.mul(isOrg), sw));
    vWhole.assign(float(1).sub(isOrg));
    positionLocal.assign(r);
    normalLocal.assign(mix(n, leafN, isOrg));
  }, 'void')();        // ('void' puts the step in the vertex stage by itself: without it three drops it silently)
}

// `base` (linear, before the vertex colour `vc` the material multiplies in) with the leaf's age on it.
export function plantLifeTint(L, base, vc, noise) {
  const gold = uniform(new THREE.Vector3(...L.gold)), dry = uniform(new THREE.Vector3(...L.dead)), fresh = uniform(new THREE.Vector3(...(L.fresh ?? [1.3, 1.3, 0.9])));
  const back = float(1).sub(vLife.w).mul(0.6);            // the base of a leaf turns last
  const y = smoothstep(0, 0.6, vLife.x.mul(1.75).sub(back).add(mix(noise.mul(0.35), noise.mul(2.6).sub(1.5), vWhole)).mul(step(0.004, vLife.x))).mul(mix(float(1), float(0.85), vWhole));
  const b = smoothstep(0, 0.5, vLife.y.mul(1.75).sub(back).add(noise.mul(0.5)).mul(step(0.004, vLife.y)));
  const bs = b.mul(mix(float(1), float(0.75), vWhole));      // (a withered flower keeps a breath of its colour)
  const c0 = base.mul(vc), lum = dot(c0, vec3(0.3, 0.59, 0.11)), shade = clamp(lum.div(lum.add(0.05)).mul(1.35), 0.35, 1.2);   // the veins and folds stay readable on a dead leaf
  const c = mix(mix(c0.mul(mix(vec3(1), fresh, vLife.z)), gold.mul(shade), y), dry.mul(shade), bs);
  return c.div(max(vc, vec3(0.003)));
}
// A dead leaf has lost its wax.
export const plantLifeDry = () => saturate(vLife.y.mul(1.4).add(vLife.x.mul(0.3)));
