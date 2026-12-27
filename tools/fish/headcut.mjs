// Cuts a working head into a fish's mesh: a mouth with lips and an inside, gill covers with a free edge and a red chamber under them, and for
// every point of the head how it follows the bones that move (src/util/fishhead.js). Works on any fish mesh, built or scanned: the
// cuts are lines read off a side view, in cm of the mesh (nose at +z, back at +y).
//
//   mesh   { pos, nor, uv, rig, idx }: plain arrays, 3 / 3 / 2 / 4 numbers a point; only points with rig[3] = 0 (skin) are touched
//   H      { mouth: [[z, y], …] the lip line from the corner of the mouth to past the snout, hinge: [z, y] the jaw's joint (quadrate-articular),
//            throat: [z, y] where the mouth ends inside, lip: cm the lips are thick, prot: cm the upper lip slides, drop: cm the floor sinks, noMouth,
//            edge: [[z, y], …] the gill cover's free edge from its upper corner to the throat, pre: [[z, y], …] its hinge (the preopercle), same way,
//            lift: cm the cover stands proud, refine: cm, the longest edge a triangle of the head may keep }
//   →      the mesh with `head` (4 numbers a point) and rig[3] = 5 on the insides, whose uv is [how deep, 0 mouth | 1 gills]
const clamp01 = (t) => (t < 0 ? 0 : t > 1 ? 1 : t), sm = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); }, TAU = Math.PI * 2;

// Signed distance to a line in the side view, positive on its left as one walks along it. `u`: how far along (0 … 1), `end`: beyond an end.
export function lineAt(L, z, y) {
  let best = Infinity, sg = 1, at = 0, end = 0, len = 0, tot = 0;
  for (let i = 0; i + 1 < L.length; i++) tot += Math.hypot(L[i + 1][0] - L[i][0], L[i + 1][1] - L[i][1]);
  for (let i = 0; i + 1 < L.length; i++) {
    const [z0, y0] = L[i], [z1, y1] = L[i + 1], dz = z1 - z0, dy = y1 - y0, l = Math.hypot(dz, dy) || 1e-9, t0 = ((z - z0) * dz + (y - y0) * dy) / (l * l), t = clamp01(t0), d = Math.hypot(z - z0 - t * dz, y - y0 - t * dy);
    if (d < best) { best = d; sg = dz * (y - y0) - dy * (z - z0) >= 0 ? 1 : -1; at = (len + t * l) / tot; end = i === 0 && t0 < 0 ? -1 : i === L.length - 2 && t0 > 1 ? 1 : 0; }
    len += l;
  }
  return { d: best * sg, u: at, end };
}

