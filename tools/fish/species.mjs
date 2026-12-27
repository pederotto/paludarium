// The seven small fish the game builds itself, and the pygmy sunfish: shape and colour as numbers. Lengths are fractions of the standard length
// (snout to the end of the backbone), measured on photographs of living fish in Wikimedia Commons (named per species; no picture was
// copied, only measured); scale and plate counts from FishBase or the family's usual numbers (marked est). s runs 0 at the snout … 1 at the end of the
// backbone; th is the place round the body, 0 the ridge of the back … 1 the belly's midline; v = cos(th * pi).
import { hex, mix, dots, noise } from './paint.mjs';
import { clamp01, sm, TAIL, DORSAL, PECTORAL, BELLY } from './shape.mjs';

const line = (pts) => (x) => { if (x <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (x < pts[i][0]) { const t = (x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]); return pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t * t * (3 - 2 * t); } return pts[pts.length - 1][1]; };
const lin = (h) => hex(h).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
const iris = (inner, outer, limb, pupil = 0.52) => ({ inner: lin(inner), outer: lin(outer), limb: lin(limb), rim: [0.004, 0.004, 0.005], pupil: [pupil, pupil], cap: 0.86 });

// ---- tetras: a forked tail, a short dorsal over the middle, a long low anal fin, a tiny adipose fin
const tetraFins = (o = {}) => {
  const look = { color: 0xc3cbc6, rayColor: 0x59605c, membrane: 0.1, ray: 0.5, notch: 0.02, ...(o.look ?? {}) };
  return [
    { name: 'tail', kind: 'tail', id: TAIL, rays: 19, fine: 1.4, len: [[0, 0.2], [0.05, 0.27], [0.12, 0.27], [0.3, 0.19], [0.5, 0.125], [0.7, 0.19], [0.88, 0.285], [0.95, 0.285], [1, 0.21]], ang: [[0, 40], [0.5, 0], [1, -40]], bend: 0.16, look: { ...look, lead: 2 }, paint: o.tail },
    { name: 'dorsal', kind: 'median', id: DORSAL, side: 1, s0: o.d0 ?? 0.5, s1: o.d1 ?? 0.655, rays: 11, len: [[0, 0.15], [0.12, 0.25], [0.4, 0.21], [0.75, 0.14], [1, 0.08]], ang: [[0, 34], [1, 56]], look, paint: o.dorsal },
    { name: 'anal', kind: 'median', id: BELLY, side: -1, s0: 0.62, s1: 0.88, rays: 20, fine: 1.2, len: [[0, 0.11], [0.1, 0.175], [0.3, 0.135], [0.6, 0.095], [1, 0.05]], ang: [[0, 42], [1, 62]], look, paint: o.anal },
    { name: 'adipose', as: 'dorsal', kind: 'median', id: DORSAL, side: 1, s0: 0.862, s1: 0.885, rays: 4, fine: 0.4, len: [[0, 0.035], [0.5, 0.045], [1, 0.03]], ang: [[0, 58], [1, 70]], look },
    { name: 'pectoral', kind: 'pair', id: PECTORAL, s: 0.275, th: 0.68, dir: [0.5, -0.06, -1], rays: 12, base: 0.034, tilt: -18, len: [[0, 0.13], [0.2, 0.18], [0.6, 0.15], [1, 0.08]], ang: [[0, 18], [1, -14]], cup: 0.12, look: { ...look, membrane: 0.06, ray: 0.3 } },
    { name: 'pelvic', kind: 'pair', id: BELLY, s: 0.485, th: 0.9, dir: [0.28, -0.42, -1], rays: 8, base: 0.028, tilt: -50, len: [[0, 0.13], [0.2, 0.15], [1, 0.07]], ang: [[0, 6], [1, -30]], look, paint: o.pelvic },
  ];
};

