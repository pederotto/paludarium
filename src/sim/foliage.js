// Leaves, fronds, canes and shoots, and the plants built from them (26 Dec 2026: the scanned ginger, royal fern and crimson rosette had
// been cut from a million triangles to a few thousand and were shards; the photo cards were flat crosses). Every leaf is a curved
// sheet with a keel, a cup and a wavy margin, stands on its own stalk, and is an organ of its own (render/geo.js Builder.organ,
// util/plantlife.js) that unrolls, ages and falls. Units: cm. Painted leaf maps: art-src/plants/leafpaint.py.
import * as THREE from 'three/webgpu';
import { Builder } from '../render/geo.js';
import { rng, clamp } from '../util/math.js';
import { sheet, tube } from './flowering.js';
import { plantMaps } from './plant-leaves.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2, GOLDEN = 2.39996;
const C = (hex, k = 1) => new THREE.Color(hex).multiplyScalar(k);
const ramp = (a, b) => { const c0 = new THREE.Color(a), c1 = new THREE.Color(b); return (u, t) => c0.clone().lerp(c1, t); };
const ramp1 = (a, b) => (t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
const polar = (a, up, out = 1) => V(Math.cos(a) * out, up, Math.sin(a) * out);

export const LANCE = (t) => 0.5 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.035 + t * 0.965)), 0.8) * (1 - 0.22 * t);
export const PINNA = (t) => 0.5 * Math.min(1, 0.72 + t * 3) * Math.pow(Math.max(0, 1 - Math.pow(t, 2.6)), 0.75);
export const BLADE = (t) => 0.5 * Math.sin(Math.PI * Math.min(0.985, 0.12 + t * 0.88));

// A grass-like blade from `base` along `dir`, falling by `droop` toward its tip: folded along its middle, so it catches the light on
// two faces. Very small ones (segs 1-2) stay a flat strip.
export function blade(b, { dir, len, width, droop = 0.4, segs = 5, color, tip, twist = 0, base = V(0, 0, 0), keel = 0.35 }) {
  const small = segs <= 2, d = dir.clone().normalize();
  sheet(b, { base, dir: d, len, width, outline: BLADE, nu: small ? 1 : 2, nv: small ? segs : Math.max(6, segs), droop, twist, keel: small ? 0 : keel, color: ramp(color, tip ?? color) });
}

// A broad leaf: `outline(t)` is the half width at t (0 base … 1 tip) as a fraction of `width`; the midrib in its own colour.
export function shapedLeaf(b, { base = V(0, 0, 0), dir, len, width, droop = 0.2, outline = LANCE, color, tip, rib = null, n = 10, across = 4, cup = 0, keel = 0.12, wave = null, twist = 0, sway }) {
  const c = ramp(color, tip ?? color), cr = rib != null ? new THREE.Color(rib) : null;
  sheet(b, { base, dir, len, width: width * 1, outline, nu: across, nv: Math.min(12, n), droop, cup: cup * 1.6, keel, wave, twist, ...(sway ? { sway } : {}),
    color: cr ? (u, t) => (Math.abs(u) < 0.05 ? c(u, t).lerp(cr, 0.5) : c(u, t)) : c });
}

// A fern or cycad frond: a rachis that rises at `elev`, arches over and carries `pairs` pinnae on each side. `shape(t)` is the pinna
// length along it (fraction of `half`), `stipe` the bare part at the base, `sweep` how far the pinnae lean toward the tip, `hang` how
// far they fall off the frond's plane. One organ.
export function frond(b, { base = V(0, 0, 0), az, len, elev = 1, arch = 0.6, side = 0, half, pairs = 18, width, stipe = 0.12, sweep = 0.35, hang = 0.15,
  shape = (t) => Math.pow(Math.sin(Math.PI * (0.16 + 0.82 * t)), 0.8), outline = PINNA, color, tip, rib = 0x4a5a24, r0 = 0.07, nu = 2, nv = 2, keel = 0.2, r = rng(1) }) {
  b.organ(base);
  const N = 9, out = polar(az, 0), pts = [];
  let p = base.clone(), th = elev;
  const sd0 = V(-Math.sin(az), 0, Math.cos(az));
  for (let i = 0; i <= N; i++) {
    pts.push(p.clone());
    const t = i / N, st = len / N;
    p = p.clone().addScaledVector(out, Math.cos(th) * st).addScaledVector(sd0, side * t * st); p.y += Math.sin(th) * st;
    th -= arch * (0.35 + 1.5 * t) / N * 2;
  }
  tube(b, pts, pts.map((_, i) => r0 * (1 - 0.8 * i / N)), { sides: 3, color: (t) => C(rib).lerp(C(color), t * 0.6), sway: (t) => t * 0.8 });
  const at = (t) => { const x = clamp(t, 0, 1) * N, i = Math.min(N - 1, Math.floor(x)); return pts[i].clone().lerp(pts[i + 1], x - i); };
  const c0 = new THREE.Color(color), c1 = new THREE.Color(tip ?? color);
  for (let k = 0; k < pairs; k++) {
    const f = k / (pairs - 1), t = stipe + (1 - stipe) * (0.01 + 0.985 * Math.pow(f, 0.94)), q = at(t), T = at(t + 0.03).sub(at(t - 0.03)).normalize();
    const S = new THREE.Vector3().crossVectors(V(0, 1, 0), T).normalize(), U = new THREE.Vector3().crossVectors(T, S).normalize();
    const l = half * shape(f), sw = t * 0.8, col = c0.clone().lerp(c1, f).multiplyScalar(0.92 + r() * 0.16);
    for (const s of [-1, 1]) {
      const dir = S.clone().multiplyScalar(s).addScaledVector(T, sweep + 0.5 * f * f).addScaledVector(U, 0.18 - hang).normalize();
      sheet(b, { base: q, dir, face: U, len: l * (0.95 + r() * 0.1), width, outline, nu, nv, droop: hang, keel, color: (u, v) => col.clone().multiplyScalar(0.9 + 0.2 * v), sway: (v) => sw + 0.2 * v });
    }
  }
  b.organ(null);
}

// A leafy cane (ginger, Heliconia): it rises from `base`, arches toward `az`, bare below, then long leaves in two ranks, clasping it. One organ.
export function cane(b, { base, az, h, arch = 0.25, leaves = 8, bare = 0.25, len, width, r0 = 0.16, rise = 0.75, droop = 0.35, outline = LANCE, color, tip, fresh, rib, stem = 0x6a7a34, sheathed = 0x7a6a34, across = 4, n = 8, wave = null, r = rng(1) }) {
  b.organ(base);
  const out = polar(az, 0), sd = V(-Math.sin(az), 0, Math.cos(az)), N = 6, pts = [];
  for (let i = 0; i <= N; i++) { const t = i / N; pts.push(base.clone().addScaledVector(out, arch * h * t * t).add(V(0, h * t * (1 - 0.18 * arch * t), 0)).addScaledVector(sd, Math.sin(t * 5 + az) * 0.02 * h * t)); }
  tube(b, pts, pts.map((_, i) => r0 * (1 - 0.6 * i / N)), { sides: 4, color: (t) => C(sheathed).lerp(C(stem), clamp(t * 2.2, 0, 1)), sway: (t) => t * t * 0.5 });
  for (let k = 0; k < leaves; k++) {
    const f = k / Math.max(1, leaves - 1), t = bare + (1 - bare) * f, x = t * N, i = Math.min(N - 1, Math.floor(x)), p = pts[i].clone().lerp(pts[i + 1], x - i);
    const T = pts[i + 1].clone().sub(pts[i]).normalize(), s = k % 2 ? 1 : -1, last = f > 0.9 ? 1 : 0;
    const side = sd.clone().multiplyScalar(s).applyAxisAngle(V(0, 1, 0), (r() - 0.5) * 0.5);
    const dir = side.multiplyScalar(last ? 0.35 : 1).addScaledVector(T, rise + f * 0.7 + last * 1.2).normalize();
    const g = 0.85 + r() * 0.3, y = clamp((f - 0.55) / 0.45, 0, 1), l = len * (0.62 + 0.38 * Math.sin(Math.PI * (0.2 + 0.62 * f))) * (0.9 + r() * 0.2);
    // (a short, narrow sheath leads into the blade)
    shapedLeaf(b, { base: p, dir, len: l, width: width * (0.85 + r() * 0.25), droop: droop * (1 - 0.6 * f) + r() * 0.1, outline, color: C(color, g).lerp(C(fresh ?? tip), y * 0.55), tip: C(tip, g).lerp(C(fresh ?? tip), y * 0.8), rib, n, across, cup: 0.12, keel: 0.22, wave: wave ? [wave, 2 + Math.floor(r() * 2), r() * 6] : null, twist: (r() - 0.5) * 0.5, sway: (v) => 0.3 * t + 0.7 * v });
  }
  b.organ(null);
}

