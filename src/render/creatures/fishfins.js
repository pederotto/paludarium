// The fins of a fish, for the shader that moves them (instanced.js finFlow): rig.y names the fin (21 tail, 22 dorsal, 23 pectoral, 24 belly and
// pelvic fins, as guppymodel.js finRig writes them from the guppy's painted parts), rig.z is how far the vertex is from the body (cm).
// The scanned fish carry only "this is fin" (rig.w 2), so which fin it is, is read from where it sits. Plain arrays, no scene.
export const TAIL = 21, DORSAL = 22, PECTORAL = 23, BELLY = 24;

// Which fin: s the place along the body (0 snout … 1 tail tip), side how far out it stands (x over the body's half width there), up its height
// over the middle of the body there, in half heights.
export const finAt = (s, side, up) => (side > 0.35 ? (s < 0.45 && up > -0.8 ? PECTORAL : BELLY) : s > 0.72 ? TAIL : up > 0 ? DORSAL : BELLY);

export function tagFins(geo) {
  if (geo.userData.finsTagged) return geo;
  geo.userData.finsTagged = true;
  const P = geo.attributes.position, R = geo.attributes.rig, n = P.count, NB = 24;
  const hw = new Float32Array(NB), y0 = new Float32Array(NB).fill(Infinity), y1 = new Float32Array(NB).fill(-Infinity), body = [], fin = [];
  const bin = (i) => Math.min(NB - 1, Math.max(0, Math.floor(R.getX(i) * NB)));
  for (let i = 0; i < n; i++) {
    const m = Math.round(R.getW(i));
    if (m === 2) { if (R.getY(i) < 0.5) fin.push(i); } else if (m === 0) {
      const b = bin(i), y = P.getY(i);
      body.push(i); hw[b] = Math.max(hw[b], Math.abs(P.getX(i))); y0[b] = Math.min(y0[b], y); y1[b] = Math.max(y1[b], y);
    }
  }
  if (!fin.length || !body.length) return geo;
  for (let b = 1; b < NB; b++) if (!(y1[b] >= y0[b])) { hw[b] = hw[b - 1]; y0[b] = y0[b - 1]; y1[b] = y1[b - 1]; }     // (past the tail stalk: the stalk's own)
  const wMax = Math.max(...hw), step = Math.max(1, Math.floor(body.length / 2500)), B = [];
  for (let k = 0; k < body.length; k += step) B.push(P.getX(body[k]), P.getY(body[k]), P.getZ(body[k]));
  for (const i of fin) {
    const x = P.getX(i), y = P.getY(i), z = P.getZ(i), b = bin(i), mid = (y0[b] + y1[b]) / 2, hh = Math.max((y1[b] - y0[b]) / 2, 1e-3);
    let d = Infinity;
    for (let k = 0; k < B.length; k += 3) { const q = (B[k] - x) ** 2 + (B[k + 1] - y) ** 2 + (B[k + 2] - z) ** 2; if (q < d) d = q; }
    R.setY(i, finAt(R.getX(i), Math.abs(x) / Math.max(hw[b], 0.4 * wMax), (y - mid) / hh)); R.setZ(i, Math.sqrt(d));
  }
  R.needsUpdate = true;
  return geo;
}

export function meshLen(geo) { geo.boundingBox ?? geo.computeBoundingBox(); return geo.boundingBox.max.z - geo.boundingBox.min.z; }

// How the membranes of a fish of this length move: the guppy's numbers (3.3 cm, judged against the owner's videos) carried over by size. The tail's
// edge trails the stalk, ripples run out along the rays, the pectorals row (`rows`: phase and strength from util/fishgait.js).
export function finFlowFor(len) {
  const k = 3.3 / Math.max(len, 0.5);
  return { lag: 0.45 * k, ripple: 0.022, wave: 7 * k, rate: 7 * Math.sqrt(k), pect: 0.45, rows: true };
}