// Neon and cardinal. The stripe is not pigment but guanine platelets in the skin that mirror one colour: blue seen from the side, greener from
// ahead, dark from behind; it sits on single scales, so its lower edge breaks up into them.
const paracheirodon = (o) => {
  const mid = line([[0.06, 0.3], [0.25, 0.4], [0.6, 0.42], [0.92, 0.5]]), half = line([[0.05, 0.1], [0.14, 0.22], [0.5, 0.23], [0.8, 0.2], [0.93, 0.03]]);
  const back = hex(0x4c4a2c), olive = hex(0x7d7a50), pale = hex(0xcfd3c6), belly = hex(0xe8e6da), dark = hex(0x2c2b22), red = hex(o.red), blue = hex(0x1f8dff), aqua = hex(0x35d8f0), violet = hex(0x3a55f5);
  return {
    sl: o.sl, tailLen: 0.215, nose: 0.05, egg: 0.03,
    top: [[0, 0.004], [0.04, 0.036], [0.1, 0.07], [0.25, 0.108 * o.deep], [0.45, 0.146 * o.deep], [0.6, 0.128 * o.deep], [0.8, 0.074], [0.92, 0.05], [1, 0.05]],
    bot: [[0, -0.012], [0.04, -0.042], [0.1, -0.072], [0.25, -0.118 * o.deep], [0.42, -0.14 * o.deep], [0.62, -0.128 * o.deep], [0.8, -0.078], [0.92, -0.052], [1, -0.05]],
    wid: [[0, 0.012], [0.05, 0.034], [0.12, 0.054], [0.28, 0.07], [0.45, 0.073], [0.65, 0.058], [0.85, 0.032], [1, 0.016]],
    gill: 0.255, scales: { n: 33, rows: 11 }, eyes: [{ s: 0.098, th: 0.41, r: 0.046, sink: 0.62, ring: 0xc9d6da, look: iris(0xb9d4e0, 0x7fb4cc, 0x35505c, 0.6) }], nostril: [0.045, 0.5],
    mouth: { v: 0.08, len: 0.052, drop: 0.5 }, head: { lipColor: 0x8a7a66 },
    fins: tetraFins({ tail: ({ a, b }) => ({ c: mix(hex(0xc3cbc6), red, (1 - sm(0.0, 0.32, b)) * 0.85), rayC: mix(hex(0x59605c), red, (1 - sm(0.0, 0.4, b)) * 0.8), membrane: 0.09 + 0.3 * (1 - sm(0, 0.25, b)) }) }),
    paint: ({ s, v, own, cm, trunk, gill }) => {
      let c = mix(olive, back, sm(0.45, 0.95, v)); c = mix(pale, c, sm(0.12, 0.6, v)); c = mix(c, belly, sm(-0.25, -0.8, v));
      c = mix(c, dark, sm(-0.12, 0.1, v) * (1 - sm(0.15, 0.3, v)) * sm(0.3, 0.42, s) * 0.55);                                                         // (the dark band under the stripe)
      let silver = 0.25 + 0.5 * sm(0.3, -0.5, v), dotsK = 0.55 * sm(0.3, 0.7, v) + 0.16 * sm(-0.8, 0, v);
      const r = sm(o.from, o.from + 0.1, s + (own - 0.5) * 0.04 + 0.07 * (v + 0.4)) * (1 - sm(0.1, 0.24, v)); c = mix(c, red, r * 0.94); silver *= 1 - r * 0.8; dotsK *= 1 - r * 0.7;
      const d = (v - mid(s)) / Math.max(half(s), 0.01), b = (1 - sm(0.72, 1.12, Math.abs(d) + (own - 0.5) * 0.3 * trunk)) * sm(0.045, 0.1, s) * (1 - sm(0.88, 0.93, s));
      let film = mix(mix(aqua, blue, sm(0.05, 0.4, s)), violet, sm(0.1, 0.9, d) * 0.55); film = mix(film, hex(0x9be8c8), sm(0.1, 0.9, -d) * (0.25 + 0.5 * own) * trunk);
      c = mix(c, film, b * 0.97);
      if (s < gill) { const cheek = sm(0.0, -0.5, v) * sm(0.1, 0.16, s); c = mix(c, hex(0xb8cfca), cheek * 0.5); silver = Math.max(silver, cheek * 0.85); }
      return { c, silver: Math.max(silver * (1 - b), b * 0.35), iri: b, dots: dotsK * (1 - b * 0.8) * (s < gill ? 0.45 * sm(0.45, 0.8, v) : 1), dotN: 46, net: 0.3 * sm(-0.6, 0.3, v) * (1 - b * 0.6), rough: 0.4 - 0.08 * b };
    },
    finish: { rough: 0.4, iriTo: [0.5, 1.35, 0.9] },
  };
};