const WAX = [0.36, 0.82, 0.42];

// ---- Rebuilt after the owner's models (art-src/drop: plant_ginger_a/b, plant_royalfern, plant_crimsonfern) and the scans and photo cards --------
export const FOLIAGE = {
  forestginger: {
    name: 'Forest ginger', habitat: 'land', humidity: [65, 100], light: 0.4, size: 26, room: 0.55,
    note: 'Arching canes with two ranks of long glossy leaves, new shoots crowding their feet: the understorey of a damp tropical forest.',
    build() {
      const b = new Builder(), r = rng(211);
      [[0.3, 27, 9, 0.2], [2.5, 22, 9, 0.38], [4.4, 24, 8, 0.3], [1.3, 15, 6, 0.42], [5.5, 12, 5, 0.5]].forEach(([az, h, n, arch], k) => {
        cane(b, { base: polar(az + 0.7, 0, 0.7 + (k % 3) * 0.45), az, h, arch, leaves: n, bare: 0.3 - k * 0.03, len: 7 + h * 0.13, width: 2.1 + h * 0.028, r0: 0.17, rise: 0.8, droop: 0.42,
          color: 0x2f6420, tip: 0x5f8f2c, fresh: 0xa9b43a, rib: 0x9ab45a, wave: 0.06, r });
      });
      // the young shoots at its feet: a spear or two and narrow leaves
      for (let k = 0; k < 9; k++) {
        const a = k * GOLDEN, base = polar(a, 0, 1 + r() * 1.7), h = 2.5 + r() * 3.5;
        cane(b, { base, az: a, h, arch: 0.45, leaves: 3, bare: 0.4, len: 3.4 + r() * 2.2, width: 0.75 + r() * 0.35, r0: 0.07, rise: 1, droop: 0.4, color: 0x54802a, tip: 0x8fa838, fresh: 0xbcc04a, rib: 0xa8bc62, across: 2, n: 5, r });
      }
      return b.build();
    },
    material: { amp: 0.25, speed: 0.7, rough: 0.75, wax: WAX, ...plantMaps('ginger'), leafPale: [0.6, 0.72, 0.32], leafBack: [1.05, 1.1, 0.9] },
  },
  royalfern: {
    name: 'Royal fern', habitat: 'land', humidity: [60, 100], light: 0.3, size: 20, room: 0.6,
    note: 'A tall shuttlecock of arching, toothed fronds on a dark, mossy crown: for the damp edge of a wood or a pond.',
    build() {
      const b = new Builder(), r = rng(223), N = 17;
      // the crown: a short, dark, shaggy stock with root buttresses
      tube(b, [V(0, 0, 0), V(0, 1.1, 0), V(0.05, 2.1, 0), V(0, 2.8, 0)], [1.5, 1.05, 0.8, 0.45], { sides: 8, color: (t, k) => C(k % 2 ? 0x2a2613 : 0x353a18, 0.8 + 0.4 * t), sway: () => 0 });
      for (let k = 0; k < 8; k++) { const a = k * 0.785 + r() * 0.3; tube(b, [polar(a, 1, 0.8), polar(a, 0.45, 1.9), polar(a + 0.15, 0, 3 + r())], [0.42, 0.3, 0.06], { sides: 4, color: k % 2 ? 0x2c3416 : 0x2b2412, sway: () => 0 }); }
      for (let k = 0; k < N; k++) {
        const age = k / (N - 1), g = 0.85 + r() * 0.25;                     // 0 the young, upright heart … 1 the old, low skirt
        frond(b, { base: polar(k * GOLDEN, 2.2 + (1 - age) * 0.5, 0.35), az: k * GOLDEN + r() * 0.25, len: 17.5 + (1 - age) * 2.5 + r() * 2, elev: 1.48 - age * 0.6, arch: 0.78 + age * 0.25 + r() * 0.15, side: (r() - 0.5) * 0.25,
          half: 3.1 + r() * 0.5, pairs: 25, width: 0.85, stipe: 0.1, sweep: 0.3, hang: 0.12, color: C(0x1f5a1c, g), tip: C(0x4f9a35, g), rib: 0x4a4a1c, r0: 0.11, r });
      }
      return b.size(0.93).build();
    },
    material: { amp: 0.3, speed: 0.8, rough: 0.85, wax: [0.45, 0.85, 0.3], ...plantMaps('pinna'), leafPale: [0.45, 0.62, 0.25], leafBack: [1.1, 1.05, 0.85] },
  },
  crimsonfern: {
    name: 'Crimson moon fern', habitat: 'land|wall', humidity: [65, 100], light: 0.45, size: 7.5, room: 0.55,
    note: 'A dense rosette of lobed, wavy magenta straps, dark purple at the heart. Bright, humid, and no standing water in the heart of it.',
    build() {
      const b = new Builder(), r = rng(227), N = 40;
      const strap = (t) => 0.5 * Math.min(1, 0.42 + t * 2.1) * Math.pow(Math.max(0, 1 - Math.pow(t, 3.2)), 0.8);
      for (let k = 0; k < N; k++) {
        const age = k / (N - 1), a = k * GOLDEN + r() * 0.2, el = 1.42 - Math.pow(age, 0.85) * 1.25 + (r() - 0.5) * 0.15, g = 0.85 + r() * 0.3;
        shapedLeaf(b, { base: polar(a, 0.5 + (1 - age) * 0.8, 0.3), dir: polar(a, Math.sin(el), Math.cos(el)), len: (6.5 + 3.2 * Math.sin(Math.PI * (0.35 + 0.5 * age))) * (0.9 + r() * 0.2), width: 2.5 + r() * 0.45, droop: 0.02 + age * 0.3 + r() * 0.12, outline: strap,
          color: C(0x3a1038, g), tip: C(0x9a1f58, g), rib: 0xb8628a, n: 9, across: 4, cup: 0.05, keel: 0.16, wave: [0.24, 4, r() * 6], twist: (r() - 0.5) * 0.3 });
      }
      return b.size(0.6).build();
    },
    material: { amp: 0.15, speed: 0.6, rough: 0.75, wax: WAX, ...plantMaps('crimson'), leafPale: [0.85, 0.28, 0.5], leafBack: [0.8, 0.75, 0.95] },
  },
  // Both ferns wear one picture of a real frond (SeedThree's, MIT: art-src/plants/leafpaint.py `lady`) on a curved sheet each.
  fernph: {
    name: 'Lady fern', habitat: 'land', humidity: [60, 100], light: 0.3, size: 13,
    note: 'Lacy, twice-cut fronds in a loose, pale green shuttlecock. Loves shade and damp air.',
    build() {
      const b = new Builder(), r = rng(229), N = 13;
      for (let k = 0; k < N; k++) { const age = k / (N - 1); laceFrond(b, { k, r, len: 8 + (1 - age) * 1.6 + r() * 1.6, slope: 1.32 - age * 0.72 + (r() - 0.5) * 0.12, droop: 0.34 + age * 0.26 + r() * 0.12, color: 0x5a7a34, tip: 0x7f9c48 }); }
      return b.build();
    },
    material: { amp: 0.4, speed: 0.8, rough: 1, ...plantMaps('lady'), leafPale: [0.55, 0.62, 0.3], leafBack: [1.12, 1.1, 0.9] },
  },
  fern: {
    name: 'Fern', habitat: 'land', humidity: [60, 100], light: 0.3, size: 9,
    note: 'A low, spreading fern of the forest floor. Loves shade and damp air.',
    build() {
      const b = new Builder(), r = rng(7), N = 10;
      for (let k = 0; k < N; k++) laceFrond(b, { k, r, len: 6 + r() * 2.4, slope: 0.55 + r() * 0.55, droop: 0.4 + r() * 0.25, color: 0x3e5f2a, tip: 0x5f823c });
      return b.build();
    },
    material: { amp: 0.35, speed: 0.8, rough: 1, ...plantMaps('lady'), leafPale: [0.45, 0.55, 0.3], leafBack: [1.1, 1.08, 0.95] },
  },
  weed: {
    name: 'Creeping jenny', habitat: 'land|emergent', humidity: [50, 100], light: 0.4, size: 7,
    note: 'Trailing stems with pairs of small round leaves. Softens rock edges.',
    build() {
      const b = new Builder(), r = rng(233);
      for (let k = 0; k < 13; k++) runner(b, { az: k * GOLDEN + r(), len: 4 + r() * 3.5, lift: 0.35 + r() * 0.5, pairs: 8, leaf: 1.0, width: 0.95, outline: (t) => 0.5 * Math.pow(Math.sin(Math.PI * (0.1 + 0.88 * t)), 0.5), color: 0x486c22, tip: 0x7a9638, stem: 0x7a6a34, r });
      return b.size(0.66).build();
    },
    material: { amp: 0.15, speed: 0.8, rough: 0.8, ...plantMaps('small'), leafPale: [0.55, 0.66, 0.3], leafBack: [1.05, 1.05, 0.85] },
  },
  sago: {
    name: 'Sago palm', habitat: 'land', humidity: [40, 100], light: 0.6, size: 18,
    note: 'A young cycad (Cycas) with a short woolly trunk and a crown of stiff, glossy, feather-shaped fronds. Slow-growing; coasts and open forest of the Pacific and Asia.',
    build() {
      const b = new Builder(), r = rng(139), N = 13;
      tube(b, [V(0, 0, 0), V(0, 1, 0), V(0, 2.2, 0), V(0, 3.1, 0), V(0, 3.6, 0)], [1.15, 1.25, 1.1, 0.8, 0.3], { sides: 9, color: (t, k) => C((k + Math.round(t * 4)) % 2 ? 0x5a4426 : 0x3c2c18, 1), sway: () => 0 });
      for (let k = 0; k < 26; k++) { const a = k * GOLDEN, y = 0.4 + (k / 26) * 2.6; blade(b.organ({ x: 0, y, z: 0 }), { base: polar(a, y, 1.05 - y * 0.12), dir: polar(a, 0.9), len: 0.8, width: 0.4, droop: 0.2, segs: 1, color: 0x4a3820, tip: 0x7a6238 }); }
      b.organ(null);
      for (let k = 0; k < N; k++) {
        const age = k / (N - 1), g = 0.85 + r() * 0.25;
        frond(b, { base: polar(k * GOLDEN, 3.2, 0.2), az: k * GOLDEN + r() * 0.2, len: 10.5 + (1 - age) * 2 + r(), elev: 1.35 - age * 1.0, arch: 0.42 + age * 0.3, half: 2.7, pairs: 30, width: 0.3, stipe: 0.14, sweep: 0.55, hang: 0.02, outline: BLADE,
          shape: (t) => Math.pow(Math.sin(Math.PI * (0.14 + 0.8 * t)), 0.6), color: C(0x274a18, g), tip: C(0x4a7a26, g), rib: 0x6a6a2a, r0: 0.12, nu: 1, nv: 2, keel: 0, r });
      }
      return b.size(0.8).build();
    },
    material: { amp: 0.12, speed: 0.7, rough: 0.7 },
  },
  pothos: {
    name: 'Creeping fig', habitat: 'wall|land', humidity: [50, 100], light: 0.3, size: 7, wallTilt: 0.1,
    note: 'Ficus pumila: small heart-shaped leaves on wiry runners that creep flat over the background.',
    build() {
      const b = new Builder(), r = rng(3);
      for (let k = 0; k < 11; k++) {
        const az = k * GOLDEN + r() * 0.6, len = 4 + r() * 3.5;
        runner(b, { az, len, lift: 0.05 + r() * 0.08, hug: true, alt: true, pairs: 15, leaf: 0.78 + r() * 0.3, width: 0.92, n: 2, outline: () => 0.5, color: 0x2a4a1c, tip: 0x44672a, stem: 0x4a3620, r });
      }
      return b.build();
    },
    material: { amp: 0.06, speed: 0.7, rough: 0.75, wax: [0.42, 0.85, 0.3], ...plantMaps('fig'), leafPale: [0.5, 0.65, 0.32], leafBack: [1.1, 1.1, 0.95] },
  },
  // Climbers for the walls of the American and the European sets (26 Dec 2026: in photographs of real tanks small leaves clothe most of the
  // background; only the Asian ones had such a plant). Leaves 1.5 to 3 cm across, laid flat on the wall.
  marcgravia: {
    name: 'Shingle vine', habitat: 'wall|land', humidity: [65, 100], light: 0.25, size: 9, wallTilt: 0.05,
    note: 'Marcgravia: round leaves pressed flat to bark and rock, one over the next like roof shingles. New ones are copper red.',
    build() {
      const b = new Builder(), r = rng(19);
      for (let k = 0; k < 7; k++) {
        const len = 6 + r() * 4.5, g = 0.85 + r() * 0.3;
        runner(b, { az: k * GOLDEN + r() * 0.5, len, lift: 0.05, hug: true, alt: true, pairs: Math.round(len * 1.25), leaf: 1.5 + r() * 0.4, width: 0.95, n: 2, tilt: 0.28, outline: () => 0.5, color: C(0x1f4a24, g), tip: C(0x37692c, g), stem: 0x5a3a22, r });
      }
      return b.build();
    },
    material: { amp: 0.04, speed: 0.6, rough: 0.8, wax: [0.46, 0.85, 0.25], ...plantMaps('shingle'), leafPale: [0.42, 0.6, 0.3], leafBack: [1.5, 0.9, 0.8] },
  },
  ivy: {
    name: 'Ivy', habitat: 'wall|land', humidity: [45, 100], light: 0.25, size: 9, wallTilt: 0.1,
    note: 'Hedera helix: the evergreen climber of European woods, five-lobed leaves with pale veins on stems that cling with rootlets.',
    build() {
      const b = new Builder(), r = rng(29);
      for (let k = 0; k < 8; k++) {
        const len = 6 + r() * 5, g = 0.85 + r() * 0.3;
        runner(b, { az: k * GOLDEN + r() * 0.5, len, lift: 0.08, hug: true, alt: true, pairs: Math.round(len * 0.95), leaf: 2.1 + r() * 0.7, width: 1.05, n: 3, tilt: 0.45, outline: () => 0.5, color: C(0x173a1a, g), tip: C(0x2a5526, g), stem: 0x4a3a28, r });
      }
      return b.build();
    },
    material: { amp: 0.07, speed: 0.7, rough: 0.8, wax: [0.44, 0.85, 0.25], ...plantMaps('ivy'), leafPale: [0.5, 0.62, 0.42], leafBack: [1.3, 1.3, 1.1] },
  },
  bilberry: {
    name: 'Bilberry shrub', habitat: 'land', humidity: [45, 100], light: 0.45, size: 9,
    note: 'A low, twiggy shrub with small bright leaves; blue-black berries follow the flowers.',
    build() {
      const b = new Builder(), r = rng(239);
      const twig = (p0, d, len, rad, depth) => {
        const pts = [p0.clone()]; let p = p0.clone(); const dd = d.clone();
        for (let i = 0; i < 4; i++) { dd.add(V((r() - 0.5) * 0.5, 0.12, (r() - 0.5) * 0.5)).normalize(); p = p.clone().addScaledVector(dd, len / 4); pts.push(p); }
        b.organ(null); tube(b, pts, pts.map((_, i) => rad * (1 - i * 0.17)), { sides: 3, color: (t) => C(depth ? 0x5a6a28 : 0x4a3420).lerp(C(0x6a8a30), t * (0.3 + depth * 0.4)), sway: (t) => 0.1 + t * 0.35 });
        if (depth < 2) for (let k = 0; k < 3; k++) { const i = 1 + k; twig(pts[i], dd.clone().add(polar(r() * TAU, 0.2, 0.9)).normalize(), len * 0.6, rad * 0.6, depth + 1); }
        if (depth > 0) for (let i = 1; i <= 4; i++) {
          const a = r() * TAU, q = pts[i], g = 0.85 + r() * 0.3;
          b.organ(q); shapedLeaf(b, { base: q, dir: polar(a, 0.35 + r() * 0.4), len: 1.05 + r() * 0.4, width: 0.72, droop: 0.15, outline: LANCE, color: C(0x3a6a22, g), tip: C(0x6a9434, g), n: 2, across: 2, keel: 0.2, sway: (v) => 0.4 + 0.3 * v });
          if (depth === 2 && i === 3 && r() < 0.6) { b.scape(); const c = q.clone().add(V(0, -0.28, 0)); b.organ(q); b.add(new THREE.IcosahedronGeometry(0.2, 0), { p: [c.x, c.y, c.z], color: 0x2a3358, sway: 0.4 }); b.scape(false); }
        }
      };
      for (let k = 0; k < 6; k++) twig(polar(k * GOLDEN, 0, 0.35), polar(k * GOLDEN + r(), 1.5, 0.75).normalize(), 5 + r() * 2, 0.11, 0);
      b.organ(null);
      return b.build();
    },
    material: { amp: 0.25, speed: 0.9, ...plantMaps('small'), leafPale: [0.5, 0.62, 0.3], leafBack: [1.1, 1.1, 0.95] },
    // the berries: they swell, ripen and drop (sim/bloom.js; no flower head of its own)
    flower: { palettes: [[0x2a3358, 0x2a3358, 0x2a3358]], cycle: { budDays: 40, openDays: 60, fadeDays: 12, restDays: 120, season: 'any', minLight: 0.4, minHumidity: 0 }, after: 'berry' },
  },
  grass: {
    name: 'Grass tuft', habitat: 'land|emergent', humidity: [30, 100], light: 0.5, size: 7,
    note: 'Fine grass. Also grows at the water’s edge.',
    build() { const b = new Builder(); tuft(b, { n: 64, r: rng(241), spread: 0.75, len: [3.5, 8], width: [0.13, 0.2], lean: [0.12, 0.55], droop: [0.25, 0.9], color: 0x2f6420, tip: 0x86a848, dry: 0.12 }); return b.size(0.85).build(); },
    material: { amp: 0.6, speed: 1 },
  },
  tussock: {
    name: 'Bunchgrass', habitat: 'land', humidity: [20, 100], light: 0.8, size: 10,
    note: 'A dense, fountain-shaped tussock of fine golden-green blades (Festuca and Nassella type). Dry, windy, sunny highland slopes and stony ground.',
    build() { const b = new Builder(); tuft(b, { n: 120, r: rng(149), spread: 0.95, len: [6, 12.5], width: [0.12, 0.19], lean: [0.1, 0.75], droop: [0.35, 0.85], color: 0x6a6a2c, tip: 0xcdb27a, dry: 0.3, segs: 7 }); return b.build(); },
    material: { amp: 0.5, speed: 1.0 },
  },
  cattail: {
    name: 'Cattail', habitat: 'emergent', humidity: [40, 100], light: 0.6, size: 20,
    note: 'Wet feet: plant at the waterline. Its brown spikes ripen, turn to wool and blow away.',
    build() {
      const b = new Builder(), r = rng(251);
      tuft(b, { n: 26, r, spread: 1.1, len: [13, 21], width: [0.5, 0.7], lean: [0.04, 0.2], droop: [0.04, 0.3], color: 0x3a6428, tip: 0x7f9a4a, dry: 0.1, segs: 8, twist: 1.2 });
      b.scape();
      for (let k = 0; k < 5; k++) {
        const a = k * GOLDEN, p = polar(a, 0, 0.5), h = 15 + r() * 5, top = p.clone().add(polar(a, h, h * 0.05));
        b.organ(p); tube(b, [p, p.clone().lerp(top, 0.5), top], [0.13, 0.11, 0.09], { sides: 4, color: 0x6a7c3a, sway: (t) => t * t * 0.7 });
        tube(b, [0, 0.12, 0.5, 2.5, 2.9, 3].map((y) => top.clone().add(V(0, y, 0))), [0.09, 0.3, 0.36, 0.35, 0.24, 0.06], { sides: 7, color: (t) => C(0x4a2412).lerp(C(0x6a3a1c), t), sway: () => 0.7 });
        tube(b, [V(0, 3, 0), V(0, 4.8, 0)].map((q) => q.add(top)), [0.08, 0.03], { sides: 3, color: 0xa88a4c, sway: () => 0.75 });
      }
      b.scape(false).organ(null);
      return b.build();
    },
    material: { amp: 0.3, speed: 0.9 },
    flower: { palettes: [[0x5a2e16, 0x5a2e16, 0x5a2e16]], cycle: { budDays: 35, openDays: 110, fadeDays: 35, restDays: 120, season: 'any', minLight: 0.4, minHumidity: 0 }, after: 'seed' },
  },
  // ---- The rest of the procedural plants whose parts are canes, shoots or strips ------------------------------------------------------------
  bamboo: {
    name: 'Umbrella sedge', habitat: 'emergent', humidity: [40, 100], light: 0.6, size: 14,
    note: 'Wet feet: plant at the waterline.',
    build() {
      const b = new Builder(), r = rng(5);
      for (let k = 0; k < 9; k++) {
        const a = k * GOLDEN, base = polar(a, 0, 0.35 + r() * 0.8), h = 8 + r() * 7, top = base.clone().add(polar(a + r(), h, h * (0.05 + r() * 0.12))), g = 0.85 + r() * 0.3;
        b.organ(base);
        tube(b, [base, base.clone().lerp(top, 0.5).add(polar(a, 0, -0.2)), top], [0.13, 0.1, 0.08], { sides: 3, color: (t) => C(0x4f7a30, g).lerp(C(0x6d9a40, g), t), sway: (t) => t * t * 0.6 });
        const n = 15;
        for (let q = 0; q < n; q++) blade(b, { base: top.clone().add(V(0, (q % 3) * 0.06, 0)), dir: polar((q / n) * TAU + r() * 0.25, 0.25 + (q % 3) * 0.22), len: 3 + r() * 1.3, width: 0.34, droop: 0.4 + r() * 0.25, segs: 6, color: C(0x5a8a34, g), tip: C(0x9abb58, g) });
        for (let q = 0; q < 6; q++) blade(b, { base: top, dir: polar(q * 1.05 + 0.4, 1.1), len: 1.1, width: 0.1, droop: 0.1, segs: 2, color: 0x9a9a4a, tip: 0xb09a58 });   // the small brown spikelets
      }
      b.organ(null);
      return b.size(0.8).build();
    },
    material: { amp: 0.4, speed: 0.9 },
  },
  vallisneria: {
    name: 'Vallisneria', habitat: 'aquatic', light: 0.4, nutrients: 1, size: 18,
    note: 'Tall ribbon grass. Needs water at least 6 cm deep.',
    build() {
      // Ribbon grass: leaves of very different length, blunt-tipped, gently twisted and arching, each with its own green.
      const b = new Builder(), r = rng(13);
      const strip = (t) => 0.5 * Math.min(1, 0.45 + t * 4) * Math.pow(Math.max(0, 1 - Math.pow(t, 5)), 0.6);
      for (let k = 0; k < 30; k++) {
        const a = r() * TAU, h = 6 + Math.pow(r(), 1.4) * 20, g = 0.75 + r() * 0.35, lean = 0.01 + r() * 0.05;
        sheet(b, { base: polar(a, 0, Math.sqrt(r()) * 1.7), dir: polar(r() * TAU, 1, lean), len: h, width: (0.42 + r() * 0.3) * (0.7 + h / 40), outline: strip, nu: 2, nv: 10, curl: (r() - 0.5) * 0.16, keel: 0.12, twist: (r() - 0.5) * 3.2, wave: [0.12, 4, r() * 6],
          color: ramp(C(0x2c6a24, g).lerp(C(0x3d7a2a), r() * 0.5), C(0x6aa83a, 0.85 + r() * 0.25)) });
      }
      return b.build();
    },
    material: { amp: 0.4, underwaterAmp: 2.6, speed: 0.9, veins: { kind: 'parallel', n: 2, rib: 0.06, cross: 30, k: 1 } },
  },
  heliconia: {
    name: 'Lobster-claw', habitat: 'land', humidity: [60, 100], light: 0.5, size: 22,
    note: 'Heliconia rostrata: banana-like paddle leaves and hanging chains of boat-shaped red bracts tipped yellow and green. Rainforest margins and clearings; needs warm, humid air.',
    build() {
      const b = new Builder(), r = rng(103);
      const paddle = (t) => 0.5 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.03 + t * 0.97)), 0.55) * (1 - 0.15 * t), bract = (t) => 0.5 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.05 + t * 0.95)), 0.8) * (1 - 0.1 * t);
      [[0.5, 13], [2.6, 11], [4.5, 14], [1.6, 8], [3.6, 6]].forEach(([az, h], k) => cane(b, { base: polar(az, 0, 0.9), az, h, arch: 0.14, leaves: 4 - (k > 2), bare: 0.5, len: 8 + h * 0.12, width: 3 + r() * 0.5, r0: 0.24, rise: 1.25, droop: 0.4, outline: paddle,
        color: 0x2c5a20, tip: 0x5a8a30, fresh: 0x9ab440, rib: 0xb8c868, stem: 0x7a8a3a, sheathed: 0x8a7a3e, n: 10, wave: 0.1, r }));
      // One inflorescence: a zig-zag chain of boat-shaped bracts hanging from an arching stalk. It comes, hangs and withers with the bloom.
      b.scape().organ(V(0.3, 0, 0.2));
      const st = [V(0.3, 0, 0.2), V(0.5, 8, 0.3), V(1.1, 13, 0.6), V(2.3, 15, 1.2), V(3.4, 13.8, 1.8), V(3.8, 11, 2), V(3.8, 6, 2)];
      tube(b, st, [0.16, 0.14, 0.12, 0.11, 0.1, 0.09, 0.05], { sides: 4, color: (t) => C(0x7a8a3a).lerp(C(0xc02a3a), clamp((t - 0.35) * 3, 0, 1)), sway: (t) => t * t });
      for (let k = 0; k < 9; k++) {
        const f = k / 8, side = k % 2 ? 1 : -1, y = 12.2 - k * 0.78;
        for (const s of [-1, 1]) sheet(b, { base: V(3.72, y, 1.98), dir: V(side * 0.95, -0.12, side * -0.35), face: V(s * 0.35 * side, 0.3, s), len: 2.5 - f * 1.1, width: 1.25 - f * 0.45, outline: bract, nu: 2, nv: 5, cup: 0.35, droop: -0.12,
          color: (u, t) => C(0xc81e34).lerp(C(0xe8b030), clamp((t - 0.6) * 3.4, 0, 1)).lerp(C(0x5a8a30), clamp((t - 0.86) * 7, 0, 1)), sway: () => 1, leaf: false });
      }
      b.scape(false).organ(null);
      return b.build();
    },
    material: { amp: 0.25, speed: 0.8, rough: 0.78, wax: WAX, ...plantMaps('ginger'), leafPale: [0.6, 0.7, 0.32], leafBack: [1.1, 1.12, 0.95] },
    flower: { palettes: [[0xc81e34, 0xe8b030, 0x5a8a30]], cycle: { budDays: 30, openDays: 90, fadeDays: 20, restDays: 90, season: 'any', minLight: 0.4, minHumidity: 50 }, after: null },
  },
  crowfoot: {
    name: 'Water crowfoot', habitat: 'aquatic', light: 0.5, nutrients: 0.6, size: 12,
    note: 'Ranunculus aquatilis: long stems of finely divided, thread-like leaves under the water and small rounded floating leaves with white, yellow-centred flowers at the surface. Clean, cool streams and ponds of Europe.',
    build() {
      const b = new Builder(), r = rng(157), lobe = (t) => 0.5 * Math.min(1, 0.25 + t * 1.6) * Math.pow(Math.max(0, 1 - Math.pow(t, 6)), 0.6), petal = (t) => 0.5 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.8)), 0.7);
      for (let s = 0; s < 6; s++) {
        const a0 = s * GOLDEN + r(), base = polar(a0, 0, r() * 0.8), H = 9 + r() * 4, lean = V((r() - 0.5) * 3, 0, (r() - 0.5) * 3);
        const at = (t) => V(base.x + lean.x * t, H * t, base.z + lean.z * t + Math.sin(t * 4 + s) * 0.4 * t), top = at(1);
        b.organ(base);
        tube(b, [0, 0.25, 0.5, 0.75, 1].map(at), [0.07, 0.065, 0.055, 0.05, 0.04], { sides: 3, color: 0x7a8a4a });
        // Whorls of thread-like leaves: each leaf forks into hairs that end in a tuft.
        for (let k = 1; k < 9; k++) {
          const t = k / 9, p = at(t), g = 0.8 + r() * 0.3;
          for (let f = 0; f < 3; f++) for (let h = 0; h < 5; h++) {
            const ha = a0 + k * 1.3 + f * 2.1 + (h - 2) * 0.3, tip = p.clone().add(polar(ha, 0.5 + r() * 0.7 - t * 0.2, 1.4 + r() * 0.9));
            b.ribbon([p, p.clone().lerp(tip, 0.55).add(V(0, 0.15, 0)), tip], [0.06, 0.05, 0.02], V(-Math.sin(ha), 0, Math.cos(ha)), { color: C(0x4a7a24, g), sway: (v) => t * 0.7 + 0.3 * v });
          }
        }
        // Floating leaves: a fan of three to five lobes.
        for (let k = 0; k < 4; k++) {
          const a = k * 1.6 + r(), q = top.clone().add(polar(a, 0.05, 0.55 + r() * 0.8));
          b.ribbon([at(0.93), q], [0.05, 0.04], V(0, 0, 1), { color: 0x6a8a3a, sway: () => 0.95 });
          for (let f = -2; f <= 2; f++) sheet(b, { base: q, dir: polar(a + f * 0.62, 0.02), len: 0.72, width: 0.42, outline: lobe, nu: 1, nv: 2, color: ramp(0x5a9e3c, 0x79b04a), sway: () => 1 });
        }
        if (s < 5) {
          b.organ(null).scape().organ(top);
          const c = top.clone().add(V(0.2, 0.9, 0.1));
          tube(b, [top, c], [0.04, 0.035], { sides: 3, color: 0x7a9a4a, sway: () => 1 });
          for (let k = 0; k < 5; k++) sheet(b, { base: c, dir: polar(k * TAU / 5 + s, 0.3), len: 0.62, width: 0.6, outline: petal, nu: 2, nv: 3, cup: 0.25, leaf: false, color: (u, t) => C(0xe8c838).lerp(C(0xf6f6f8), clamp(t * 4, 0, 1)), sway: () => 1 });
          b.add(new THREE.IcosahedronGeometry(0.13, 0), { p: [c.x, c.y + 0.07, c.z], color: 0xd8c030, sway: 1 });
          b.scape(false).organ(null);
        }
      }
      b.organ(null);
      return b.build();
    },
    material: { amp: 0.3, underwaterAmp: 1.1, speed: 0.8 },
    flower: { palettes: [[0xf6f6f8, 0xe8c838, 0xd8c030]], cycle: { budDays: 20, openDays: 60, fadeDays: 15, restDays: 60, season: 'any', minLight: 0.4, minHumidity: 0 }, after: 'seed' },
  },
  miscanthus: {
    name: 'Silvergrass', habitat: 'land|emergent', humidity: [30, 100], light: 0.7, size: 16,
    note: 'Miscanthus sinensis: a tall clump of arching, white-midribbed blades with silver plumes. Sunny stream banks and slopes of China, Taiwan and Japan.',
    build() {
      const b = new Builder(), r = rng(97);
      tuft(b, { n: 54, r, spread: 1.1, len: [11, 19], width: [0.42, 0.62], lean: [0.08, 0.5], droop: [0.35, 0.8], color: 0x4a6a28, tip: 0xa8a25a, dry: 0.2, segs: 8, twist: 1.4 });
      // Plumes: a thin stem and a one-sided fan of silver, feathery racemes that hang with their own weight.
      b.scape();
      for (let k = 0; k < 6; k++) {
        const a = k * GOLDEN, p = polar(a, 0, 0.5), h = 17 + r() * 4, top = p.clone().add(polar(a, h, h * 0.13)), mid = p.clone().lerp(top, 0.5).add(polar(a, 0, -0.5));
        b.organ(p); tube(b, [p, mid, top], [0.08, 0.06, 0.04], { sides: 3, color: 0x9a9a58, sway: (t) => t * t });
        for (let q = 0; q < 13; q++) {
          const y = q / 13, qa = a + (q % 2 ? 1 : -1) * (0.3 + r() * 1.0), q0 = top.clone().add(V(0, y * 1.4 - 0.7, 0));
          blade(b, { base: q0, dir: polar(qa, 1.5 - y * 0.2, 0.75), len: 2.6 + r() * 1.3, width: 0.22, droop: 0.45, segs: 4, keel: 0.5, color: C(0xb0a488, 0.85 + r() * 0.25), tip: 0xd8d2c0 });
        }
      }
      b.scape(false).organ(null);
      return b.build();
    },
    material: { amp: 0.5, speed: 0.9, veins: { kind: 'parallel', n: 2, rib: 0.12, k: 0.8 } },
    flower: { palettes: [[0xc9c0a4, 0xc9c0a4, 0xc9c0a4]], cycle: { budDays: 30, openDays: 90, fadeDays: 40, restDays: 120, season: 'any', minLight: 0.5, minHumidity: 0 }, after: 'seed' },
  },
  rotala: {
    name: 'Rotala (stem plant)', habitat: 'aquatic', light: 0.55, nutrients: 1.4, size: 14,
    note: 'Rotala rotundifolia: a bunch of fast stems with small paired round leaves, the tips blushing pink in strong light. Trim and replant the tops.',
    build() {
      // Stems rising and bending a little, with pairs of small round leaves at every node, crossed at right angles, green below, rose at the tips.
      const b = new Builder(), r = rng(59), round = (t) => 0.5 * Math.pow(Math.sin(Math.PI * (0.06 + 0.9 * t)), 0.6);
      for (let k = 0; k < 10; k++) {
        const base = polar(k * GOLDEN, 0, 0.3 + r() * 1.1), h = 8 + r() * 7.5, bd = r() * TAU, bend = 0.6 + r() * 1.6, nodes = Math.round(h / 0.62), pts = [];
        for (let i = 0; i <= nodes; i++) { const t = i / nodes; pts.push(base.clone().add(polar(bd, h * t, bend * t * t))); }
        b.organ(base);
        tube(b, pts.filter((_, i) => i % 3 === 0 || i === nodes), pts.filter((_, i) => i % 3 === 0 || i === nodes).map(() => 0.05), { sides: 3, color: (t) => C(0x6a5a2e).lerp(C(0xb05a6a), t * t), sway: (t) => t });
        for (let i = 1; i <= nodes; i++) {
          const t = i / nodes, ll = (0.62 + 0.3 * Math.sin(Math.PI * t)) * (t > 0.92 ? 0.7 : 1), a = i * Math.PI / 2 + r() * 0.3;
          const c0 = C(0x3f8a2e).lerp(C(0xc96a70), Math.max(0, t - 0.6) * 1.9), c1 = C(0x6aa63e).lerp(C(0xdc8a88), Math.max(0, t - 0.45) * 1.8);
          for (const sd of [0, Math.PI]) sheet(b, { base: pts[i], dir: polar(a + sd, 0.15 + t * t * 1.2), len: ll, width: ll * 0.85, outline: round, nu: 2, nv: 2, droop: 0.2, keel: 0.12, color: ramp(c0, c1), sway: () => t });
        }
      }
      b.organ(null);
      return b.size(0.85).build();
    },
    material: { amp: 0.3, underwaterAmp: 1.6, speed: 0.8 },
  },
  monstera: {
    name: 'Monstera vine', habitat: 'wall|land', humidity: [60, 100], light: 0.35, size: 10, wallTilt: 0.4,
    note: 'Monstera adansonii: a climbing aroid with big broad leaves; reed frogs sit on them. Climbs the background.',
    build() {
      // A climbing stem with big ovate leaves on stalks; the windows either side of the midrib are cut by the leaf map (leafpaint.py).
      const b = new Builder(), r = rng(47);
      const ovate = (t) => 0.5 * Math.min(1, 0.5 + t * 3.2) * Math.pow(Math.max(0, 1 - Math.pow(t, 1.9)), 0.85);
      const stem = [0, 2, 4, 6, 8, 10].map((y, i) => V(Math.sin(i * 1.7) * 0.25, y, Math.cos(i * 2.1) * 0.2));
      tube(b, stem, [0.2, 0.18, 0.17, 0.15, 0.12, 0.08], { sides: 5, color: ramp1(0x4a4a26, 0x5a7a30), sway: (t) => t * 0.2 });
      for (let k = 0; k < 7; k++) { const y = 0.8 + k * 1.3, a = r() * TAU; b.ribbon([V(0, y, 0), polar(a, y - 0.7, 0.6), polar(a + 0.3, y - 2, 0.75)], [0.07, 0.06, 0.03], V(-Math.sin(a), 0, Math.cos(a)), { color: 0x5a4428, sway: () => 0 }); }   // aerial roots
      for (let k = 0; k < 9; k++) {
        const y = 0.5 + k * 1.16, a = k * 2.4 + r() * 0.5, out = polar(a, 0.35).normalize(), q = V(0, y, 0), at = q.clone().addScaledVector(out, 1.1 + r() * 0.8), g = 0.85 + r() * 0.3;
        tube(b, [q, q.clone().lerp(at, 0.5).add(V(0, 0.18, 0)), at], [0.08, 0.065, 0.06], { sides: 3, color: 0x4a7030, sway: (t) => t * 0.25 });
        shapedLeaf(b, { base: at, dir: polar(a + (r() - 0.5) * 0.5, 0.05 - r() * 0.25), len: 3.8 + r() * 1.4, width: 3.2 + r() * 0.5, droop: 0.25, outline: ovate, color: C(0x235a1e, g), tip: C(0x3a7a2a, g), rib: 0x6a9a48, n: 9, cup: 0.12, keel: 0.1, wave: [0.1, 2, r() * 6], sway: (v) => 0.25 + 0.75 * v });
      }
      return b.build();
    },
    material: { amp: 0.25, speed: 0.6, rough: 0.72, wax: WAX, ...plantMaps('monstera'), leafPale: [0.55, 0.7, 0.36], leafBack: [1.15, 1.2, 1.0] },
  },
  pandanus: {
    name: 'Screw pine', habitat: 'land', humidity: [50, 100], light: 0.6, size: 20,
    note: 'Pandanus (Madagascar screw pine): a spiral of long, stiff, saw-edged blades on a short trunk held up by prop roots. Coasts, river banks and humid forest; likes sun and warmth.',
    build() {
      const b = new Builder(), r = rng(127);
      tube(b, [V(0, 1.8, 0), V(0.1, 3.4, 0), V(0, 5, 0.1), V(0, 6.6, 0)], [0.42, 0.46, 0.4, 0.3], { sides: 7, color: (t, k) => C(k % 2 ? 0x7a6844 : 0x5e4e30, 0.9 + 0.2 * Math.sin(t * 40)), sway: () => 0 });
      for (let k = 0; k < 8; k++) { const a = k * 0.785 + r() * 0.4; tube(b, [polar(a, 3 + r() * 1.4, 0.3), polar(a, 1.9, 1.1), polar(a, -0.1, 1.9 + r() * 0.5)], [0.14, 0.13, 0.1], { sides: 4, color: 0x8a7a5a, sway: () => 0 }); }
      const strap = (t) => 0.5 * Math.min(1, 0.8 + t) * Math.pow(Math.max(0, 1 - Math.pow(t, 1.7)), 0.8);
      for (let k = 0; k < 38; k++) {
        const age = k / 37, a = k * 2.2, g = 0.85 + r() * 0.3;                 // a screw: each leaf a third of a turn and a little more
        sheet(b, { base: polar(a, 6.7 - age * 1.7, 0.25), dir: polar(a, 1.6 - age * 1.35), len: 8 + 3 * Math.sin(Math.PI * (0.25 + 0.6 * age)) + r() * 1.5, width: 0.8 + r() * 0.15, outline: strap, nu: 2, nv: 9, keel: 0.45, droop: 0.25 + age * 0.55, twist: (r() - 0.5) * 0.5, color: ramp(C(0x3a5a26, g), C(0x7a9450, g)) });
      }
      return b.size(0.92).build();
    },
    material: { amp: 0.2, speed: 0.8, veins: { kind: 'parallel', n: 3, rib: 0.05, k: 0.7 } },
  },
};