export function cutHead(mesh, H) {
  const onLine = (z, y) => { for (let k = 0; k < 14; k++) { const l = lineAt(H.mouth, z, y); if (l.end < 0) return H.mouth[0][1]; y -= l.d; } return y; };
  const pos = Array.from(mesh.pos), uv = Array.from(mesh.uv), rig = Array.from(mesh.rig), nor = Array.from(mesh.nor); let idx = Array.from(mesh.idx);
  const n0 = pos.length / 3, P = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], own = mesh.bodyEnd ?? n0, skin = (i) => (i < own || i >= n0) && Math.round(rig[i * 4 + 3]) === 0;       // (a built fish's eyes and barbels are not cut)
  const lerpPoint = (a, b, t) => { const j = pos.length / 3; for (const [A, n] of [[pos, 3], [uv, 2], [rig, 4], [nor, 3]]) for (let k = 0; k < n; k++) A.push(A[a * n + k] + (A[b * n + k] - A[a * n + k]) * t); return j; };
  const back = Math.min(...H.edge.map((p) => p[0])), inHead = (i) => pos[i * 3 + 2] > back - 0.06 * H.unit;

  // Splits every edge `pick` names (it answers with the place along it, or 0) and closes the triangles round the new points.
  const split = (pick) => {
    const cut = new Map(), out = []; let made = 0;
    const mid = (a, b) => { const lo = Math.min(a, b), hi = Math.max(a, b), k = lo * 4294967 + hi; if (!cut.has(k)) { const t = pick(lo, hi); cut.set(k, t > 0 && t < 1 ? (made++, lerpPoint(lo, hi, t)) : -1); } return cut.get(k); };
    for (let t = 0; t < idx.length; t += 3) {
      const v = [idx[t], idx[t + 1], idx[t + 2]], m = [mid(v[0], v[1]), mid(v[1], v[2]), mid(v[2], v[0])], c = m.filter((x) => x >= 0).length;
      if (!c) out.push(...v);
      else if (c === 3) out.push(v[0], m[0], m[2], m[0], v[1], m[1], m[2], m[1], v[2], m[0], m[1], m[2]);
      else { const r = c === 1 ? m.findIndex((x) => x >= 0) : (m.findIndex((x) => x < 0) + 1) % 3, [a, b, d] = [v[r], v[(r + 1) % 3], v[(r + 2) % 3]], ab = m[r], bd = m[(r + 1) % 3]; if (c === 1) out.push(a, ab, d, ab, b, d); else out.push(ab, b, bd, a, ab, bd, a, bd, d); }
    }
    idx = out; return made;
  };
  const len = (a, b) => Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]);
  // Near a cut the mesh must be fine enough to be a lip or a rim; `refine` near the lines, three times that elsewhere on the head.
  const cuts = [...(H.noMouth ? [] : [{ L: H.mouth, kind: 'mouth' }]), { L: H.edge, kind: 'gill' }];
  const near = (i) => Math.min(Math.abs(lineAt(H.pre, pos[i * 3 + 2], pos[i * 3 + 1]).d) / 2.6, ...cuts.map((c) => Math.abs(lineAt(c.L, pos[i * 3 + 2], pos[i * 3 + 1]).d) / (c.kind === 'mouth' ? 1 : 1.8)));
  for (let k = 0; k < 6; k++) { const N = new Map(), nr = (i) => { if (!N.has(i)) N.set(i, near(i)); return N.get(i); }; if (!split((a, b) => (skin(a) && skin(b) && inHead(a) && inHead(b) && len(a, b) > H.refine * (Math.min(nr(a), nr(b)) < 4 * H.refine ? 1 : 3.2) ? 0.5 : 0))) break; }

  // ---- small holes a scan came with are closed
  if (H.cleft) {
    const K = (i) => `${Math.round(pos[i * 3] * 5e3)},${Math.round(pos[i * 3 + 1] * 5e3)},${Math.round(pos[i * 3 + 2] * 5e3)}`, E = new Map(), next = new Map();
    for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = idx[t + k], b = idx[t + (k + 1) % 3]; if (skin(a) && skin(b) && K(a) !== K(b)) E.set(`${K(a)}_${K(b)}`, [a, b]); }
    for (const [e, [a, b]] of E) if (!E.has(`${K(b)}_${K(a)}`)) next.set(K(b), [K(a), b]);
    while (next.size) { const s0 = next.keys().next().value, loop = []; let q = s0, l = 0; while (next.has(q) && loop.length < 60) { const [n, i] = next.get(q); next.delete(q); if (loop.length) l += len(loop[loop.length - 1], i); loop.push(i); q = n; } if (q === s0 && loop.length > 2 && l < 0.09 * H.unit) for (let k = 1; k + 1 < loop.length; k++) idx.push(loop[0], loop[k], loop[k + 1]); }
  }

  // ---- a scanned mouth has a cleft of its own, whose folded walls would come out as shards. So the strip where the lips meet is taken out whole (a wedge from the
  // corner of the mouth, H.cleft wide each way), the folds that hung from it go with it, and the two clean edges are drawn together again: they are the lips
  const PK = (i) => `${Math.round(pos[i * 3] * 5e3)},${Math.round(pos[i * 3 + 1] * 5e3)},${Math.round(pos[i * 3 + 2] * 5e3)}`, rim = new Set();
  if (H.cleft && !H.noMouth) {
    const h1 = H.cleft, mz = H.mouth[0][0], line = (i) => lineAt(H.mouth, pos[i * 3 + 2], pos[i * 3 + 1]), wide = (u) => h1 * (0.12 + 0.88 * sm(0, 0.3, u)), D = new Map(), d = (i) => { if (!D.has(i)) D.set(i, line(i)); return D.get(i); };
    const out = (i) => { const l = d(i); return l.end < 0 ? Math.hypot(l.d, 0) + 1e-3 * h1 - 0.12 * h1 * (Math.abs(l.d) < 0.12 * h1 ? 0.99 : 0) : Math.abs(l.d) - wide(l.u); };       // (below 0: in the strip)
    split((a2, b2) => { if (!skin(a2) || !skin(b2) || !inHead(a2) || !inHead(b2)) return 0; const A = d(a2).end < 0 ? 1 : out(a2), B = d(b2).end < 0 ? 1 : out(b2); if (A * B >= 0) return 0; const t = A / (A - B); return Math.min(0.97, Math.max(0.03, t)); });
    split((a2, b2) => { if (!skin(a2) || !skin(b2) || !inHead(a2) || !inHead(b2)) return 0; const A = d(a2), B = d(b2); if (A.end < 0 || B.end < 0 || A.d * B.d >= 0 || Math.abs(A.d) < 0.5 * wide(A.u) || Math.abs(B.d) < 0.5 * wide(B.u)) return 0; return A.d / (A.d - B.d); });
    const inStrip = (v) => { const z = (pos[v[0] * 3 + 2] + pos[v[1] * 3 + 2] + pos[v[2] * 3 + 2]) / 3, y = (pos[v[0] * 3 + 1] + pos[v[1] * 3 + 1] + pos[v[2] * 3 + 1]) / 3, l = lineAt(H.mouth, z, y); return skin(v[0]) && l.end >= 0 && Math.abs(l.d) < wide(l.u); };
    let left = []; for (let t = 0; t < idx.length; t += 3) { const v = [idx[t], idx[t + 1], idx[t + 2]]; if (!inStrip(v)) left.push(...v); }
    // (`sink`: where the scan's folds hang on to the cheek, whatever lies well inside the outermost skin of its direction goes too)
    if (H.sink) {
      const A = mz - 0.3 * h1, mid = (t) => [0, 1, 2].map((k) => (pos[left[t] * 3 + k] + pos[left[t + 1] * 3 + k] + pos[left[t + 2] * 3 + k]) / 3), bin = (c, l) => `${Math.floor((Math.atan2(c[0], Math.max(c[2] - A, 0)) / Math.PI + 0.5) * 17.999)},${Math.round(l.d / h1)}`, far1 = new Map(), info = [];
      for (let t = 0; t < left.length; t += 3) { const c = mid(t), l = lineAt(H.mouth, c[2], c[1]); if (!skin(left[t]) || c[2] < A || Math.abs(l.d) > (H.sinkTo ?? 1.45) * h1) { info.push(null); continue; } const b = bin(c, l), r = Math.hypot(c[0], c[2] - A); info.push([b, r]); far1.set(b, Math.max(far1.get(b) ?? 0, r)); }
      left = left.filter((_, i) => { const f = info[Math.floor(i / 3)]; return !f || f[1] > H.sink * far1.get(f[0]); });
    }
    const up2 = new Map(), find = (q) => { while (up2.get(q) !== q) { up2.set(q, up2.get(up2.get(q))); q = up2.get(q); } return q; }, KK = new Map(), pk1 = (i) => { if (!KK.has(i)) KK.set(i, PK(i)); return KK.get(i); };
    for (const i of left) if (!up2.has(pk1(i))) up2.set(pk1(i), pk1(i)); for (let t = 0; t < left.length; t += 3) for (const k of [1, 2]) { const a2 = find(pk1(left[t])), b2 = find(pk1(left[t + k])); if (a2 !== b2) up2.set(a2, b2); }
    const far = new Set(); for (const i of left) if (!skin(i) || pos[i * 3 + 2] < mz - 0.16 * H.unit || (H.eyes ?? []).some((e) => Math.abs(pos[i * 3]) > (H.sink ? 0.035 * H.unit : 0) && Math.hypot(pos[i * 3 + 2] - e.at[0], pos[i * 3 + 1] - e.at[1]) < 1.3 * e.r)) far.add(find(pk1(i)));
    idx = []; for (let t = 0; t < left.length; t += 3) if (far.has(find(pk1(left[t])))) idx.push(left[t], left[t + 1], left[t + 2]);
    // the edges the strip left: every one by place that has a triangle on one side only
    const E = new Map(), at = new Map(), nb = new Map(), near1 = (i) => Math.abs(d(i).d) < 1.8 * h1 && pos[i * 3 + 2] > mz - 0.6 * h1;
    for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const a2 = idx[t + k], b2 = idx[t + (k + 1) % 3], A = pk1(a2), B = pk1(b2); for (const [q, i] of [[A, a2], [B, b2]]) { if (!at.has(q)) at.set(q, new Set()); at.get(q).add(i); } if (A === B) continue; const e = A < B ? `${A}_${B}` : `${B}_${A}`; if (!E.has(e)) E.set(e, []); E.get(e).push([a2, b2]); }
    // (walked as loops: the longest is the mouth, one loop round it or one a lip; any other is a hole where the skin dipped into the strip, and is closed)
    const step = new Map(), loops = []; for (const l of E.values()) if (l.length === 1) { const [a2, b2] = l[0]; if (near1(a2) && near1(b2)) { const q = pk1(b2); (step.get(q) ?? step.set(q, []).get(q)).push([pk1(a2), b2, a2]); } }
    for (const q0 of [...step.keys()]) while (step.get(q0)?.length) { const way = [], seen = new Map([[q0, 0]]); let q = q0; while (step.get(q)?.length) { const e = step.get(q).pop(); way.push(e); q = e[0]; if (seen.has(q)) { const lp = way.splice(seen.get(q)); for (const [k, v] of seen) if (v > way.length) seen.delete(k); loops.push({ lp, l: lp.reduce((m, [, b2, a2]) => m + len(a2, b2), 0) }); } else seen.set(q, way.length); } if (way.length) loops.push({ lp: way, l: Infinity }); }
    const shut = new Set(), ups = (o) => o.lp.reduce((m, [, b2]) => m + (d(b2).d >= 0 ? 1 : 0), 0) / o.lp.length, byLen = loops.filter((o) => o.l < Infinity).sort((p, q) => q.l - p.l), lip0 = byLen[0], lip1 = lip0 && (ups(lip0) > 0.9 || ups(lip0) < 0.1) ? byLen.slice(1).find((o) => ups(o) > 0.5 !== ups(lip0) > 0.5) : null;
    for (const o of byLen) if (o !== lip0 && o !== lip1) {      // (zipped along its narrow side: always the shortest new edge first)
      const w = o.lp.map(([, b2]) => b2); for (const [, b2, a2] of o.lp) shut.add(`${pk1(b2)}_${pk1(a2)}`);
      while (w.length > 2) { let k = 0, m = Infinity; for (let i = 0; i < w.length; i++) { const l = len(w[(i + w.length - 1) % w.length], w[(i + 1) % w.length]); if (l < m) { m = l; k = i; } } idx.push(w[(k + w.length - 1) % w.length], w[k], w[(k + 1) % w.length]); w.splice(k, 1); }
    }
    for (const l of E.values()) if (l.length === 1) { const [a2, b2] = l[0]; if (!near1(a2) || !near1(b2) || shut.has(`${pk1(b2)}_${pk1(a2)}`)) continue; const A = pk1(a2), B = pk1(b2); (nb.get(A) ?? nb.set(A, new Set()).get(A)).add(B); (nb.get(B) ?? nb.set(B, new Set()).get(B)).add(A); }
    const pl = new Map(), sgn = new Map(); for (const q of nb.keys()) { const i = [...at.get(q)][0]; pl.set(q, P(i)); sgn.set(q, d(i).d >= 0 ? 1 : -1); }
    for (let k = 0; k < 12; k++) { const nx = new Map(); for (const [q, p] of pl) { const n = [...nb.get(q)].filter((o) => sgn.get(o) === sgn.get(q)); nx.set(q, n.length < 2 ? p : p.map((v, j) => v * 0.5 + (0.5 * n.reduce((m, o) => m + pl.get(o)[j], 0)) / n.length)); } for (const [q, p] of nx) pl.set(q, p); }
    // (both lips on one curve seen from above, or a slit shows between them when the mouth is shut)
    { const NB = 24, sum = [new Float64Array(NB), new Float64Array(NB)], cnt = [new Float64Array(NB), new Float64Array(NB)], A = mz - 0.3 * h1, an = (p) => Math.min(NB - 1, Math.floor((Math.atan2(Math.abs(p[0]), Math.max(p[2] - A, 1e-6)) / (Math.PI / 2)) * NB)), ra = (p) => Math.hypot(p[0], p[2] - A);
      for (const [q, p] of pl) { const s = sgn.get(q) > 0 ? 0 : 1, b = an(p); sum[s][b] += ra(p); cnt[s][b]++; }
      const R = Array.from({ length: NB }, (_, b) => (cnt[0][b] && cnt[1][b] ? 0.5 * (sum[0][b] / cnt[0][b] + sum[1][b] / cnt[1][b]) : 0)), at2 = (x) => { const i = Math.floor(x), f = x - i, a = R[Math.max(0, Math.min(NB - 1, i))], b = R[Math.max(0, Math.min(NB - 1, i + 1))]; return a && b ? a + (b - a) * f : a || b; };
      for (const [q, p] of pl) { const x = (Math.atan2(Math.abs(p[0]), Math.max(p[2] - A, 1e-6)) / (Math.PI / 2)) * NB - 0.5, r = at2(x), k = r / Math.max(ra(p), 1e-6); if (r && k > 0.6 && k < 1.6) pl.set(q, [p[0] * k, p[1], A + (p[2] - A) * k]); } }
    // (straight up or down onto the lip line; its distance is measured square to it, so a slanting line takes a few steps)
    // (the skin beyond follows the edges, less and less: each point goes as far as its neighbours do on average, or it would fold over beside the lip)
    const go = new Map(), rimAt = new Set(pl.keys()); for (const [q, p] of pl) { const y = onLine(p[2], p[1]), w = P([...at.get(q)][0]); go.set(q, [p[0] - w[0], y + sgn.get(q) * H.refine * 0.015 - w[1], p[2] - w[2]]); }
    const ring = new Map(); for (let t = 0; t < idx.length; t += 3) { const K = [0, 1, 2].map((k) => pk1(idx[t + k])); for (let k = 0; k < 3; k++) { const r = ring.get(K[k]) ?? ring.set(K[k], new Set()).get(K[k]); r.add(K[(k + 1) % 3]); r.add(K[(k + 2) % 3]); } }
    const soft = []; for (const [q, is] of at) if (!rimAt.has(q)) { const i = [...is][0]; if (!skin(i) || !inHead(i)) continue; const l = d(i), a2 = Math.abs(l.d), w = wide(l.u); if (pos[i * 3 + 2] > mz - 3 * h1 && a2 < 7 * h1) { soft.push(q); go.set(q, [0, l.end >= 0 && a2 < 5 * w ? -Math.sign(l.d) * w * (1 - sm(w, 5 * w, a2)) : 0, 0]); } }
    for (let k = 0; k < 60; k++) for (const q of soft) { const g = go.get(q); g[0] = g[1] = g[2] = 0; const r = ring.get(q); if (!r) continue; for (const o of r) { const v = go.get(o); if (v) for (let j = 0; j < 3; j++) g[j] += v[j] / r.size; } }
    for (const [q, g] of go) for (const i of at.get(q)) { for (let j = 0; j < 3; j++) pos[i * 3 + j] += g[j]; if (rimAt.has(q)) rim.add(i); }
  }

  // ---- the cuts: edges that cross a line are split on it, then the points on it are doubled, one copy for each side
  const lips = [];
  for (const c of cuts) {
    if (c.kind === 'mouth' && rim.size) { const F = []; lips.push({ ...c, on: () => false, twin: new Map(), tips: new Set(), f: (i) => (F[i] ??= lineAt(c.L, pos[i * 3 + 2], pos[i * 3 + 1])) }); continue; }
    const F = [], f = (i) => (F[i] ??= lineAt(c.L, pos[i * 3 + 2], pos[i * 3 + 1])), eps = H.refine * 0.12;
    split((a, b) => { if (!skin(a) || !skin(b)) return 0; const A = f(a), B = f(b); if (Math.abs(A.d) < eps || Math.abs(B.d) < eps || A.d * B.d >= 0 || (A.end && B.end) || Math.abs(A.d) + Math.abs(B.d) > 2.2 * len(a, b)) return 0; return A.d / (A.d - B.d); });
    const on = (i) => skin(i) && Math.abs(f(i).d) < eps * 1.001 && !f(i).end && (c.kind === 'mouth' || Math.abs(pos[i * 3]) > (H.isthmus ?? 0)), twin = new Map();
    // (a slit's own ends stay one point, or the skin would tear there: an end has a single neighbour on the line, counted by place, for a picture's seam doubles points)
    const at = (i) => `${Math.round(pos[i * 3] * 2e4)},${Math.round(pos[i * 3 + 1] * 2e4)},${Math.round(pos[i * 3 + 2] * 2e4)}`, nb = new Map(), tips = new Set(), all = [];
    for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = idx[t + k], b = idx[t + (k + 1) % 3]; if (a !== b && on(a) && on(b)) { const A = at(a), B = at(b); all.push(a, b); if (A !== B) { (nb.get(A) ?? nb.set(A, new Set()).get(A)).add(B); (nb.get(B) ?? nb.set(B, new Set()).get(B)).add(A); } } }
    for (const i of all) if ((nb.get(at(i))?.size ?? 0) < 2 && (f(i).u < 0.25 || (c.kind === 'gill' && f(i).u > 0.7))) tips.add(i);
    const cut = (i) => on(i) && !tips.has(i) && (nb.has(at(i)) || c.kind === 'mouth');
    const near2 = new Map(), place = new Map(); for (const i of all) { near2.set(i, at(i)); place.set(at(i), P(i)); }
    for (let t = 0; t < idx.length; t += 3) {
      const v = [idx[t], idx[t + 1], idx[t + 2]]; if (!v.some(cut)) continue;
      const s = v.reduce((m, i) => (on(i) ? m : m + f(i).d), 0);
      if (s < 0) for (let k = 0; k < 3; k++) if (cut(v[k])) { if (!twin.has(v[k])) { const j = lerpPoint(v[k], v[k], 0); F[j] = f(v[k]); twin.set(v[k], j); } idx[t + k] = twin.get(v[k]); }
    }
    // (the edge is drawn even: each point of it goes half way to the middle of its two neighbours, a few times)
    for (let k = 0; k < 6; k++) { const next = new Map(); for (const [key, p] of place) { const n = [...(nb.get(key) ?? [])]; next.set(key, n.length !== 2 ? p : p.map((v, q) => v * 0.5 + 0.25 * (place.get(n[0])[q] + place.get(n[1])[q]))); } for (const [key, p] of next) place.set(key, p); }
    for (const [i, key] of near2) for (const j of [i, twin.get(i)]) if (j != null) place.get(key).forEach((v, q) => { pos[j * 3 + q] = v; });
    lips.push({ ...c, on, twin, f, tips });
  }
  const M = lips.find((c) => c.kind === 'mouth'), G = lips.find((c) => c.kind === 'gill');
  const lower = new Set(M ? M.twin.values() : []), behind = new Set(G.twin.values()), nSkin = pos.length / 3, W = new Float32Array(nSkin * 4);

  // ---- how each point follows the bones
  const [hz, hy] = H.hinge, corner = M ? H.mouth[0] : H.hinge, tip = M ? H.mouth[H.mouth.length - 1] : null, jawLen = M ? Math.max(corner[0] - hz, 0.2 * H.unit) : 1, mouthLen = M ? tip[0] - corner[0] : 1;
  const base = Math.atan2(corner[1] - hy, corner[0] - hz), isJaw = (i, d) => lower.has(i) || (d < 0 && !M?.on(i));
  const lowest = Math.min(...H.edge.map((p) => p[1])), room = roomOf(pos, nSkin, (i) => skin(i) && inHead(i));
  for (let i = 0; i < nSkin; i++) {
    if (!skin(i) || !inHead(i)) continue;
    const [x, y, z] = P(i), l = M ? M.f(i) : null, ax = Math.abs(x);
    if (M) {
      const r = Math.hypot(z - hz, y - hy); let a = base - Math.atan2(y - hy, z - hz); if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU;       // (0 toward the corner of the mouth, + toward the throat)
      const past = z - corner[0], under = isJaw(i, l.d), far = sm(0, 0.35 * jawLen, r), cheek = sm(-0.5, 0.35, a), c0 = sm(-0.5, 0.35, 0);          // (the skin of cheek and throat stretches between jaw and skull)
      let w = past <= 0 ? cheek : under ? Math.max(cheek, c0 + (1 - c0) * sm(0, 0.35 * mouthLen, past)) : cheek * (1 - sm(0, 0.4 * mouthLen, past));
      if (a > 0) w *= 1 - sm(0.95, 2.0, a);
      W[i * 4] = w * far;
      if (H.prot && !under) W[i * 4 + 2] = H.prot * (1 - sm(0.2 * H.lip, 4.5 * H.lip, Math.max(l.d, 0))) * sm(0, 0.5 * mouthLen, past);
    }
    { const fl = (z - hz + 0.02 * H.unit) / (0.11 * H.unit); W[i * 4 + 3] = H.drop * Math.exp(-fl * fl) * sm(0, 1, (hy - y) / (0.09 * H.unit)) * (M && z > corner[0] && !isJaw(i, l.d) ? 0 : 1); }
    // the gill cover: how far behind its hinge, nothing past the free edge; it fades out toward the midline of the throat and round its upper corner
    const e = G.f(i), pr = lineAt(H.pre, z, y);
    if (!behind.has(i) && (e.d > 0 || G.on(i)) && pr.d < 0) W[i * 4 + 1] = Math.min(-pr.d, 0.5 * H.unit) * sm(0, 0.4 * (H.edge[0][1] - lowest), H.edge[0][1] - y) * sm(0.004 * H.unit, 0.1 * H.unit, ax) * (e.end < 0 ? 0 : 1);
  }
  // ---- lips and rims: skin beside the mouth swells into a lip, the cover's edge stands proud and reaches back over the body, which dips under it
  const nrm = smoothNormals(pos, idx, nSkin), was = pos.slice(0, nSkin * 3), P0 = (i) => [was[i * 3], was[i * 3 + 1], was[i * 3 + 2]];
  for (let i = 0; i < nSkin; i++) {
    if (!skin(i) || !inHead(i)) continue;
    let o = 0, bz = 0;
    if (M) { const l = M.f(i), d = Math.abs(l.d), past = pos[i * 3 + 2] - corner[0]; if (past > -H.lip) { const r = d / H.lip, k = sm(-H.lip, 0.4 * mouthLen, past); o += H.lip * k * (r < 1 ? 0.5 * Math.sqrt(Math.max(0, 1 - (1 - r) ** 2)) : 0.5 * Math.exp(-(((r - 1) * 1.3) ** 2))); } }
    const e = G.f(i); if (!e.end) { const cover = !behind.has(i) && (e.d > 0 || G.on(i)), k = sm(0, 0.12, e.u) * (1 - sm(0.85, 1, e.u)), r = Math.abs(e.d); if (cover) { o += H.lift * k * (1 - sm(0, 9 * H.lift, r)); bz = -1.6 * H.lift * k * (1 - sm(0, 5 * H.lift, r)); } else o -= 0.8 * H.lift * k * (1 - sm(0, 7 * H.lift, r)); }
    { const q = lineAt(H.pre, pos[i * 3 + 2], pos[i * 3 + 1]); if (!q.end) o -= 0.5 * H.lift * Math.exp(-((q.d / (0.014 * H.unit)) ** 2)) * sm(0, 0.15, q.u) * (1 - sm(0.8, 1, q.u)); }       // (the groove behind the cheek)
    for (const b of H.eyes ?? []) { const d = Math.hypot(pos[i * 3 + 2] - b.at[0], pos[i * 3 + 1] - b.at[1]) / b.r; if (d < 1.9 && Math.abs(pos[i * 3]) > 0.3 * b.r) o += 0.5 * H.lift * Math.exp(-(((d - 1.15) / 0.24) ** 2)); }                              // (the ring of bones round the eye)
    for (let k = 0; k < 3; k++) if (k !== 1 || !rim.has(i)) pos[i * 3 + k] += nrm[i * 3 + k] * o;      // (the lips' own edges stay together: swollen apart, a shut mouth stood open by half a per cent of the fish)
    pos[i * 3 + 2] += bz;
    if (rim.has(i)) pos[i * 3 + 1] = onLine(pos[i * 3 + 2], pos[i * 3 + 1]) + (M.f(i).d < 0 ? -1 : 1) * H.refine * 0.015;
  }

  // the hidden back of an eyeball is pressed flat (a small fish's eyes are so big that they would show inside its open mouth)
  if (mesh.eyes && mesh.eyesEnd != null) for (let i = mesh.bodyEnd; i < mesh.eyesEnd; i++) for (const e of mesh.eyes) {
    const g = pos[i * 3] < 0 ? -1 : 1, A = [e.axis[0] * g, e.axis[1], e.axis[2]], C = [e.c[0] * g, e.c[1], e.c[2]], d = [0, 1, 2].map((k) => pos[i * 3 + k] - C[k]), h = d[0] * A[0] + d[1] * A[1] + d[2] * A[2];
    if (Math.hypot(...d) < e.r * 1.01 && h < -0.1 * e.r) for (let k = 0; k < 3; k++) pos[i * 3 + k] -= A[k] * (h + 0.1 * e.r);
  }

  // barbels hang on the lip they grow from
  if (mesh.eyesEnd != null && mesh.eyesEnd < mesh.skinEnd) {
    const up = new Map(), find = (i) => { while (up.has(i) && up.get(i) !== i) i = up.get(i); return i; }, ex = (i) => i >= mesh.eyesEnd && i < mesh.skinEnd;
    for (let i = mesh.eyesEnd; i < mesh.skinEnd; i++) up.set(i, i);
    for (let t = 0; t < idx.length; t += 3) if (ex(idx[t])) for (const k of [1, 2]) { const a = find(idx[t]), b = find(idx[t + k]); if (a !== b) up.set(a, b); }
    const best = new Map(); for (let i = mesh.eyesEnd; i < mesh.skinEnd; i++) { const r = find(i); let b = best.get(r) ?? { d: Infinity }; for (let j = 0; j < nSkin; j++) if (skin(j) && inHead(j)) { const d = (pos[i * 3] - pos[j * 3]) ** 2 + (pos[i * 3 + 1] - pos[j * 3 + 1]) ** 2 + (pos[i * 3 + 2] - pos[j * 3 + 2]) ** 2; if (d < b.d) b = { d, j }; } best.set(r, b); }
    for (let i = mesh.eyesEnd; i < mesh.skinEnd; i++) { const { j } = best.get(find(i)); W[i * 4] = W[j * 4]; W[i * 4 + 2] = W[j * 4 + 2]; W[i * 4 + 3] = W[j * 4 + 3]; }
  }

  // ---- the insides: from every edge of a cut the skin turns in and runs to the same place from both sides, so mouth and gill chamber are closed bags
  const head = Array.from(W), inside = (p, depth, kind, w) => { pos.push(...room(p, 1 - 0.13 * sm(0, 0.35, depth))); uv.push(depth, kind); nor.push(0, 0, 1); rig.push(0, 0, 0, 5); head.push(...w); return pos.length / 3 - 1; };
  const line = (c, steps, path) => {
    const made = new Map(), ring = (i) => { if (!made.has(i)) made.set(i, path(i, steps)); return made.get(i); }, count = new Map(), ends = new Set([...c.on.all]);
    const key = (a, b) => `${Math.min(a, b)}_${Math.max(a, b)}`, pk = (a, b) => { const A = PK(a), B = PK(b); return A < B ? `@${A}_${B}` : `@${B}_${A}`; };      // (by place too: a picture's seam is no edge)
    for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) { const a = idx[t + k], b = idx[t + (k + 1) % 3]; if (ends.has(a) && ends.has(b)) { count.set(key(a, b), (count.get(key(a, b)) ?? 0) + 1); if (rim.has(a) && rim.has(b)) { const q = pk(a, b); count.set(q, (count.get(q) ?? 0) + 1); } } }
    const add = [];
    for (let t = 0; t < idx.length; t += 3) for (let k = 0; k < 3; k++) {
      const a = idx[t + k], b = idx[t + (k + 1) % 3]; if (!ends.has(a) || !ends.has(b) || count.get(key(a, b)) !== 1 || (rim.has(a) && rim.has(b) && count.get(pk(a, b)) !== 1)) continue;
      const A = ring(a), B = ring(b); for (let j = 0; j < steps; j++) add.push(B[j], A[j], A[j + 1], B[j], A[j + 1], B[j + 1]);
    }
    for (const v of add) idx.push(v);
  };
  for (const c of lips) c.on.all = [...c.twin.keys(), ...c.twin.values(), ...c.tips, ...(c.kind === 'mouth' ? rim : [])];
  if (M) {
    const [tz, ty] = H.throat, arch = H.arch ?? 0.03 * H.unit;
    line(M, 6, (i, n) => { const p = P(i), dn = lower.has(i) || (rim.has(i) && M.f(i).d < 0), w = [0, 1, 2, 3].map((k) => W[i * 4 + k]); return Array.from({ length: n + 1 }, (_, j) => { const t = j / n, q = t ** 1.15, wall = 1 - 0.18 * sm(0, 0.25, t); return inside([p[0] * wall * Math.sqrt(1 - q * q), p[1] + (ty - p[1]) * q + (M.tips.has(i) ? 0 : dn ? -1 : 1) * arch * Math.sin(Math.PI * Math.min(1, t * 1.15) ** 0.8) * Math.min(1, 1.2 - t), p[2] + (tz - p[2]) * q - (j ? 0.12 * H.lip : 0)], t, 0, [w[0] * (1 - q), 0, w[2] * (1 - sm(0, 0.6, t)), dn ? w[3] * (1 - q) + H.drop * 0.6 * Math.sin(Math.PI * q) : 0]); }); });
  }
  line(G, 5, (i, n) => { const p1 = P(i), p0 = P0(i), bd = behind.has(i), w = W[i * 4 + 1], e = G.f(i), k = sm(0, 0.15, e.u) * (1 - 0.5 * sm(0.8, 1, e.u)), l = Math.hypot(p0[0], Math.min(p0[1] - H.yc, 0) * 0.6) || 1, nx = p0[0] / l, ny = (Math.min(p0[1] - H.yc, 0) * 0.6) / l; return Array.from({ length: n + 1 }, (_, j) => { const t = j / n, p = p1.map((v, q) => v + (p0[q] - v) * t), deep = 0.105 * H.unit * k * t, inn = (0.035 * H.unit * t + (bd ? 0.022 : 0.004) * H.unit * Math.sin(Math.PI * t)) * k; return inside([p[0] - nx * inn, p[1] - ny * inn, p[2] + deep], t, 1, [0, bd ? 0 : Math.max(0, w - deep) * (1 - t), 0, 0]); }); });

  const N = smoothNormals(pos, idx, pos.length / 3), keep = (i) => i < n0 && !(skin(i) && inHead(i));
  for (let i = 0; i < pos.length / 3; i++) if (!keep(i)) for (let k = 0; k < 3; k++) nor[i * 3 + k] = N[i * 3 + k];
  const zs = [Infinity, -Infinity]; for (let i = 0; i < n0; i++) { zs[0] = Math.min(zs[0], pos[i * 3 + 2]); zs[1] = Math.max(zs[1], pos[i * 3 + 2]); }
  for (let i = nSkin; i < pos.length / 3; i++) rig[i * 4] = clamp01((zs[1] - pos[i * 3 + 2]) / (zs[1] - zs[0]));
  return { ...mesh, pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), rig: new Float32Array(rig), idx: new Uint32Array(idx), head: new Float32Array(head), headInfo: { hinge: [+hy.toFixed(4), +hz.toFixed(4)], yc: +H.yc.toFixed(4), unit: +H.unit.toFixed(3) }, cut: { lower: [...lower], behind: [...behind], mouth: M ? M.on.all : [], gill: G.on.all, nSkin } };
}