export const SPECIES = {
  // measured: "Paracheirodon innesi neon tetra.jpg": depth 0.29, eye 0.08, dorsal 0.52-0.66, anal 0.62-0.90, lobes 0.25-0.29
  neon: paracheirodon({ sl: 2.72, deep: 0.98, red: 0xd9281c, from: 0.47 }),
  // "Cardinal tetra2 crop.jpg": slimmer, red from the gill cover back
  cardinal: paracheirodon({ sl: 2.88, deep: 0.92, red: 0xc8161e, from: 0.16 }),

  // "Hyphessobrycon amandae A.jpg": depth 0.36, eye 0.10, dorsal 0.49-0.63, 0.25 high; the belly's silver sac shines through the orange
  ember: (() => {
    const O = hex(0xe8661a), deep = hex(0xc8420c), gold = hex(0xf0a43c), look = { color: 0xf08a3a, rayColor: 0xb8481a, membrane: 0.16, ray: 0.55 };
    const fin = ({ a, b }) => ({ c: mix(hex(0xf07028), hex(0xf6b070), sm(0.3, 1, b)), rayC: hex(0xc04a14), membrane: 0.3 - 0.18 * b });
    return {
      sl: 1.78, tailLen: 0.23, nose: 0.06, egg: 0.03,
      top: [[0, 0.004], [0.04, 0.045], [0.1, 0.086], [0.25, 0.14], [0.45, 0.172], [0.6, 0.148], [0.8, 0.082], [0.92, 0.056], [1, 0.056]],
      bot: [[0, -0.014], [0.04, -0.05], [0.1, -0.09], [0.25, -0.152], [0.42, -0.172], [0.62, -0.142], [0.8, -0.082], [0.92, -0.056], [1, -0.054]],
      wid: [[0, 0.014], [0.05, 0.042], [0.12, 0.066], [0.28, 0.082], [0.45, 0.08], [0.65, 0.06], [0.85, 0.034], [1, 0.017]],
      gill: 0.28, scales: { n: 31, rows: 11 }, eyes: [{ s: 0.108, th: 0.42, r: 0.056, sink: 0.62, ring: 0xf2c070, look: iris(0xffc46a, 0xe08a2c, 0x6a2c08, 0.52) }], nostril: [0.05, 0.5], mouth: { v: 0.08, len: 0.054, drop: 0.5 }, head: { lipColor: 0xc85a28 },
      fins: tetraFins({ d0: 0.485, d1: 0.63, look, tail: fin, dorsal: ({ a, b }) => ({ ...fin({ a, b }), c: a < 0.25 ? hex(0xd8481a) : fin({ a, b }).c }), anal: fin, pelvic: fin }),
      paint: ({ s, v, own, gill }) => {
        let c = mix(O, deep, sm(0.2, 0.9, v)); c = mix(c, gold, sm(0.1, -0.5, v) * 0.55);
        const sac = Math.exp(-(((s - 0.36) / 0.1) ** 2) - (((v + 0.45) / 0.42) ** 2)); c = mix(c, hex(0xf6d08a), sac * 0.7);
        const cheek = s < gill ? sm(0.2, -0.4, v) * sm(0.1, 0.18, s) : 0; c = mix(c, hex(0xf4bc62), cheek * 0.5); c = mix(c, deep, sm(0.7, 1.0, s) * 0.4);
        return { c, silver: 0.18 + 0.4 * sac + 0.4 * cheek, dots: 0.4 * sm(0.3, 0.8, v), dotN: 60, net: 0.28, rough: 0.42 };
      },
      finish: { rough: 0.42 },
    };
  })(),

  // "Danio margaritatus (zoom).jpg": depth 0.26, eye 0.08, dorsal far back 0.57-0.75, anal 0.68-0.89; 24-25 scales (FishBase); spots in rows
  cpd: (() => {
    const steel = hex(0x2f4a66), ink = hex(0x141c28), pearl = hex(0xf0dca0), red = hex(0xd83a1c), look = { color: 0xd0c8b8, rayColor: 0x5a4a40, membrane: 0.12, ray: 0.5 };
    const bars = (lo, hi) => ({ a, b }) => { const k = Math.max(sm(lo - 0.09, lo - 0.04, b) * (1 - sm(lo + 0.04, lo + 0.09, b)), sm(hi - 0.09, hi - 0.04, b) * (1 - sm(hi + 0.04, hi + 0.09, b))), r = sm(0.12, 0.2, b) * (1 - sm(0.86, 0.95, b)); return { c: mix(mix(hex(0xe8c8a0), red, r), ink, k), rayC: mix(mix(hex(0x9a4a30), red, r * 0.6), ink, k), membrane: 0.14 + 0.62 * Math.max(r * 0.85, k), ray: 0.85 }; };
    const tail = ({ a, b }) => { const e = Math.abs(a - 0.5) * 2, lobe = sm(0.34, 0.5, e) * (1 - sm(0.84, 0.95, b)), k = (sm(0.28, 0.36, e) * (1 - sm(0.42, 0.5, e)) + sm(0.84, 0.9, e)) * (1 - sm(0.8, 0.92, b)) * sm(0.05, 0.2, b); return { c: mix(mix(hex(0xcfc6b0), red, lobe), ink, k), rayC: mix(mix(hex(0x6a5a50), red, lobe * 0.7), ink, k), membrane: 0.1 + 0.62 * Math.max(lobe, k), ray: 0.75 }; };
    const F = tetraFins({ look, tail, d0: 0.575, d1: 0.72, dorsal: bars(0.3, 0.72), anal: bars(0.32, 0.72), pelvic: bars(0.4, 0.8) }).filter((f) => f.name !== 'adipose');
    F.find((f) => f.name === 'dorsal').len = [[0, 0.11], [0.15, 0.165], [0.6, 0.15], [1, 0.1]]; Object.assign(F.find((f) => f.name === 'anal'), { s0: 0.67, s1: 0.88, rays: 12, len: [[0, 0.1], [0.15, 0.14], [0.6, 0.12], [1, 0.07]] });
    return {
      sl: 1.8, tailLen: 0.215, nose: 0.06, egg: 0.02,
      top: [[0, 0.01], [0.04, 0.046], [0.1, 0.076], [0.25, 0.112], [0.45, 0.13], [0.65, 0.112], [0.85, 0.066], [1, 0.052]],
      bot: [[0, -0.012], [0.04, -0.042], [0.1, -0.072], [0.25, -0.115], [0.45, -0.134], [0.65, -0.112], [0.85, -0.064], [1, -0.05]],
      wid: [[0, 0.014], [0.05, 0.042], [0.12, 0.062], [0.28, 0.078], [0.45, 0.076], [0.65, 0.058], [0.85, 0.034], [1, 0.017]],
      gill: 0.25, scales: { n: 25, rows: 9 }, eyes: [{ s: 0.09, th: 0.41, r: 0.043, sink: 0.62, ring: 0xd8b878, look: iris(0xe8c890, 0xa86a34, 0x2a1808, 0.6) }], nostril: [0.045, 0.52], mouth: { v: 0.26, len: 0.046, drop: 0.8 }, head: { prot: 0.012, lipColor: 0x5a3a34 },
      fins: F,
      paint: ({ s, v, own, cm, q, trunk }) => {
        let c = mix(steel, ink, sm(0.35, 0.95, v)); c = mix(c, hex(0x6a4a34), sm(0.2, 0.7, v) * (1 - sm(0.1, 0.3, s)) * 0.6);
        const bel = sm(-0.5, -0.92, v); c = mix(c, red, bel * 0.85 * sm(0.12, 0.24, s) * (1 - sm(0.62, 0.72, s)));
        const cheek = (1 - trunk) * sm(0.25, -0.3, v) * sm(0.08, 0.15, s); c = mix(c, hex(0xd87a5a), cheek * 0.6);
        // cream spots in rows that run along the body, longer than high
        const u = cm[0] / 0.088, w = q * 7.2, j = Math.floor(w), off = (j & 1) * 0.5 + (noise(j * 3.1, 2) - 0.5) * 0.3, i = Math.floor(u + off), d = Math.hypot((u + off - i - 0.5) / (0.92 + 0.25 * noise(i, j, 4)), (w - j - 0.5) / 0.8);
        const spot = (1 - sm(0.26, 0.4, d)) * sm(0.2, 0.26, s) * (1 - sm(0.94, 0.98, s)) * (1 - bel) * (1 - sm(0.86, 0.96, v)); c = mix(c, pearl, spot * 0.96);
        return { c, silver: 0.25 * (1 - spot) * sm(0.6, -0.2, v) + 0.45 * cheek, iri: 0.25 * (1 - spot) * sm(0.7, 0.2, v) * trunk, dots: 0.3 * (1 - spot), dotN: 60, net: 0.25 * (1 - spot), rough: 0.4 };
      },
      finish: { rough: 0.4, iriTo: [0.6, 1.2, 1.3] },
    };
  })(),

  // "Corydoras aeneus 2.jpg", "Corydoras aeneus2.jpg": depth 0.35 (FishBase 2.5-2.9 in SL), eye 0.063, dorsal from 0.47, spine 0.25;
  // no scales but two rows of bony plates, 23-24 above and 20-22 below (FishBase); a green-bronze shimmer on the plates and the gill cover
  cory: (() => {
    const back = hex(0x40372a), tan = hex(0xb59a7c), belly = hex(0xd9c0a6), bronze = hex(0x545b40), green = hex(0x74855a), look = { color: 0xc8b496, rayColor: 0x6e5a42, membrane: 0.2, ray: 0.72, width: 0.0065, spine: 2.4 };
    return {
      sl: 3.5, tailLen: 0.3, nose: 0.07, egg: -0.05, box: 0.94,
      top: [[0, 0.0], [0.05, 0.052], [0.12, 0.104], [0.22, 0.158], [0.34, 0.195], [0.46, 0.21], [0.62, 0.178], [0.8, 0.122], [0.92, 0.086], [1, 0.08]],
      bot: [[0, -0.03], [0.05, -0.074], [0.12, -0.108], [0.25, -0.132], [0.45, -0.138], [0.65, -0.12], [0.85, -0.08], [1, -0.07]],
      wid: [[0, 0.02], [0.06, 0.062], [0.14, 0.098], [0.28, 0.122], [0.42, 0.114], [0.65, 0.078], [0.85, 0.04], [1, 0.02]],
      gill: 0.27, scales: { kind: 'plates', n: 23, mid: 0.47, relief: 0.8 }, eyes: [{ s: 0.185, th: 0.31, r: 0.036, sink: 0.35, up: 0.0, ring: 0xc8a868, look: iris(0xe0c080, 0x8a6428, 0x1c1206, 0.56) }], nostril: [0.1, 0.62], mouth: { v: -0.5, len: 0.046, drop: 0.3 }, head: { hinge: [0.105, -0.5], prot: 0.012, lip: 0.009, lipColor: 0xc09880, throat: -0.45 },
      extra: [{ kind: 'barbel', r: 0.0062, pts: [[0.016, -0.05, 0.02], [0.034, -0.082, 0.0], [0.05, -0.118, 0.0], [0.056, -0.15, 0.015]] }, { kind: 'barbel', r: 0.0055, pts: [[0.026, -0.052, 0.035], [0.055, -0.072, 0.02], [0.088, -0.1, 0.022], [0.112, -0.128, 0.04]] }], extraColor: 0x9a7c60,
      fins: [
        { name: 'tail', kind: 'tail', id: TAIL, rays: 14, fine: 1.4, len: [[0, 0.26], [0.07, 0.34], [0.2, 0.31], [0.5, 0.215], [0.8, 0.31], [0.93, 0.345], [1, 0.26]], ang: [[0, 36], [0.5, 0], [1, -36]], look: { ...look, lead: 1, spine: 1.6 } },
        { name: 'dorsal', kind: 'median', id: DORSAL, side: 1, s0: 0.45, s1: 0.64, rays: 8, len: [[0, 0.24], [0.1, 0.25], [0.45, 0.2], [1, 0.11]], ang: [[0, 26], [1, 52]], look },
        { name: 'adipose', as: 'dorsal', kind: 'median', id: DORSAL, side: 1, s0: 0.83, s1: 0.87, rays: 4, fine: 0.4, len: [[0, 0.07], [0.5, 0.06], [1, 0.03]], ang: [[0, 58], [1, 66]], look },
        { name: 'anal', kind: 'median', id: BELLY, side: -1, s0: 0.76, s1: 0.86, rays: 7, len: [[0, 0.12], [0.2, 0.145], [1, 0.07]], ang: [[0, 40], [1, 55]], look },
        { name: 'pectoral', kind: 'pair', id: PECTORAL, s: 0.31, th: 0.8, dir: [0.75, -0.18, -1], rays: 9, base: 0.045, tilt: -30, len: [[0, 0.26], [0.12, 0.25], [0.5, 0.2], [1, 0.1]], ang: [[0, 18], [1, -34]], cup: 0.1, look },
        { name: 'pelvic', kind: 'pair', id: BELLY, s: 0.52, th: 0.86, dir: [0.55, -0.3, -1], rays: 6, base: 0.03, tilt: -45, len: [[0, 0.14], [0.3, 0.155], [1, 0.08]], ang: [[0, 12], [1, -30]], look },
      ],
      paint: ({ s, v, own, rim, trunk, q, gill, k }) => {
        let c = mix(tan, back, sm(0.25, 0.85, v)); c = mix(c, belly, sm(-0.15, -0.7, v)); c = mix(c, back, (1 - sm(0.0, 0.2, s)) * sm(-0.1, 0.5, v) * 0.5);
        const side = trunk * sm(-0.32, 0.02, v) * (1 - sm(0.62, 0.86, v)) * (1 - sm(0.86, 0.98, s)); c = mix(c, mix(bronze, green, own * 0.5), side * 0.66); c = mix(c, hex(0x2a2e30), side * 0.3 * (k?.lx ?? 0));
        const cover = Math.exp(-(((s - gill * 0.78) / 0.04) ** 2) - (((v + 0.18) / 0.32) ** 2)), collar = Math.exp(-(((s - gill - 0.045) / 0.03) ** 2) - (((v + 0.2) / 0.35) ** 2)), sh = Math.max(cover, collar * 0.8); c = mix(c, hex(0xc4c06a), sh * 0.65);
        const gold = Math.exp(-(((s - 0.4) / 0.05) ** 2) - (((v - 0.95) / 0.3) ** 2)); c = mix(c, hex(0xb8803a), gold * 0.5);
        return { c, silver: 0.4 * side + 0.7 * sh, iri: 0.4 * side * own + 0.35 * sh, dots: 0.45 * sm(-0.5, 0.4, v), dotN: 34, net: 0.2 + 0.4 * side, rough: 0.4 };
      },
      finish: { rough: 0.4, iriTo: [1.15, 1.15, 0.7] },
    };
  })(),

  // "Otocinclus vestitus.jpg": depth 0.21, eye 0.062, dorsal 0.42-0.58 with a spine of 0.24; a black band from the snout through the eye to the tail
  oto: (() => {
    const fawn = hex(0xa89468), pale = hex(0xe2dac0), ink = hex(0x17140e), umber = hex(0x54452c), look = { color: 0xc8ccc0, rayColor: 0x77755f, membrane: 0.09, ray: 0.6, spine: 2.0 };
    const spotted = ({ a, b, ray }) => { const k = sm(0.35, 0.75, 0.5 + 0.5 * Math.sin(b * 22)) * ray; return { c: hex(0xc8ccc0), rayC: mix(hex(0x8a8870), ink, k * 0.8), membrane: 0.09, ray: 0.6 }; };
    return {
      sl: 2.55, tailLen: 0.25, nose: 0.05, egg: -0.12, box: 0.95,
      top: [[0, 0.0], [0.05, 0.034], [0.14, 0.074], [0.28, 0.1], [0.42, 0.112], [0.6, 0.088], [0.8, 0.054], [1, 0.042]],
      bot: [[0, -0.03], [0.05, -0.05], [0.14, -0.066], [0.3, -0.086], [0.45, -0.088], [0.65, -0.064], [0.85, -0.042], [1, -0.038]],
      wid: [[0, 0.03], [0.05, 0.068], [0.14, 0.094], [0.28, 0.1], [0.45, 0.082], [0.7, 0.048], [0.88, 0.03], [1, 0.018]],
      gill: 0.24, scales: { kind: 'none' }, eyes: [{ s: 0.142, th: 0.33, r: 0.036, sink: 0.36, up: 0.1, ring: 0xb8a878, look: iris(0xc8b078, 0x6a5428, 0x14100a, 0.5) }], nostril: [0.085, 0.75], mouth: { v: -0.95, len: 0.01, drop: 0.1 }, head: { noMouth: true, drop: 0.016 },
      extra: [{ kind: 'lip', s: 0.062, y: -0.041, r: [0.046, 0.017, 0.04] }], extraColor: 0xb8a888,
      fins: [
        { name: 'tail', kind: 'tail', id: TAIL, rays: 14, fine: 1.4, len: [[0, 0.2], [0.07, 0.27], [0.2, 0.25], [0.5, 0.17], [0.8, 0.25], [0.93, 0.27], [1, 0.2]], ang: [[0, 32], [0.5, 0], [1, -32]], look: { ...look, rootColor: 0x17140e }, paint: (o) => { const blot = (1 - sm(0.08, 0.24, o.b)); const t = spotted(o); return { ...t, c: mix(t.c, ink, blot), rayC: mix(t.rayC, ink, blot), membrane: 0.09 + 0.7 * blot, root: ink }; } },
        { name: 'dorsal', kind: 'median', id: DORSAL, side: 1, s0: 0.42, s1: 0.58, rays: 8, len: [[0, 0.225], [0.12, 0.235], [0.5, 0.17], [1, 0.09]], ang: [[0, 28], [1, 54]], look, paint: spotted },
        { name: 'anal', kind: 'median', id: BELLY, side: -1, s0: 0.64, s1: 0.72, rays: 6, len: [[0, 0.11], [0.2, 0.125], [1, 0.06]], ang: [[0, 42], [1, 55]], look },
        { name: 'pectoral', kind: 'pair', id: PECTORAL, s: 0.27, th: 0.78, dir: [0.85, -0.12, -1], rays: 7, base: 0.03, tilt: -30, len: [[0, 0.23], [0.15, 0.22], [0.5, 0.17], [1, 0.08]], ang: [[0, 16], [1, -30]], look },
        { name: 'pelvic', kind: 'pair', id: BELLY, s: 0.44, th: 0.85, dir: [0.6, -0.25, -1], rays: 6, base: 0.026, tilt: -45, len: [[0, 0.14], [0.3, 0.145], [1, 0.07]], ang: [[0, 12], [1, -28]], look },
      ],
      paint: ({ s, v, cm, q }) => {
        const m = noise(cm[0] * 9, cm[1] * 9) * 0.6 + noise(cm[0] * 22, cm[1] * 22) * 0.4;
        let c = mix(fawn, umber, sm(0.42, 0.62, m) * sm(0.2, 0.5, v) * 0.8); c = mix(c, umber, sm(0.75, 1, v) * 0.4); c = mix(c, pale, sm(0.02, -0.22, v + (m - 0.5) * 0.1));
        const y = line([[0, -0.1], [0.14, 0.36], [0.3, 0.18], [0.6, 0.02], [1, 0.0]])(s), w = line([[0, 0.1], [0.14, 0.24], [0.3, 0.25], [0.8, 0.32], [1, 0.7]])(s), b = 1 - sm(0.78, 1.05, Math.abs(v - y) / w + (m - 0.5) * 0.35); c = mix(c, ink, b * 0.95);
        const pl = Math.abs((((s - 0.24) * 24) % 1) - 0.5) * 2, seam = sm(0.86, 0.98, pl) * sm(0.25, 0.3, s); c = mix(c, c.map((t) => t * 0.6), seam * 0.35);
        return { c, silver: 0.1 * (1 - b) * sm(0.0, -0.4, v), dots: 0.45 * sm(-0.9, 0.3, v), dotN: 44, net: 0, rough: 0.46 };
      },
      finish: { rough: 0.46 },
    };
  })(),
};