// The light that gets into a plant: how much leaf stands between a place in it and the sky (straight up and four slanting ways, through a
// coarse grid of its leaf area), multiplied into its vertex colours once, when it is built. Its heart is dark and its rim bright without
// a shadow lookup or ambient occlusion per frame (thin leaves turn both into noise).
export function shadeInside(geo, strength = 1) {
  const pa = geo.attributes.position.array, col = geo.attributes.color.array, n = pa.length / 3, G = 14;
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox, s = Math.max(max.x - min.x, max.y - min.y, max.z - min.z) / G || 1, D = new Float32Array(G * G * G), T = new Float32Array(G * G * G).fill(1);
  const cell = (v, m) => Math.min(G - 1, Math.max(0, Math.floor((v - m) / s))), at = (x, y, z) => (y * G + z) * G + x;
  for (let i = 0; i + 8 < pa.length; i += 9) {
    const ax = pa[i + 3] - pa[i], ay = pa[i + 4] - pa[i + 1], az = pa[i + 5] - pa[i + 2], bx = pa[i + 6] - pa[i], by = pa[i + 7] - pa[i + 1], bz = pa[i + 8] - pa[i + 2];
    const area = 0.5 * Math.hypot(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx);
    D[at(cell((pa[i] + pa[i + 3] + pa[i + 6]) / 3, min.x), cell((pa[i + 1] + pa[i + 4] + pa[i + 7]) / 3, min.y), cell((pa[i + 2] + pa[i + 5] + pa[i + 8]) / 3, min.z))] += area / (s * s);
  }
  const ways = [[0, 1, 0], [0.8, 0.6, 0], [-0.8, 0.6, 0], [0, 0.6, 0.8], [0, 0.6, -0.8]];
  for (let y = 0; y < G; y++) for (let z = 0; z < G; z++) for (let x = 0; x < G; x++) {
    let sum = 0;
    for (const [dx, dy, dz] of ways) {
      let d = 0;
      for (let k = 1; k < 12; k++) { const X = Math.round(x + dx * k), Y = Math.round(y + dy * k), Z = Math.round(z + dz * k); if (X < 0 || Z < 0 || X >= G || Y >= G || Z >= G) break; d += D[at(X, Y, Z)]; }
      sum += Math.exp(-0.38 * d);
    }
    T[at(x, y, z)] = sum / 5;
  }
  for (let i = 0; i < n; i++) {
    const g = [0, 1, 2].map((k) => Math.min(G - 1.001, Math.max(0, (pa[i * 3 + k] - [min.x, min.y, min.z][k]) / s - 0.5))), b = g.map(Math.floor), f = g.map((v, k) => v - b[k]);
    let t = 0;
    for (let c = 0; c < 8; c++) { const o = [c & 1, (c >> 1) & 1, c >> 2]; t += T[at(b[0] + o[0], b[1] + o[1], b[2] + o[2])] * (o[0] ? f[0] : 1 - f[0]) * (o[1] ? f[1] : 1 - f[1]) * (o[2] ? f[2] : 1 - f[2]); }
    const k = 1 + (0.38 + 0.74 * t - 1) * strength;
    col[i * 3] *= k; col[i * 3 + 1] *= k; col[i * 3 + 2] *= k;
  }
  return geo;
}

