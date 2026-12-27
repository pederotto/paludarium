// Where the bones of each fish's head lie (26 Dec 2026): the numbers tools/fish/headcut.mjs cuts a working mouth and gill covers by.
//
// The rule (docs/SKELETON.md "Skulls and mandibles", the owner, 6 Oct 2026) for a teleost:
//   lip line    the tooth line: premaxilla (and maxilla) above, dentary below
//   hinge       the quadrate-articular joint, under or just before the eye: the jaw's pivot
//   pre         the preopercle, the crescent behind the cheek: the gill cover (opercle, subopercle, branchiostegal rays) swings from it
//   edge        the free edge of the gill cover: from its upper corner at the eye's height back over the shoulder, then far forward under the throat
//   throat      where the mouth's bag ends (the first gill arch)
//
// A built fish (species.mjs) gives them in its own terms: s along the body, v up it (1 the back … -1 the belly); a model in cm of its side view, measured on
// pictures by tools/fish/head-view.mjs (GRID=1).
import { clamp01, sm } from './shape.mjs';

// the free edge and the hinge of a built fish's gill cover, s at v
export const gillEdge = (g, v) => g * (v > -0.05 ? 1 - 0.2 * ((v + 0.05) / 0.6) ** 2 : 1 - 0.46 * (clamp01((-0.05 - v) / 0.95)) ** 1.9);
export const preEdge = (g, v) => gillEdge(g, v) - g * (0.31 - 0.07 * sm(-0.3, -1, v));

export function builtHead(sp, body) {
  const SL = body.SL, M = sp.mouth, g = sp.gill, at = (s, v) => { const b = body.at(Math.max(s, 1e-4)); return [b.z, b.cy + b.h * v]; }, h = sp.head ?? {};
  const topV = h.top ?? 0.5, vs = Array.from({ length: 22 }, (_, i) => topV - (topV + 0.985) * (i / 21) ** 0.9);
  const mouth = []; if (!h.noMouth) { for (let i = 0; i <= 10; i++) { const s = M.len * (1 - i / 10); mouth.push([body.Z(s), body.at(Math.max(M.len, 0.03)).cy + body.at(Math.max(M.len, 0.03)).h * (M.v - M.drop * (s / M.len)) + (h.curl ?? 0) * SL * Math.sin(Math.PI * i / 10)]); } mouth.push([body.Z(-0.08), mouth[10][1] + 0.08 * SL * (h.pitch ?? 0)]); }
  const e = sp.eyes[0], hinge = h.hinge ? at(...h.hinge) : at(e.s * 0.96, -0.42);
  return { unit: SL, noMouth: h.noMouth, mouth, hinge, throat: at(e.s * 1.15, h.throat ?? -0.28), lip: (h.lip ?? 0.0075) * SL, prot: (h.prot ?? 0) * SL, drop: (h.drop ?? 0.022) * SL, arch: (h.arch ?? 0.016) * SL,
    edge: vs.map((v) => at(gillEdge(g, v), v)), pre: vs.map((v) => at(preEdge(g, v), v)), yc: at(g * 0.8, 0.1)[1], lift: (h.lift ?? 0.0055) * SL, refine: (h.refine ?? 0.011) * SL, isthmus: 0.006 * SL,
    eyes: sp.eyes.map((q) => { const [z, y] = [body.point(q.s, q.th * Math.PI)[2], body.point(q.s, q.th * Math.PI)[1]]; return { at: [z, y], r: q.r * SL * Math.sqrt(1 - (q.sink ?? 0.6) ** 2) }; }) };
}