// ---- Betta splendens, the long-finned male: "Betta halfmoon.jpg", "Betta splendens male with bubble nest.jpg": body depth 0.27, dorsal set back at
// 0.66, the anal fin the whole length of the belly, the tail a half circle of forking rays. 29-32 scales a row, dark edged like a net.
const BETTA = {
  red: { body: 0x9c1424, dark: 0x3e0a14, sheen: 0xd04a58, fin: 0xb01424, tip: 0xd8262e, ray: 0x5c0a14, iri: 0.12, mem: 0.78 },
  blue: { body: 0x1b2f9a, dark: 0x0c1238, sheen: 0x3f86e8, fin: 0x1f46d0, tip: 0x49a0f0, ray: 0x101a58, iri: 0.75, mem: 0.62 },
  purple: { body: 0x4a2470, dark: 0x1e0e32, sheen: 0x8a62b8, fin: 0x5e2a8c, tip: 0x9460b4, ray: 0x260f42, iri: 0.45, mem: 0.6 },
  cellophane: { body: 0xe8c4bc, dark: 0xc8a49c, sheen: 0xf6e6e0, fin: 0xf0e0e0, tip: 0xfaf2f0, ray: 0xc0a8a8, iri: 0.1, mem: 0.24 },
};
for (const [k, P] of Object.entries(BETTA)) {
  const fin = ({ a, b, ray }) => ({ c: mix(mix(hex(P.fin), hex(P.dark), (1 - sm(0, 0.2, b)) * 0.5), hex(P.tip), sm(0.45, 1, b) * 0.7), rayC: mix(hex(P.ray), hex(P.tip), sm(0.6, 1, b) * 0.5), membrane: P.mem * (1 - 0.35 * sm(0.4, 1, b)), ray: 0.92, iri: P.iri * 0.2 * (1 - ray) });
  const look = { color: P.fin, rayColor: P.ray, rootColor: P.body, sheath: 0.04, notch: 0.09, width: 0.008 };
  SPECIES[k === 'red' ? 'betta' : `betta:${k}`] = {
    sl: 2.95, tailLen: 0.78, nose: 0.055, egg: 0.02,
    top: [[0, 0.012], [0.04, 0.05], [0.1, 0.082], [0.22, 0.118], [0.45, 0.138], [0.7, 0.126], [0.9, 0.094], [1, 0.082]],
    bot: [[0, -0.01], [0.04, -0.044], [0.1, -0.078], [0.22, -0.116], [0.42, -0.132], [0.7, -0.112], [0.9, -0.084], [1, -0.076]],
    wid: [[0, 0.016], [0.05, 0.048], [0.12, 0.072], [0.26, 0.09], [0.45, 0.086], [0.7, 0.062], [0.9, 0.034], [1, 0.02]],
    gill: 0.28, scales: { n: 30, rows: 11 }, eyes: [{ s: 0.088, th: 0.4, r: 0.033, sink: 0.58, ring: P.body, look: iris(k === 'cellophane' ? 0xd8c8c0 : 0xb89a5c, k === 'cellophane' ? 0x8a7a78 : 0x4a3416, 0x120c06, 0.56) }], nostril: [0.04, 0.55], mouth: { v: 0.5, len: 0.056, drop: 0.9 }, head: { prot: 0.02, lip: 0.009, lipColor: 0x2a1418, membrane: true },
    layout: 'long',
    fins: [
      { name: 'tail', kind: 'tail', id: TAIL, rays: 13, fine: 2.4, root: 0.96, len: [[0, 0.6], [0.1, 0.72], [0.3, 0.78], [0.5, 0.78], [0.7, 0.78], [0.9, 0.73], [1, 0.62]], ang: [[0, 80], [0.5, 0], [1, -80]], bend: 0.1, look, paint: fin },
      { name: 'dorsal', kind: 'median', id: DORSAL, side: 1, s0: 0.62, s1: 0.86, rays: 9, fine: 1.5, len: [[0, 0.3], [0.2, 0.56], [0.6, 0.66], [1, 0.5]], ang: [[0, 2], [1, 58]], look, paint: fin },
      { name: 'anal', kind: 'median', id: BELLY, side: -1, s0: 0.4, s1: 0.94, rays: 24, fine: 2.4, len: [[0, 0.2], [0.12, 0.42], [0.5, 0.62], [0.85, 0.7], [1, 0.58]], ang: [[0, 4], [0.6, 22], [1, 42]], look, paint: fin },
      { name: 'pectoral', kind: 'pair', id: PECTORAL, s: 0.285, th: 0.62, dir: [0.6, -0.08, -1], rays: 12, base: 0.045, tilt: -10, len: [[0, 0.15], [0.3, 0.2], [0.7, 0.18], [1, 0.1]], ang: [[0, 26], [1, -30]], cup: 0.1, look: { color: P.tip, rayColor: P.ray, membrane: 0.1, ray: 0.4 } },
      { name: 'pelvic', kind: 'pair', id: BELLY, s: 0.32, th: 0.92, dir: [0.12, -0.8, -0.75], rays: 4, base: 0.022, tilt: -50, len: [[0, 0.44], [0.4, 0.5], [1, 0.3]], ang: [[0, 3], [1, -7]], look: { ...look, membrane: 0.8 }, paint: (o) => ({ ...fin(o), membrane: 0.8, c: mix(hex(P.fin), hex(0xf4ece8), sm(0.7, 0.95, o.b) * 0.7) }) },
    ],
    paint: ({ s, v, own, trunk }) => {
      let c = mix(hex(P.body), hex(P.dark), sm(0.2, 0.95, v) * 0.7); c = mix(c, hex(P.dark), (1 - sm(0.06, 0.26, s)) * 0.55);
      const sh = trunk * sm(-0.9, -0.2, v) * (1 - sm(0.75, 1, v)) * (0.35 + 0.65 * own); c = mix(c, hex(P.sheen), sh * 0.55);
      return { c, silver: 0.12 + 0.2 * sh, iri: P.iri * sh, net: k === 'cellophane' ? 0.14 : 0.5, rough: 0.4 };
    },
    finish: { rough: 0.4, iriTo: [0.8, 1.35, 1.0] },
  };
}