// The scanned hibiscus is a bunch of flowers on three leaves: out of bloom it had next to nothing. Its shrub: woody branches with toothed oval leaves (cm).
export function hibiscusLeaves() {
  const b = new Builder(), r = rng(263), oval = (t) => 0.5 * Math.min(1, 0.45 + t * 2.4) * Math.pow(Math.max(0, 1 - Math.pow(t, 2)), 0.8) * (1 + 0.08 * Math.sin(t * 40));
  for (let k = 0; k < 8; k++) {
    const a = k * GOLDEN, h = 5.5 + r() * 4.5, out = 0.4 + r() * 0.4, at = (t) => polar(a, h * t * (1 - 0.15 * t), h * out * t * (0.55 + 0.45 * t));
    tube(b, [0, 0.33, 0.66, 1].map(at), [0.24, 0.18, 0.13, 0.07], { sides: 4, color: 0x8a6a40, sway: (t) => t * 0.3 });
    for (let i = 0; i < 7; i++) {
      const t = 0.3 + 0.115 * i, q = at(t), da = a + i * GOLDEN, st = q.clone().add(polar(da, 0.25, 0.7)), g = 0.8 + r() * 0.35;
      tube(b, [q, st], [0.05, 0.04], { sides: 3, color: 0x9ab070, sway: () => t * 0.3 });
      shapedLeaf(b, { base: st, dir: polar(da, 0.1 + r() * 0.4), len: 3.2 + r() * 1.3, width: 2.3 + r() * 0.4, droop: 0.3, outline: oval, color: C(0xe8f4c8, 1.5 * g), tip: C(0xffffff, 1.9 * g), rib: 0xffffc0, n: 6, cup: 0.1, keel: 0.15, wave: [0.12, 3, r() * 6], sway: (v) => t * 0.3 + 0.6 * v });
    }
  }
  return shadeInside(b.build());
}