// How far out the skin of the head stands, by place along it and direction round its axis: room(p, k) moves a point that lies past k of the way to the skin back in.
// (The insides are laid out by rule, a head narrows to the snout: unchecked, a gill chamber came out beside the eye and a palate through the chin.)
function roomOf(pos, n, use) {
  const NZ = 40, NA = 24; let z0 = Infinity, z1 = -Infinity; for (let i = 0; i < n; i++) if (use(i)) { z0 = Math.min(z0, pos[i * 3 + 2]); z1 = Math.max(z1, pos[i * 3 + 2]); }
  const bz = (z) => Math.max(0, Math.min(NZ - 1, Math.floor(((z - z0) / (z1 - z0)) * NZ))), lo = new Float64Array(NZ).fill(Infinity), hi = new Float64Array(NZ).fill(-Infinity), R = new Float64Array(NZ * NA).fill(Infinity);
  for (let i = 0; i < n; i++) if (use(i)) { const b = bz(pos[i * 3 + 2]); lo[b] = Math.min(lo[b], pos[i * 3 + 1]); hi[b] = Math.max(hi[b], pos[i * 3 + 1]); }
  for (let b = 1; b < NZ; b++) if (!(hi[b] >= lo[b])) { hi[b] = hi[b - 1]; lo[b] = lo[b - 1]; }
  const ax = (b) => (lo[b] + hi[b]) / 2, an = (x, y) => Math.max(0, Math.min(NA - 1, Math.floor((Math.atan2(Math.abs(x), y) / Math.PI) * NA)));
  for (let i = 0; i < n; i++) if (use(i)) { const b = bz(pos[i * 3 + 2]), y = pos[i * 3 + 1] - ax(b), k = b * NA + an(pos[i * 3], y); R[k] = Math.min(R[k], Math.hypot(pos[i * 3], y)); }
  // (an empty direction takes the nearest filled one's)
  for (let b = 0; b < NZ; b++) for (let pass = 0; pass < NA; pass++) for (let a = 0; a < NA; a++) if (!Number.isFinite(R[b * NA + a])) { const q = Math.min(a ? R[b * NA + a - 1] : Infinity, a < NA - 1 ? R[b * NA + a + 1] : Infinity); if (Number.isFinite(q)) R[b * NA + a] = q; }
  return ([x, y, z], k) => { if (k >= 0.999) return [x, y, z]; const b = bz(z), c = ax(b), r = Math.hypot(x, y - c), a = an(x, y - c); let m = Infinity; for (const q of [b - 1, b, b + 1]) if (q >= 0 && q < NZ) m = Math.min(m, R[q * NA + a]); const f = Math.min(1, (k * m) / Math.max(r, 1e-9)); return [x * f, c + (y - c) * f, z]; };
}