// ---- Everglades pygmy sunfish (Elassoma evergladei), the displaying male. Measured on "Elassoma evergladei male.png":
// depth 0.31, eye 0.10, dorsal 0.48-0.82 and 0.25 high, anal 0.56-0.82, tail 0.3 and rounded; scale count est; velvet black with flecks of
// structural blue. (The owner's model of 2 Oct is a bluespotted sunfish, another family, and its cut-out fins left torn joins:
// it stays in art-src/raw/bluespotted_sunfish.glb.)
SPECIES.pygmy = (() => {
  const black = hex(0x15161c), brown = hex(0x3a3024), blue = hex(0x2f9fe8), aqua = hex(0x58d8e8), look = { color: 0x23242c, rayColor: 0x0d0d12, membrane: 0.5, ray: 0.9, notch: 0.03 };
  const fin = ({ a, b, i, ray, len }) => { const [d, id] = dots(a * 11, b * len * 7.5, 5, 0.7), k = (1 - sm(0.08, 0.27, d)) * (id < 0.62 ? 0.45 + id : 0) * sm(0.12, 0.25, b), rim = sm(0.84, 0.93, b); return { c: mix(mix(hex(0x23242c), blue, k), aqua, rim * 0.75), rayC: mix(mix(hex(0x0d0d12), blue, k * 0.8), aqua, rim * 0.5), membrane: 0.5 + 0.4 * k + 0.15 * rim, ray: 0.88, iri: 0.6 * Math.max(k, rim * 0.6) }; };
  return {
    sl: 2.42, tailLen: 0.27, nose: 0.05, egg: 0.02,
    top: [[0, 0.008], [0.05, 0.058], [0.12, 0.098], [0.25, 0.136], [0.42, 0.152], [0.62, 0.136], [0.8, 0.098], [0.92, 0.078], [1, 0.076]],
    bot: [[0, -0.02], [0.05, -0.06], [0.12, -0.098], [0.25, -0.138], [0.42, -0.152], [0.62, -0.132], [0.8, -0.094], [0.92, -0.075], [1, -0.073]],
    wid: [[0, 0.018], [0.05, 0.05], [0.12, 0.074], [0.28, 0.09], [0.45, 0.086], [0.65, 0.066], [0.85, 0.04], [1, 0.022]],
    gill: 0.31, scales: { n: 27, rows: 10 }, eyes: [{ s: 0.14, th: 0.38, r: 0.049, sink: 0.62, ring: 0x1c3a58, look: iris(0x4a94c8, 0x1c4a78, 0x0a0c14, 0.56) }], nostril: [0.05, 0.55], mouth: { v: 0.28, len: 0.052, drop: 0.7 }, head: { prot: 0.018, lipColor: 0x2a2624 },
    fins: [
      { name: 'tail', kind: 'tail', id: TAIL, rays: 13, fine: 1.4, len: [[0, 0.19], [0.15, 0.25], [0.5, 0.275], [0.85, 0.25], [1, 0.19]], ang: [[0, 30], [0.5, 0], [1, -30]], look, paint: fin },
      { name: 'dorsal', kind: 'median', id: DORSAL, side: 1, s0: 0.46, s1: 0.82, rays: 14, fine: 1.4, len: [[0, 0.06], [0.22, 0.1], [0.36, 0.13], [0.65, 0.24], [0.85, 0.235], [1, 0.14]], ang: [[0, 24], [0.4, 34], [1, 56]], look, paint: fin },
      { name: 'anal', kind: 'median', id: BELLY, side: -1, s0: 0.56, s1: 0.82, rays: 9, len: [[0, 0.08], [0.35, 0.16], [0.7, 0.2], [1, 0.13]], ang: [[0, 28], [1, 52]], look, paint: fin },
      { name: 'pectoral', kind: 'pair', id: PECTORAL, s: 0.32, th: 0.62, dir: [0.55, -0.06, -1], rays: 12, base: 0.045, tilt: -12, len: [[0, 0.13], [0.35, 0.18], [0.7, 0.16], [1, 0.09]], ang: [[0, 24], [1, -26]], look: { color: 0x9aa0a4, rayColor: 0x44464c, membrane: 0.08, ray: 0.4 } },
      { name: 'pelvic', kind: 'pair', id: BELLY, s: 0.37, th: 0.88, dir: [0.25, -0.5, -1], rays: 6, base: 0.026, tilt: -50, len: [[0, 0.14], [0.3, 0.17], [1, 0.08]], ang: [[0, 6], [1, -22]], look, paint: fin },
    ],
    paint: ({ s, v, own, cm, trunk, k }) => {
      let c = mix(black, brown, sm(0.1, 0.9, noise(cm[0] * 5, cm[1] * 5)) * 0.35); c = mix(c, brown, (1 - trunk) * 0.35);
      const lit = trunk ? (own > 0.74 ? 0.35 + 2.4 * (own - 0.74) : 0) * sm(-0.95, -0.6, v) * (k ? 1 - sm(0.12, 0.5, Math.hypot((k.lx - 0.4) * 1.9, k.ly / 0.8)) : 0) : 0, [d, id] = dots(cm[0] * 8, cm[1] * 8, 11), fleck = (1 - trunk) * (1 - sm(0.08, 0.24, d)) * (id < 0.4 ? 0.7 : 0) * sm(0.05, 0.1, s);
      const b = Math.max(lit * 0.95, fleck * 0.8); c = mix(c, mix(blue, aqua, own * 0.6), b);
      return { c, silver: 0.08, iri: b, net: 0.25, rough: 0.44 };
    },
    finish: { rough: 0.44, iriTo: [0.7, 1.3, 1.1], iriGlow: 0.22 },
  };
})();