// The models that were scanned or generated: the lines are read off `node tools/fish/head-view.mjs <id> --grid --size=640` in its pixels (x forward, y down) and
// turned to cm by the same sums. `across`: cm the picture shows, `snout`: [z, y] of the snout's tip.
const SCANS = {
  zacco: { across: 3.75, snout: [6.25, -0.446], unit: 10.2, mouth: [[458, 322], [485, 311], [540, 294], [588, 267], [650, 238]], hinge: [440, 345], throat: [395, 320], prot: 0.09, sink: 0.74,
    edge: [[205, 180], [150, 225], [122, 285], [135, 345], [172, 398], [232, 434], [300, 443], [345, 440]], pre: [[292, 185], [275, 240], [281, 300], [312, 347], [362, 385], [430, 415]], eye: [404, 248, 50] },
  tanichthys: { across: 1.26, snout: [2.1, -0.07], unit: 3.35, mouth: [[525, 304], [556, 288], [588, 274], [650, 250]], hinge: [470, 335], throat: [440, 300], prot: 0.03, cleft: 0.022,
    edge: [[228, 198], [200, 240], [192, 290], [205, 342], [236, 388], [278, 424], [325, 445]], pre: [[322, 205], [305, 250], [310, 300], [336, 346], [376, 385], [425, 402]], eye: [418, 262, 60] },
  bedotia: { across: 2.88, snout: [4.8, 0.013], unit: 7.9, mouth: [[512, 301], [535, 290], [562, 275], [588, 262], [650, 235]], hinge: [500, 325], throat: [450, 290], prot: 0.06, cleft: 0.02, sink: 0.62,
    edge: [[168, 180], [158, 260], [174, 350], [218, 402], [280, 426], [345, 428]], pre: [[290, 185], [283, 255], [286, 320], [312, 364], [362, 388], [430, 400]], eye: [428, 245, 75] },
  bullhead: { across: 3.24, snout: [5.4, -0.27], unit: 8.9, mouth: [[405, 360], [430, 353], [500, 338], [560, 318], [588, 306], [650, 280]], hinge: [375, 385], throat: [330, 330], prot: 0.1, isthmus: 0.25,
    edge: [[22, 165], [48, 235], [88, 300], [138, 352], [204, 394], [274, 428], [340, 462]], pre: [[190, 135], [176, 200], [190, 270], [232, 322], [292, 366], [362, 405], [425, 440]], eye: [425, 145, 42] },
  hillloach: { across: 1.95, snout: [3.25, -0.178], unit: 5.4, refine: 0.026, noMouth: true, hinge: [430, 330], throat: [400, 300], isthmus: 0.5,
    edge: [[262, 178], [238, 212], [236, 250], [256, 285], [290, 312]], pre: [[330, 190], [312, 220], [312, 252], [326, 282], [350, 305]], eye: [380, 188, 40] },
};
// The owner's guppies (male, female and a model a strain), read off `head-view.mjs --grid --size=640 --part=0.27`: a row is [cm across the tile, nose z, nose y], the mouth from its
// corner forward, the eye (x, y, radius) and the gill cover's edge (top, furthest back, bottom). The cheek line, the hinge and the throat follow from those.
const GUPPY = {
  male: [[0.896, 1.661, 0.1], [[515, 303], [560, 290], [650, 270]], [356, 322, 56], [[250, 290], [213, 375], [270, 490]]],
  female: [[1.115, 2.063, 0.193], [[535, 335], [575, 322], [650, 305]], [368, 338, 54], [[250, 285], [212, 390], [250, 520]]],
  albino_red: [[0.99, 1.833, 0.211], [[530, 318], [575, 296], [650, 270]], [362, 340, 60], [[175, 360], [125, 455], [250, 555]]],
  blue_leopard_fan: [[0.914, 1.692, 0.16], [[500, 330], [548, 298], [585, 283], [650, 262]], [372, 318, 62], [[215, 285], [165, 385], [262, 520]]],
  gold_red_snakeskin: [[0.99, 1.833, -0.033], [[515, 335], [555, 318], [590, 302], [650, 275]], [475, 278, 52], [[300, 215], [252, 300], [290, 405]]],
  green_snakeskin: [[1.033, 1.913, 0.26], [[535, 345], [560, 318], [590, 290], [650, 245]], [435, 332, 50], [[250, 345], [203, 430], [285, 540]]],
  japan_red_mosaic: [[0.99, 1.833, 0.098], [[465, 338], [510, 305], [548, 284], [600, 275], [650, 265]], [348, 308, 58], [[130, 270], [55, 390], [215, 530]]],
  moscow_red_fan: [[0.897, 1.661, 0.168], [[455, 378], [495, 332], [530, 292], [590, 275], [650, 262]], [332, 365, 62], [[175, 345], [60, 460], [230, 585]]],
  platinum_red_tiger: [[0.932, 1.725, 0.05], [[505, 338], [550, 315], [588, 300], [650, 278]], [380, 298, 62], [[185, 245], [128, 340], [215, 450]]],
  platinum_tuxedo_red_mosaic: [[0.914, 1.692, 0.091], [[478, 328], [515, 300], [548, 285], [600, 275], [650, 265]], [325, 300, 50], [[110, 265], [55, 350], [170, 490]]],
  red_cobra: [[0.914, 1.692, -0.025], [[500, 318], [530, 290], [555, 278], [600, 272], [650, 262]], [332, 320, 68], [[200, 235], [130, 330], [225, 445]]],
  red_mosaic: [[0.951, 1.76, 0.055], [[445, 368], [490, 322], [545, 282], [600, 270], [650, 260]], [335, 345, 55], [[150, 290], [65, 405], [215, 490]]],
  red_snakeskin_fan: [[0.915, 1.694, 0.084], [[495, 350], [525, 325], [560, 288], [600, 272], [650, 255]], [405, 305, 58], [[150, 275], [112, 345], [235, 505]]],
  tuxedo_blue: [[0.97, 1.796, -0.106], [[490, 330], [520, 302], [550, 285], [600, 278], [650, 270]], [330, 320, 55], [[150, 245], [118, 320], [225, 420]]],
  tuxedo_red: [[0.897, 1.66, 0.146], [[515, 335], [555, 315], [590, 298], [650, 270]], [480, 310, 45], [[262, 310], [280, 400], [318, 490]]],
  yellow_leopard: [[0.88, 1.63, 0.171], [[520, 350], [560, 330], [588, 318], [650, 290]], [418, 332, 42], [[245, 320], [205, 400], [265, 520]]],
  yellow_mosaic: [[0.97, 1.796, -0.008], [[468, 350], [510, 305], [550, 275], [600, 268], [650, 258]], [362, 330, 55], [[140, 255], [65, 375], [210, 470]]],
  yellow_tiger: [[1.056, 1.955, 0.058], [[505, 345], [540, 310], [570, 285], [650, 255]], [368, 298, 62], [[130, 225], [95, 330], [240, 505]]],
};
for (const [id, [[across, z, y], mouth, eye, [a, b, c]]] of Object.entries(GUPPY)) {
  const t0 = 0.45, mid = [0, 1].map((k) => (b[k] - (1 - t0) ** 2 * a[k] - t0 * t0 * c[k]) / (2 * t0 * (1 - t0))), edge = Array.from({ length: 7 }, (_, i) => i / 6).map((t) => [0, 1].map((k) => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * mid[k] + t * t * c[k])), q = mouth[0];
  const pre = edge.map(([x, v], i) => { const t = i / 6, to = [eye[0] - eye[2] * (1.35 - 0.95 * t), eye[1] + eye[2] * (-0.7 + 2.3 * t)]; return [x + (to[0] - x) * 0.62, v + (to[1] - v) * 0.62]; });
  SCANS[`guppy:${id}`] = { across, snout: [z, y], unit: id === 'female' ? 3.2 : 2.2, mouth, hinge: [q[0] - 45, q[1] + 30], throat: [q[0] - 75, q[1] + 12], prot: id === 'female' ? 0.03 : 0.022, refine: 0.016, edge, pre, eye };
}
export const SCANNED = Object.keys(SCANS);
export function scanHead(id) {
  const h = SCANS[id], k = h.across / 640, to = ([x, y]) => [h.snout[0] - h.across * 0.42 + (x - 320) * k, h.snout[1] - h.across * 0.03 + (320 - y) * k], U = h.unit, edge = h.edge.map(to);
  return { unit: U, noMouth: h.noMouth, mouth: (h.mouth ?? []).map(to), hinge: to(h.hinge), throat: to(h.throat), lip: 0.0065 * U, prot: h.prot ?? 0, drop: 0.02 * U, arch: 0.014 * U, edge, pre: h.pre.map(to), yc: edge[0][1] - 0.3 * (edge[0][1] - Math.min(...edge.map((p) => p[1]))),
    lift: 0.0045 * U, refine: (h.refine ?? 0.012) * U, isthmus: h.isthmus ?? 0.006 * U, cleft: (h.cleft ?? 0.014) * U, sink: h.sink ?? 0, sinkTo: h.sinkTo, eyes: [{ at: to(h.eye), r: h.eye[2] * k }] };
}
