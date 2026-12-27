// The shape of a small fish, from numbers read off photographs of the living animal (species.mjs): a lofted body, fins spread on their own
// rays, an eyeball each side. Plain arrays in cm, nose at +z, back at +y, centred on the origin; no scene, no pictures.
//
//   body   a closed tube of rings along the body, one vertex at every seam: the two flanks share one half of the picture (u along the body,
//          v from the back's ridge 0 to the belly's 1), so there is no seam to see and every pixel is used twice.
//   fins   a fin is a fan of rays: ray `a` (0 the leading one … 1 the last) leaves its place on the root and runs its own length in its own
//          direction. The mesh is that grid, a sheet without thickness seen from both sides, so its outline is the smooth curve through the
//          ray tips and it leaves the body along a clean line. (The surface-nets fins were plates thick enough for the mesher: polygons with
//          stair-step roots.)
// Vertex data the game reads: rig = [place along the whole fish, fin id, distance out from the root in cm, 2 on a fin] (render/creatures/fishfins.js).
export const TAIL = 21, DORSAL = 22, PECTORAL = 23, BELLY = 24;

export const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t);
export const sm = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const norm = (v) => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// A smooth curve through [[x, y], …] that never overshoots its points (monotone cubic, Fritsch-Carlson), flat beyond both ends.
export function curve(pts) {
  const n = pts.length, d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) d.push((pts[i + 1][1] - pts[i][1]) / (pts[i + 1][0] - pts[i][0]));
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (2 * d[i - 1] * d[i]) / (d[i - 1] + d[i]);
  m[0] = d[0] ?? 0; m[n - 1] = d[n - 2] ?? 0;
  return (x) => {
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0; while (x > pts[i + 1][0]) i++;
    const h = pts[i + 1][0] - pts[i][0], t = (x - pts[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * pts[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * pts[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}

// Where along the picture a place s of the body is painted: the head, a quarter of the fish, gets four tenths of it (it is what one looks at).
const HEADY = 0.2, U1 = 1 + HEADY * (1 - Math.exp(-1 / HEADY));
export const uOf = (s) => { const x = clamp01(s / 1.035); return (x + HEADY * (1 - Math.exp(-x / HEADY))) / U1; };
export const sOf = (() => { const T = Array.from({ length: 2049 }, (_, i) => uOf((i / 2048) * 1.035)); return (u) => { let a = 0, b = 2048; while (b - a > 1) { const m = (a + b) >> 1; if (T[m] <= u) a = m; else b = m; } const t = clamp01((u - T[a]) / (T[b] - T[a])); return ((a + t) / 2048) * 1.035; }; })();

// The body's own functions of s (0 snout … 1 end of the backbone): heights and widths as fractions of the standard length.
export function bodyOf(sp) {
  const SL = sp.sl, T = curve(sp.top), B = curve(sp.bot), W = curve(sp.wid), nose = sp.nose ?? 0.05, tail = sp.tailLen ?? 0.25;
  const total = SL * (1 + tail), z0 = total / 2;
  const at = (s) => {
    const sc = clamp01(s), q = sc < nose ? 1 - sc / nose : 0, g = Math.sqrt(Math.max(1 - q * q, 0));           // (a round nose)
    const end = s > 1 ? Math.sqrt(Math.max(0, 1 - ((s - 1) / 0.035) ** 2)) : 1;                                                     // (past the backbone the stalk closes to an edge inside the tail fin)
    const sn = Math.max(sc, nose * 0.8), t = T(sn) * SL, b = B(sn) * SL, mid = (t + b) / 2;
    return { cy: mid, h: Math.max(((t - b) / 2) * g, 1e-4), w: Math.max(W(sn) * SL * g * end, 1e-4), z: z0 - s * SL };
  };
  const egg = sp.egg ?? 0.06, box = sp.box ?? 1;
  // a point of the skin: th 0 at the ridge of the back … pi at the belly, side +1 / -1
  const point = (s, th, side = 1) => {
    const b = at(s), sn = Math.sin(th), cs = Math.cos(th);
    return [side * b.w * Math.pow(Math.max(sn, 0), box) * (1 + egg * cs), b.cy + b.h * cs, b.z + (s > 0.93 ? ((s - 0.93) / 0.105) ** 2 * 0.045 * SL * cs * cs : 0)];     // (the scales end in a curve over the tail's root)
  };
  return { SL, total, z0, at, point, Z: (s) => z0 - s * SL, top: (s) => { const b = at(s); return b.cy + b.h; }, bottom: (s) => { const b = at(s); return b.cy - b.h; } };
}

// The rays of one fin: root(a) and tip direction, as functions. Returns { P(a, b), len(a), id, sides }.
export function finOf(body, f) {
  const L = curve(f.len), A = curve(f.ang), SL = body.SL, bend = f.bend ?? 0.12, rad = Math.PI / 180;
  if (f.kind === 'median') {
    const up = f.side ?? 1, sink = (f.sink ?? 0.012) * SL;
    return { ...f, sides: [1], P: (a, b) => {
      const s = f.s0 + (f.s1 - f.s0) * a, y0 = up > 0 ? body.top(s) - sink : body.bottom(s) + sink, l = L(a) * SL + sink, g = (A(a) + bend * 57 * (b - 0.5)) * rad;
      return [0, y0 + up * Math.cos(g) * l * b, body.Z(s) - Math.sin(g) * l * b];
    }, lenAt: (a) => L(a) * SL };
  }
  if (f.kind === 'tail') {
    const s = f.s0 ?? 0.985, h = body.at(1).h * (f.root ?? 0.92), cy = body.at(1).cy;
    return { ...f, sides: [1], P: (a, b) => {
      const l = L(a) * SL + (1 - s) * SL, g = (A(a) * (1 + bend * (b - 1))) * rad;                                // (+ up, - down; the lobes sweep back as they grow out)
      return [0, cy + h * (1 - 2 * a) * (1 - 0.0 * b) + Math.sin(g) * l * b, body.Z(s) - Math.cos(g) * l * b];
    }, lenAt: (a) => L(a) * SL };
  }
  // a pair: from a short root on the flank, spread in a plane that points back and out
  const r = body.point(f.s, f.th * Math.PI, 1), root = [r[0] * (f.in ?? 0.86), r[1], r[2]], e1 = norm(f.dir), n0 = norm(cross(e1, [0, 1, 0])), e2 = cross(n0, e1).map((v) => v * 1);
  const up = e2[1] < 0 ? e2.map((v) => -v) : e2, base = (f.base ?? 0.03) * SL, tilt = f.tilt ?? 0;                                       // (tilt: the root line leans, degrees)
  const rt = norm(add([up[0] * Math.cos(tilt * rad), up[1] * Math.cos(tilt * rad), up[2] * Math.cos(tilt * rad)], e1, Math.sin(tilt * rad)));
  return { ...f, sides: [1, -1], P: (a, b, side = 1) => {
    const l = L(a) * SL * b, g = (A(a) * (1 + bend * (b - 1))) * rad, o = add(root, rt, base * (0.5 - a));
    let p = add(add(o, e1, Math.cos(g) * l), up, Math.sin(g) * l);
    p = add(p, n0, -Math.sign(n0[0] || 1) * (f.cup ?? 0) * SL * b * b * -1);
    return [p[0] * side, p[1], p[2]];
  }, lenAt: (a) => L(a) * SL };
}

// Everything as one indexed mesh. `rects`: where each part's picture sits, { body: [x0, y0, x1, y1], … } in 0 … 1 of the atlas.
export function buildMesh(sp, rects, { rings = 60, seg = 40, ray = 16, out = 9, eyeSeg = 20 } = {}) {
  const body = bodyOf(sp), pos = [], uv = [], rig = [], idx = [], uvIn = (r, x, y) => [r[0] + (r[2] - r[0]) * x, r[1] + (r[3] - r[1]) * y];
  const push = (p, t, r) => { pos.push(...p); uv.push(...t); rig.push(...r); return pos.length / 3 - 1; };
  const along = (z) => clamp01((body.z0 - z) / body.total);

  // ---- body: rings close together where the shape changes fast (nose, eye)
  const ss = []; for (let i = 0; i <= rings; i++) { const t = i / rings; ss.push(1.035 * (0.42 * t * t + 0.58 * t) ** 1.12); }
  ss[0] = 0; const R = [];
  for (const s of ss) {
    const ring = [];
    for (let k = 0; k < seg; k++) {                                         // k 0 at the ridge, once round
      const a = (k / seg) * 2 * Math.PI, side = a <= Math.PI ? 1 : -1, th = side > 0 ? a : 2 * Math.PI - a, p = body.point(Math.max(s, 1e-5), th, side);
      ring.push(push(p, uvIn(rects.body, uOf(s), th / Math.PI), [along(p[2]), 0, 0, 0]));
    }
    R.push(ring);
  }
  for (let i = 0; i < rings; i++) for (let k = 0; k < seg; k++) {
    const k1 = (k + 1) % seg, a = R[i][k], b = R[i][k1], c = R[i + 1][k], d = R[i + 1][k1];
    if (i > 0) idx.push(a, b, c); idx.push(b, d, c);
  }
  const bodyEnd = pos.length / 3;

  // ---- eyeballs: a dome set into the head; the pupil and iris are drawn by the material (finish.eyes)
  const eyes = [];
  for (const e of sp.eyes) {
    const p = body.point(e.s, e.th * Math.PI), dp = 1e-3, pa = body.point(e.s + dp, e.th * Math.PI), pb = body.point(e.s, e.th * Math.PI + dp);
    let n = norm(cross(add(pb, p, -1), add(pa, p, -1))); if (n[0] < 0) n = n.map((v) => -v);
    const r = e.r * body.SL, sink = e.sink ?? 0.6, c = add(p, n, -sink * r), axis = norm([n[0], n[1] + (e.up ?? 0), n[2] + (e.fwd ?? 0.12)]);
    const h = norm(cross(axis, [0, 1, 0])), w = norm(cross(h, axis));
    eyes.push({ c, r, axis, h, w, ...e.look, seed: 3 });
    for (const side of [1, -1]) {
      const rows = 6, V = [];
      for (let i = 0; i <= rows; i++) {
        const ph = (i / rows) * 1.45, row = [];
        for (let k = 0; k < (i ? eyeSeg : 1); k++) {
          const a = (k / eyeSeg) * 2 * Math.PI, d = add(add(axis.map((v) => v * Math.cos(ph)), h, Math.sin(ph) * Math.cos(a)), w, Math.sin(ph) * Math.sin(a)), q = add(c, d, r);
          row.push(push([q[0] * side, q[1], q[2]], uvIn(rects.ring, 0.5, 0.5), [along(q[2]), 0, 0, 0]));
        }
        V.push(row);
      }
      const tri = (a, b, d) => (side < 0 ? idx.push(a, b, d) : idx.push(a, d, b));
      for (let k = 0; k < eyeSeg; k++) tri(V[0][0], V[1][k], V[1][(k + 1) % eyeSeg]);
      for (let i = 1; i < rows; i++) for (let k = 0; k < eyeSeg; k++) { const k1 = (k + 1) % eyeSeg; tri(V[i][k], V[i + 1][k], V[i][k1]); tri(V[i][k1], V[i + 1][k], V[i + 1][k1]); }
    }
  }

  const eyesEnd = pos.length / 3;
  // ---- extra skin: barbels (tapering tubes) and a sucker's lip (a flattened ball)
  for (const x of sp.extra ?? []) for (const side of [1, -1]) {
    if (x.kind === 'barbel') {
      const n = 6, V = [], C = [0, 1, 2].map((k) => curve(x.pts.map((p, i) => [i / (x.pts.length - 1), p[k]]))), pts = Array.from({ length: 9 }, (_, i) => [C[0](i / 8) * body.SL, C[1](i / 8) * body.SL, body.Z(C[2](i / 8))]);
      for (let i = 0; i < pts.length; i++) {
        const d = norm(add(pts[Math.min(i + 1, pts.length - 1)], pts[Math.max(i - 1, 0)], -1)), u = norm(cross(d, [0, 1, 0.3])), v = cross(d, u), r = x.r * body.SL * (1 - 0.8 * (i / (pts.length - 1)));
        V.push(Array.from({ length: n }, (_, k) => { const a = (k / n) * 2 * Math.PI, q = add(add(pts[i], u, r * Math.cos(a)), v, r * Math.sin(a)); return push([q[0] * side, q[1], q[2]], uvIn(rects.extra, 0.5, 0.5), [along(q[2]), 0, 0, 0]); }));
      }
      for (let i = 0; i + 1 < V.length; i++) for (let k = 0; k < n; k++) { const k1 = (k + 1) % n, q = [V[i][k], V[i][k1], V[i + 1][k], V[i + 1][k1]]; if (side > 0) idx.push(q[0], q[1], q[2], q[1], q[3], q[2]); else idx.push(q[0], q[2], q[1], q[1], q[2], q[3]); }
    } else if (side > 0) {
      const c = [0, x.y * body.SL, body.Z(x.s)], [a, b, l] = x.r.map((v) => v * body.SL), n = 14, m = 8, V = [];
      for (let i = 0; i <= m; i++) V.push(Array.from({ length: n }, (_, k) => { const ph = (i / m) * Math.PI, t = (k / n) * 2 * Math.PI, q = [c[0] + a * Math.sin(ph) * Math.cos(t), c[1] + b * Math.cos(ph), c[2] + l * Math.sin(ph) * Math.sin(t)]; return push(q, uvIn(rects.extra, 0.5, 0.5), [along(q[2]), 0, 0, 0]); }));
      for (let i = 0; i < m; i++) for (let k = 0; k < n; k++) { const k1 = (k + 1) % n; idx.push(V[i][k], V[i][k1], V[i + 1][k], V[i][k1], V[i + 1][k1], V[i + 1][k]); }
    }
  }

  // ---- fins: both faces of a sheet
  const skinEnd = pos.length / 3, fins = sp.fins.map((f) => finOf(body, f)), finNormals = [];
  for (const f of fins) for (const side of f.sides) for (const face of [1, -1]) {
    const na = Math.max(3, Math.round(ray * (f.fine ?? 1))), G = [], id = f.id;
    for (let i = 0; i <= na; i++) { const row = [], a = i / na; for (let j = 0; j <= out; j++) { const b = (j / out) ** 1.15, p = f.P(a, b, side), q = f.P(a, 0, side); row.push(push(p, uvIn(rects[f.name] ?? rects[f.as], b, a), [along(p[2]), id, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), 2])); } G.push(row); }
    for (let i = 0; i < na; i++) for (let j = 0; j < out; j++) { const a = G[i][j], b = G[i + 1][j], c = G[i][j + 1], d = G[i + 1][j + 1]; if (face > 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d); }
  }

  // ---- smooth normals (each sheet's faces are their own vertices, so the two sides stay apart)
  const N = new Float32Array(pos.length);
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3];
    const u = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]], v = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]], n = cross(u, v);
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) N[i + k] += n[k];
  }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; N[i] /= l; N[i + 1] /= l; N[i + 2] /= l; }
  // the first ring sits on the snout's point: one normal for all of it, straight ahead
  for (let k = 0; k < seg; k++) { N[R[0][k] * 3] = 0; N[R[0][k] * 3 + 1] = 0; N[R[0][k] * 3 + 2] = 1; }
  let z0 = Infinity, z1 = -Infinity; for (let i = 2; i < pos.length; i += 3) { z0 = Math.min(z0, pos[i]); z1 = Math.max(z1, pos[i]); }
  for (let i = 0; i < pos.length / 3; i++) rig[i * 4] = Math.max(0, Math.min(1, (z1 - pos[i * 3 + 2]) / (z1 - z0)));       // (the place along the fish as drawn, tail lobes and all)
  return { pos: new Float32Array(pos), nor: N, uv: new Float32Array(uv), rig: new Float32Array(rig), idx: new Uint32Array(idx), eyes, body, fins, bodyEnd, eyesEnd, skinEnd, len: z1 - z0 };
}
