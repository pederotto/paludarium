// The flowers of a scanned plant are part of its one mesh. This finds them by the colour of its texture, so that they can come up, open
// and wither with the plant's bloom (render/plantlife.js SCAPE) while its leaves stay. `spec`: { is(r, g, b, x, y, z) (colour 0 … 1, place in
// the unit plant) → true on a flower, split: flowers that touch each other are parted into this many }. Vertices on the edge between a
// flower and the rest are doubled, so no triangle is stretched between the two.
import * as THREE from 'three/webgpu';
import { SCAPE, BODY } from '../util/plantlife.js';

// Leaves built by hand (`add`, scaled by `k`) joined to a scanned plant: they take the colour of the scan's own leaves, one green spot of its texture.
export function joinLeaves(geo, map, add, k) {
  const px = pixels(map?.image); if (!px || !geo.attributes.organ) return geo;
  const uv = geo.attributes.uv, nv = geo.attributes.position.count, na = add.attributes.position.count;
  const greens = []; let at = [0, 0];
  for (let i = 0; i < nv; i += 3) { const u = uv.getX(i), v = uv.getY(i), w = map.flipY ? 1 - v : v, q = (Math.min(px.n - 1, Math.floor((w - Math.floor(w)) * px.n)) * px.n + Math.min(px.n - 1, Math.floor((u - Math.floor(u)) * px.n))) * 4; if (px.d[q + 1] > px.d[q] * 1.12 && px.d[q + 1] > px.d[q + 2] * 1.3) greens.push([px.d[q + 1], u, v]); }
  if (greens.length) { greens.sort((a, b) => a[0] - b[0]); at = greens[Math.floor(greens.length * 0.8)].slice(1); }
  const out = new THREE.BufferGeometry();
  for (const [name, a] of Object.entries(geo.attributes)) {
    const s = a.itemSize, arr = new Float32Array((nv + na) * s), src = add.attributes[name]; arr.set(a.array);
    for (let i = 0; i < na; i++) for (let j = 0; j < s; j++) { const v = name === 'uv' ? at[j] : src ? src.array[i * s + j] : j === 3 ? 1 : 0; arr[(nv + i) * s + j] = name === 'position' || (name === 'organ' && j < 3) ? v * k : v; }
    out.setAttribute(name, new THREE.BufferAttribute(arr, s));
  }
  const ix = new Uint32Array(geo.index.count + na); ix.set(geo.index.array); for (let i = 0; i < na; i++) ix[geo.index.count + i] = nv + i;
  out.setIndex(new THREE.BufferAttribute(ix, 1)); out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}

function pixels(image, n = 256) {
  if (!image?.width) return null;
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(n, n) : Object.assign(document.createElement('canvas'), { width: n, height: n });
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(image, 0, 0, n, n);
  return { d: x.getImageData(0, 0, n, n).data, n };
}