// ---- Clown loach (Chromobotia macracanthus): Bleeker's plate ("Chromobotia macracanthus Bleeker.jpg", a side view) and "Chromobotia macracanthus 01.jpg":
// depth 0.36, eye 0.065, dorsal 0.51-0.74, anal 0.76-0.86, a deeply forked tail 0.4 long, a deep tail stalk 0.2, four pairs of short barbels (three
// built). Orange with three black bars edged pale (FishBase); its scales are too small to see. (The owner's model of 1 Oct has a catfish's body and
// white patches from its picture: it stays in art-src/raw/loach.glb.)
SPECIES.loach = (() => {
  const orange = hex(0xe08a2c), deep = hex(0xb8611c), belly = hex(0xeebc78), ink = hex(0x17130f), pale = hex(0xf2d9a4), red = hex(0xd4381a), look = { color: 0xd8542a, rayColor: 0x8a2410, membrane: 0.42, ray: 0.85, notch: 0.025, spine: 1.6, width: 0.005 };
  const fin = ({ a, b }) => ({ c: mix(red, hex(0xe87a48), sm(0.5, 1, b)), rayC: hex(0x9a2a12), membrane: 0.5 - 0.22 * b, ray: 0.85 }), dark = (k0) => (o) => { const f = fin(o), k = (1 - sm(k0, k0 + 0.25, o.b)); return { ...f, c: mix(f.c, ink, k * 0.92), rayC: mix(f.rayC, ink, k * 0.92), membrane: f.membrane + 0.4 * k }; };
  // the bars: [front edge, rear edge] in s, as lines over v
  const bars = [[line([[-1, 0.045], [0.1, 0.085], [1, 0.165]]), line([[-1, 0.15], [0.1, 0.205], [1, 0.29]])], [line([[-1, 0.42], [0, 0.375], [1, 0.33]]), line([[-1, 0.53], [0, 0.505], [1, 0.52]])], [line([[-1, 0.79], [0, 0.72], [1, 0.62]]), line([[-1, 0.9], [0, 0.915], [1, 0.94]])]];
  return {
    sl: 5.2, tailLen: 0.35, nose: 0.045, egg: -0.04,
    top: [[0, -0.03], [0.05, 0.012], [0.12, 0.066], [0.22, 0.124], [0.36, 0.172], [0.52, 0.188], [0.7, 0.158], [0.86, 0.116], [1, 0.102]],
    bot: [[0, -0.06], [0.05, -0.088], [0.12, -0.114], [0.25, -0.142], [0.42, -0.162], [0.6, -0.158], [0.78, -0.126], [0.9, -0.106], [1, -0.1]],
    wid: [[0, 0.022], [0.05, 0.048], [0.14, 0.078], [0.28, 0.1], [0.45, 0.104], [0.65, 0.082], [0.85, 0.05], [1, 0.024]],
    gill: 0.27, gillLine: 0.3, scales: { kind: 'none' }, eyes: [{ s: 0.145, th: 0.33, r: 0.0325, sink: 0.5, ring: 0x2a2018, look: iris(0xe0b060, 0x9a5a20, 0x120c06, 0.6) }], nostril: [0.075, 0.45], mouth: { v: -0.6, len: 0.038, drop: 0.2 }, head: { hinge: [0.09, -0.55], prot: 0.014, lip: 0.009, lipColor: 0xe8a878, throat: -0.5 },
    extra: [{ kind: 'barbel', r: 0.0048, pts: [[0.012, -0.055, 0.0], [0.02, -0.07, -0.022], [0.026, -0.092, -0.03], [0.028, -0.115, -0.022]] }, { kind: 'barbel', r: 0.0048, pts: [[0.022, -0.07, 0.012], [0.034, -0.092, -0.002], [0.042, -0.118, -0.002], [0.045, -0.14, 0.008]] }, { kind: 'barbel', r: 0.0045, pts: [[0.03, -0.085, 0.04], [0.042, -0.112, 0.034], [0.05, -0.138, 0.04], [0.053, -0.158, 0.052]] }], extraColor: 0xc89058,
    fins: [
      { name: 'tail', kind: 'tail', id: TAIL, rays: 19, fine: 1.6, len: [[0, 0.33], [0.06, 0.42], [0.16, 0.36], [0.34, 0.215], [0.5, 0.15], [0.66, 0.215], [0.84, 0.37], [0.94, 0.43], [1, 0.34]], ang: [[0, 33], [0.5, 0], [1, -35]], bend: 0.18, look, paint: fin },
      { name: 'dorsal', kind: 'median', id: DORSAL, side: 1, s0: 0.515, s1: 0.735, rays: 11, len: [[0, 0.15], [0.12, 0.2], [0.4, 0.15], [0.75, 0.095], [1, 0.06]], ang: [[0, 30], [1, 54]], look, paint: dark(0.35) },
      { name: 'anal', kind: 'median', id: BELLY, side: -1, s0: 0.765, s1: 0.86, rays: 8, len: [[0, 0.13], [0.2, 0.185], [0.6, 0.13], [1, 0.075]], ang: [[0, 36], [1, 54]], look, paint: dark(0.45) },
      { name: 'pectoral', kind: 'pair', id: PECTORAL, s: 0.3, th: 0.82, dir: [0.6, -0.2, -1], rays: 13, base: 0.036, tilt: -28, len: [[0, 0.17], [0.15, 0.215], [0.6, 0.16], [1, 0.08]], ang: [[0, 16], [1, -26]], look, paint: fin },
      { name: 'pelvic', kind: 'pair', id: BELLY, s: 0.56, th: 0.88, dir: [0.35, -0.5, -1], rays: 8, base: 0.028, tilt: -45, len: [[0, 0.14], [0.25, 0.175], [1, 0.08]], ang: [[0, 8], [1, -26]], look, paint: dark(0.3) },
    ],
    paint: ({ s, v, cm }) => {
      const n = noise(cm[0] * 14, cm[1] * 14) * 0.6 + noise(cm[0] * 34, cm[1] * 34) * 0.4;
      let c = mix(orange, deep, sm(0.3, 1, v) * 0.75); c = mix(c, belly, sm(-0.35, -0.9, v) * 0.8); c = c.map((t) => t * (0.93 + 0.14 * n));
      const w = (noise(cm[0] * 6, cm[1] * 6) - 0.5) * 0.012; let k = 0, e = 0;
      for (const [f, r] of bars) { const d = Math.min(s - f(v), r(v) - s) + w; k = Math.max(k, sm(-0.004, 0.005, d)); e = Math.max(e, Math.exp(-(((d + 0.011) / 0.006) ** 2))); }
      c = mix(c, pale, e * (1 - k) * 0.55); c = mix(c, mix(ink, hex(0x2a1f22), n * 0.6), k * 0.96);
      return { c, silver: 0.14 * (1 - k) * sm(0.4, -0.3, v), dots: 0.05 * (1 - k), dotN: 30, net: 0, rough: 0.4 + 0.05 * n };
    },
    finish: { rough: 0.42 },
  };
})();

// Where each picture sits in the square atlas. `long`: a fish that is mostly fin (the betta).
const box = (x0, y0, x1, y1, m = 5) => [(x0 + m) / 1024, (y0 + m) / 1024, (x1 - m) / 1024, (y1 - m) / 1024];
export const LAYOUT = {
  small: { body: box(0, 0, 1024, 512), tail: box(0, 512, 512, 1024), dorsal: box(512, 512, 768, 768), anal: box(768, 512, 1024, 768), pectoral: box(512, 768, 768, 1024), pelvic: box(768, 768, 1024, 976), ring: box(768, 976, 896, 1024), extra: box(896, 976, 1024, 1024) },
  long: { body: box(0, 0, 1024, 352), tail: box(0, 352, 464, 1024), anal: box(464, 352, 1024, 720), dorsal: box(464, 720, 760, 1024), pectoral: box(760, 720, 1024, 872), pelvic: box(760, 872, 1024, 968), ring: box(760, 968, 892, 1024), extra: box(892, 968, 1024, 1024) },
};
export { clamp01 };