// Neighbouring triangles share their corners: the builders write three to a triangle, and the card works out a leaf's life once per corner
// (a rebuilt fern: 24 000 corners before, 7 000 after). Corners are one when everything they carry is.
export function weld(geo) {
  if (geo.index) return geo;
  const names = Object.keys(geo.attributes), A = names.map((k) => geo.attributes[k]), n = A[0].count, S = A.map((a) => a.itemSize), W = S.reduce((x, y) => x + y, 0);
  const q = new Int32Array(n * W); let o = 0;
  A.forEach((a, j) => { const f = names[j] === 'organ' ? 1 : 0; for (let i = 0; i < n; i++) for (let c = 0; c < S[j]; c++) q[i * W + o + c] = Math.round(a.array[i * S[j] + c] * (f && c === 3 ? 1 : names[j] === 'normal' ? 200 : 2000)); o += S[j]; });
  let size = 1; while (size < n * 2) size *= 2;
  const table = new Int32Array(size).fill(-1), first = [], index = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let h = 2166136261; for (let c = 0; c < W; c++) h = Math.imul(h ^ q[i * W + c], 16777619); h = (h ^ (h >>> 15)) & (size - 1);
    for (;;) {
      const v = table[h];
      if (v < 0) { table[h] = first.length; index[i] = first.length; first.push(i); break; }
      let same = true; for (let c = 0; c < W && same; c++) same = q[first[v] * W + c] === q[i * W + c];
      if (same) { index[i] = v; break; }
      h = (h + 1) & (size - 1);
    }
  }
  const out = new THREE.BufferGeometry();
  names.forEach((k, j) => { const arr = new Float32Array(first.length * S[j]); first.forEach((i, v) => { for (let c = 0; c < S[j]; c++) arr[v * S[j] + c] = A[j].array[i * S[j] + c]; }); out.setAttribute(k, new THREE.BufferAttribute(arr, S[j])); });
  out.setIndex(new THREE.BufferAttribute(first.length < 65536 ? new Uint16Array(index) : index, 1)); out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}