export function markBlossoms(geo, map, spec) {
  const px = pixels(map?.image), pos = geo.attributes.position, uv = geo.attributes.uv, n = pos.count;
  if (!px || !uv) return geo;
  const wrap = (v) => Math.min(px.n - 1, Math.floor((v - Math.floor(v)) * px.n)), flip = map.flipY;
  const own = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const v = uv.getY(i), k = (wrap(flip ? 1 - v : v) * px.n + wrap(uv.getX(i))) * 4;
    own[i] = spec.is(px.d[k] / 255, px.d[k + 1] / 255, px.d[k + 2] / 255, pos.getX(i), pos.getY(i), pos.getZ(i)) ? 1 : 0;
  }
  const idx = geo.index ? Array.from(geo.index.array) : Array.from({ length: n }, (_, i) => i), T = idx.length / 3;
  // the same place in the mesh, whatever seam of the texture it is on
  const place = new Map(), weld = new Int32Array(n);
  for (let i = 0; i < n; i++) { const k = [pos.getX(i), pos.getY(i), pos.getZ(i)].map((v) => Math.round(v * 4000)).join(); if (!place.has(k)) place.set(k, i); weld[i] = place.get(k); }
  let tri = Uint8Array.from({ length: T }, (_, t) => (own[idx[t * 3]] + own[idx[t * 3 + 1]] + own[idx[t * 3 + 2]] >= 2 ? 1 : 0));
  // three rounds of asking the neighbours: single leaf triangles inside a flower, and stray specks outside, fall in line
  for (let r = 0; r < 3; r++) {
    const s = new Float32Array(n), c = new Float32Array(n);
    for (let t = 0; t < T; t++) for (let k = 0; k < 3; k++) { const w = weld[idx[t * 3 + k]]; s[w] += tri[t]; c[w]++; }
    tri = Uint8Array.from({ length: T }, (_, t) => { let m = 0; for (let k = 0; k < 3; k++) { const w = weld[idx[t * 3 + k]]; m += s[w] / c[w]; } return m / 3 > 0.5 ? 1 : 0; });
  }
  // connected flowers (union-find over the welded vertices)
  const up = Int32Array.from({ length: n }, (_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < T; t++) if (tri[t]) { const a = root(weld[idx[t * 3]]); up[root(weld[idx[t * 3 + 1]])] = a; up[root(weld[idx[t * 3 + 2]])] = a; }
  const size = new Map(); let all = 0;
  for (let t = 0; t < T; t++) if (tri[t]) { const a = root(weld[idx[t * 3]]); size.set(a, (size.get(a) ?? 0) + 1); all++; }
  const mid = (t) => [0, 1, 2].map((ax) => (pos.array[idx[t * 3] * 3 + ax] + pos.array[idx[t * 3 + 1] * 3 + ax] + pos.array[idx[t * 3 + 2] * 3 + ax]) / 3);
  const label = new Int32Array(T).fill(-1), parts = [];
  for (const [a, k] of size) if (k > T * 0.004) {
    const list = []; for (let t = 0; t < T; t++) if (tri[t] && root(weld[idx[t * 3]]) === a) list.push(t);
    const N = Math.max(1, Math.round((spec.split ?? 1) * k / all));
    // k-means from spread-out seeds
    const m = list.map(mid), C = [m[0]]; const d2 = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;
    while (C.length < N) { let best = 0, at = 0; m.forEach((p, i) => { const d = Math.min(...C.map((c) => d2(p, c))); if (d > best) { best = d; at = i; } }); C.push([...m[at]]); }
    let which = [];
    for (let r = 0; r < 8; r++) {
      which = m.map((p) => C.reduce((b, c, i) => (d2(p, c) < d2(p, C[b]) ? i : b), 0));
      C.forEach((c, i) => { const q = m.filter((_, j) => which[j] === i); if (q.length) for (let ax = 0; ax < 3; ax++) c[ax] = q.reduce((s, p) => s + p[ax], 0) / q.length; });
    }
    list.forEach((t, j) => { label[t] = parts.length + which[j]; });
    parts.push(...C.map((c) => ({ c, pivot: [0, 0, 0], n: 0 })));
  }
  if (!parts.length) return geo;
  // Where each flower is fixed: the middle of its border with the green parts, else its centre drawn toward the plant's axis and down.
  const green = new Uint8Array(n); for (let t = 0; t < T; t++) if (label[t] < 0) for (let k = 0; k < 3; k++) green[weld[idx[t * 3 + k]]] = 1;
  for (let t = 0; t < T; t++) if (label[t] >= 0) for (let k = 0; k < 3; k++) { const w = weld[idx[t * 3 + k]]; if (green[w]) { const q = parts[label[t]]; q.n++; for (let ax = 0; ax < 3; ax++) q.pivot[ax] += pos.array[w * 3 + ax]; } }
  for (const q of parts) q.pivot = q.n ? q.pivot.map((v) => v / q.n) : [q.c[0] * 0.55, q.c[1] * 0.75, q.c[2] * 0.55];
  // a vertex per (vertex, flower or none)
  const key = new Map(), from = [], lab = [], index = new Uint32Array(idx.length);
  for (let i = 0; i < idx.length; i++) { const l = label[Math.floor(i / 3)], k = idx[i] * 4096 + l + 1; let v = key.get(k); if (v === undefined) { v = from.length; key.set(k, v); from.push(idx[i]); lab.push(l); } index[i] = v; }
  const out = new THREE.BufferGeometry(); out.setIndex(new THREE.BufferAttribute(index, 1));
  for (const [k, a] of Object.entries(geo.attributes)) {
    const s = a.itemSize, arr = new Float32Array(from.length * s);
    for (let i = 0; i < from.length; i++) for (let j = 0; j < s; j++) arr[i * s + j] = a.getComponent(from[i], j);
    out.setAttribute(k, new THREE.BufferAttribute(arr, s));
  }
  const organ = new Float32Array(from.length * 4);
  lab.forEach((l, i) => organ.set(l < 0 ? [0, 0, 0, BODY] : [...parts[l].pivot, SCAPE], i * 4));
  out.setAttribute('organ', new THREE.BufferAttribute(organ, 4));
  out.computeBoundingBox(); out.computeBoundingSphere();
  out.userData.blossoms = parts.length;
  return out;
}