// Normals smooth over points that share a place (a picture's seam), but not over a cut: its two sides move apart. (The sides of a cut are told apart by the
// triangles' own points: two points at one place join only when neither lies on an open edge of the other's side.)
export function smoothNormals(pos, idx, n) {
  const N = new Float32Array(n * 3), key = (i) => `${Math.round(pos[i * 3] * 2e4)},${Math.round(pos[i * 3 + 1] * 2e4)},${Math.round(pos[i * 3 + 2] * 2e4)}`, own = new Float32Array(n * 3);
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3]; if (a >= n * 3 || b >= n * 3 || c >= n * 3) continue;
    const u = [pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]], v = [pos[c] - pos[a], pos[c + 1] - pos[a + 1], pos[c + 2] - pos[a + 2]], q = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const i of [a, b, c]) for (let k = 0; k < 3; k++) own[i + k] += q[k];
  }
  const at = new Map(); for (let i = 0; i < n; i++) { const k = key(i); if (!at.has(k)) at.set(k, []); at.get(k).push(i); }
  for (const g of at.values()) for (const i of g) {
    const li = Math.hypot(own[i * 3], own[i * 3 + 1], own[i * 3 + 2]) || 1e-12, s = [0, 0, 0];
    for (const j of g) { const lj = Math.hypot(own[j * 3], own[j * 3 + 1], own[j * 3 + 2]) || 1e-12, d = (own[i * 3] * own[j * 3] + own[i * 3 + 1] * own[j * 3 + 1] + own[i * 3 + 2] * own[j * 3 + 2]) / (li * lj); if (i === j || d > 0.3 || li < 1e-11 || lj < 1e-11) for (let k = 0; k < 3; k++) s[k] += own[j * 3 + k]; }
    const l = Math.hypot(...s) || 1; for (let k = 0; k < 3; k++) N[i * 3 + k] = s[k] / l;
  }
  return N;
}