// One frond as a single arching sheet, its pinnae cut out of the map: a keel along the rachis, the sides hanging a little.
function laceFrond(b, { k, r, len, slope, droop, color, tip }) {
  const a = k * GOLDEN + r() * 0.35, g = 0.85 + r() * 0.3;
  shapedLeaf(b, { base: polar(a, 0, 0.25), dir: polar(a, Math.sin(slope), Math.cos(slope)), len, width: len * 0.64 * (0.92 + r() * 0.16), droop, outline: () => 0.5, color: C(color, g), tip: C(tip, g), n: 9, across: 4, cup: -0.1, keel: 0.1, wave: [0.05, 3, r() * 6], twist: (r() - 0.5) * 0.35 });
}

// A tuft of blades; some of them (`dry`) already straw at the tip. [min, max] ranges.
export function tuft(b, { n, r, spread, len, width, lean, droop, color, tip, dry = 0, segs = 6, twist = 0.5 }) {
  const R = ([a, c]) => a + (c - a) * r();
  for (let k = 0; k < n; k++) {
    const a = r() * TAU, d = Math.sqrt(r()), g = 0.8 + r() * 0.4, straw = r() < dry;
    blade(b, { base: polar(a, 0, d * spread), dir: polar(a + (r() - 0.5) * 1.2, 1, R(lean) * (0.5 + d * 0.7)), len: R(len), width: R(width), droop: R(droop), segs, color: C(color, g), tip: straw ? C(0xb8a060, g) : C(tip, g), twist: (r() - 0.5) * twist });
  }
}

// A creeping stem over the ground (or, on a wall, over the wall: +Y is the surface's normal) with leaves in pairs that turn their faces up.
export function runner(b, { az, len, lift, hug = false, pairs, leaf, width, outline, color, tip, stem, alt = false, n = 3, tilt = 0, r }) {
  const N = 7, pts = []; let a = az, p = polar(az, 0.08, 0.15);
  for (let i = 0; i <= N; i++) { pts.push(p.clone()); a += (r() - 0.5) * 0.6; const t = i / N; p = p.clone().add(polar(a, 0, len / N)); p.y = hug ? 0.22 + r() * 0.16 : 0.1 + lift * len * 0.32 * Math.sin(Math.PI * (0.08 + 0.85 * t)) + 0.05 * r(); }
  tube(b, pts, pts.map((_, i) => 0.05 * (1 - 0.6 * i / N)), { sides: 3, color: stem, sway: (t) => t * 0.4 });
  for (let k = 0; k < pairs; k++) {
    const f = (k + 0.6) / pairs, x = f * N, i = Math.min(N - 1, Math.floor(x)), q = pts[i].clone().lerp(pts[i + 1], x - i), T = pts[i + 1].clone().sub(pts[i]).normalize(), S = new THREE.Vector3().crossVectors(V(0, 1, 0), T).normalize();
    for (const s of alt ? [k % 2 ? -1 : 1] : [-1, 1]) {
      const g = (tilt ? 0.6 : 0.85) + r() * (tilt ? 0.7 : 0.3), l = leaf * (1 - 0.45 * f) * (0.85 + r() * 0.3);
      b.organ(q); shapedLeaf(b, { base: q.clone().add(V(0, 0.03 + r() * 0.08, 0)), dir: S.clone().multiplyScalar(s).addScaledVector(T, alt ? r() * 1.5 - 0.15 : 0.35 + r() * 0.3).add(V(0, hug ? 0.12 + r() * 0.15 + tilt * (0.3 + r()) : 0.3 + r() * 0.3, 0)), len: l, width: l * width, droop: 0.12, outline, color: C(color, tilt ? g * 0.6 : g), tip: C(tip, g), n, across: 2, cup: 0.1, keel: 0.1, sway: (v) => f * 0.4 + v * 0.4 });
    }
  }
  b.organ(null);
}
