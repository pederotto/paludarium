// Small helpers for building low-poly, vertex-coloured meshes out of primitive
// parts. Every creature and plant is made this way, so nothing has to be
// downloaded and a whole species shares one geometry.

import * as THREE from 'three/webgpu';
import { hash3 } from '../util/math.js';
import { findOrgans, packOrgan, BODY } from '../util/plantlife.js';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _c = new THREE.Color();

export class Builder {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.col = [];
    this.sway = [];
    this.chunks = [];     // the parts as they are added: which leaf, stalk or stem each vertex belongs to (util/plantlife.js findOrgans)
    this.group = null;    // organ(): every part added until the next call is one organ (a cane with its leaves)
    this.scaping = false; // scape(): the parts added are flower stems, there only while the plant blooms
    this.leaf = [];       // per vertex (u across the leaf -1 … 1, v base 0 … tip 1), or (0, -1) for a part that is not a leaf
  }

  // The part about to be added runs from `from` (where it grows out) to `to`; `leaf`: it is a blade. Called by everything that adds one.
  mark(from, to, leaf = false) {
    const a = (v) => (Array.isArray(v) ? v : [v.x, v.y, v.z]);
    this.chunks.push({ i0: this.sway.length, from: a(from), to: a(to), leaf, group: this.group, scape: this.scaping });
    return this;
  }
  organ(pivot) { this.group = pivot ? { pivot: Array.isArray(pivot) ? pivot : [pivot.x, pivot.y, pivot.z] } : null; return this; }
  // The whole plant k times as large (a set is laid out by how far its plants reach: a rebuilt one keeps the room of the old one).
  size(k) {
    for (let i = 0; i < this.pos.length; i++) this.pos[i] *= k;
    const seen = new Set();
    for (const c of this.chunks) { c.from = c.from.map((v) => v * k); c.to = c.to.map((v) => v * k); if (c.group && !seen.has(c.group)) { seen.add(c.group); c.group.pivot = c.group.pivot.map((v) => v * k); } }
    return this;
  }
  scape(on = true) { this.scaping = on; return this; }

  // Adds `geo` transformed by position/rotation/scale. `color` may be a hex
  // number, a THREE.Color or a function (localPosition) → THREE.Color.
  // `sway` is a number or function (worldPosition) → 0..1 used by plants.
  // `leaf`: (localPosition) → [u, v] leaf coordinates (see `this.leaf`); without it the part is not a leaf.
  add(geo, { p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], color = 0xffffff, sway = 0, jitter = 0, leaf = null, from = null, to = null } = {}) {
    this.mark(from ?? p, to ?? p, !!leaf);
    // A leaf is one smooth sheet: its normals are averaged over the vertices its triangles share before they are split.
    // Split first, every triangle of a curved, cupped leaf (a ShapeGeometry fan of long thin triangles) was lit as a flat
    // facet of its own, bright or dark (the user's photo, 2026-10-04). Other parts keep their low-poly facets.
    let g;
    if (leaf && geo.index) { const sm = geo.clone(); sm.computeVertexNormals(); g = sm.toNonIndexed(); sm.dispose(); }
    else { g = geo.index ? geo.toNonIndexed() : geo.clone(); g.computeVertexNormals(); }
    const sc = typeof s === 'number' ? [s, s, s] : s;
    _m.compose(_p.set(...p), _q.setFromEuler(_e.set(...r)), _s.set(...sc));
    const nm = new THREE.Matrix3().getNormalMatrix(_m);
    const pa = g.attributes.position;
    const na = g.attributes.normal;
    const v = new THREE.Vector3();
    const lv = new THREE.Vector3();
    const n = new THREE.Vector3();
    for (let i = 0; i < pa.count; i++) {
      lv.fromBufferAttribute(pa, i);
      v.copy(lv).applyMatrix4(_m);
      n.fromBufferAttribute(na, i).applyMatrix3(nm).normalize();
      this.pos.push(v.x, v.y, v.z);
      this.nor.push(n.x, n.y, n.z);
      if (typeof color === 'function') _c.copy(color(lv, v));
      else _c.set(color);
      if (jitter) {
        const j = 1 + (hash3(v.x, v.y, v.z) - 0.5) * jitter;
        _c.multiplyScalar(j);
      }
      this.col.push(_c.r, _c.g, _c.b);
      this.sway.push(typeof sway === 'function' ? sway(v) : sway);
      if (leaf) { const l = leaf(lv, v); this.leaf.push(l[0], l[1]); } else this.leaf.push(0, -1);
    }
    g.dispose();
    return this;
  }

  // Flat-shaded triangle strip ribbon along a list of points; widths per point. `leaf: true` marks it as a leaf blade (leaf
  // coordinates from edge to edge and base to tip, for the veins in plantMaterial); stems and roots leave it off.
  ribbon(points, widths, side, { color = 0xffffff, sway = null, twist = 0, leaf = false } = {}) {
    this.mark(points[0], points[points.length - 1], leaf);
    const g = new THREE.BufferGeometry();
    const verts = [];
    const cols = [];
    const sw = [];
    const lf = [];
    for (let i = 0; i < points.length; i++) {
      const w = widths[i] * 0.5;
      const pt = points[i];
      const sd = side[i] ?? side;
      verts.push(pt.x - sd.x * w, pt.y - sd.y * w, pt.z - sd.z * w);
      verts.push(pt.x + sd.x * w, pt.y + sd.y * w, pt.z + sd.z * w);
      const t = i / (points.length - 1);
      _c.set(typeof color === 'function' ? color(t) : color);
      cols.push(_c.r, _c.g, _c.b, _c.r, _c.g, _c.b);
      const s = sway ? sway(t) : t;
      sw.push(s, s);
      if (leaf) lf.push(-1, t, 1, t); else lf.push(0, -1, 0, -1);
    }
    const idx = [];
    for (let i = 0; i < points.length - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    g.setAttribute('sway', new THREE.Float32BufferAttribute(sw, 1));
    g.setAttribute('leaf', new THREE.Float32BufferAttribute(lf, 2));
    g.setIndex(idx);
    g.computeVertexNormals();           // smooth: shared ring vertices average their faces, so a bent blade is not faceted
    const ng = g.toNonIndexed();
    const pa = ng.attributes.position, na = ng.attributes.normal, ca = ng.attributes.color, sa = ng.attributes.sway, la = ng.attributes.leaf;
    for (let i = 0; i < pa.count; i++) {
      this.pos.push(pa.getX(i), pa.getY(i), pa.getZ(i));
      this.nor.push(na.getX(i), na.getY(i), na.getZ(i));
      this.col.push(ca.getX(i), ca.getY(i), ca.getZ(i));
      this.sway.push(sa.getX(i));
      this.leaf.push(la.getX(i), la.getY(i));
    }
    g.dispose();
    ng.dispose();
    return this;
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('sway', new THREE.Float32BufferAttribute(this.sway, 1));
    // (only plants with leaves carry the attribute: their material reads it, see plantMaterial({ leaf }))
    if (this.leaf.length === this.sway.length * 2 && this.leaf.some((v, i) => i % 2 === 1 && v >= 0)) g.setAttribute('leaf', new THREE.Float32BufferAttribute(this.leaf, 2));
    // (flower heads modelled in Blender: coordinates in the petal atlas, see render/flowers.js; only bakedHead fills it)
    if (this.atlas?.length === this.sway.length * 2) g.setAttribute('atlas', new THREE.Float32BufferAttribute(this.atlas, 2));
    const organ = g.attributes.leaf ? this.organs() : null;     // (only plants have leaves: animals and flower heads built here carry no life)
    if (organ) g.setAttribute('organ', new THREE.Float32BufferAttribute(organ, 4));
    g.computeBoundingSphere();
    return g;
  }

  // Per vertex [pivot xyz, packed azimuth, slope, place in the queue and rank] of its organ, for the plant's life (render/plantlife.js).
  organs() {
    const C = this.chunks, nv = this.sway.length;
    if (!C.length) return null;
    const { parts, count } = findOrgans(C), out = new Float32Array(nv * 4), O = Array.from({ length: count }, () => ({ x: 0, y: 0, z: 0, n: 0, p: null }));
    const each = (f) => C.forEach((c, i) => { for (let v = c.i0; v < (C[i + 1]?.i0 ?? nv); v++) f(v, parts[i], c); });
    each((v, q, c) => { if (q.organ < 0) return; const o = O[q.organ]; o.p = q.pivot; if (c.leaf || c.group) { o.x += this.pos[v * 3]; o.y += this.pos[v * 3 + 1]; o.z += this.pos[v * 3 + 2]; o.n++; } });
    const ys = O.map((o) => o.p?.[1] ?? 0), lo = Math.min(...ys, 0), hi = Math.max(...ys, 0), top = this.pos.reduce((m, v, i) => (i % 3 === 1 && v > m ? v : m), 0.1);
    O.forEach((o, k) => {
      const dx = o.x / Math.max(1, o.n) - (o.p?.[0] ?? 0), dy = o.y / Math.max(1, o.n) - (o.p?.[1] ?? 0), dz = o.z / Math.max(1, o.n) - (o.p?.[2] ?? 0);
      // (leaves up a stem come from the bottom to the top as the plant grows; those of a rosette all round)
      const rank = hi - lo > top * 0.3 ? (ys[k] - lo) / (hi - lo) : count > 1 ? ((k * 0.618034) % 1) : 0;
      o.w = packOrgan({ az: Math.atan2(dz, dx), el: Math.atan2(dy, Math.hypot(dx, dz)), phase: (k + 0.5) / count, rank });
    });
    for (let v = 0; v < nv; v++) out[v * 4 + 3] = BODY;
    each((v, q) => { out[v * 4] = q.pivot[0]; out[v * 4 + 1] = q.pivot[1]; out[v * 4 + 2] = q.pivot[2]; out[v * 4 + 3] = q.organ >= 0 ? O[q.organ].w : q.organ; });
    return out;
  }
}

// Shared low-poly primitives.
export const PRIM = {
  sphere: new THREE.IcosahedronGeometry(1, 1),
  sphereLo: new THREE.IcosahedronGeometry(1, 0),
  box: new THREE.BoxGeometry(1, 1, 1),
  cone: new THREE.ConeGeometry(1, 1, 5, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 5, 1),
  tri: (() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 1, -1, 0, -1, -1], 3));
    return g;
  })(),
  plane: new THREE.PlaneGeometry(1, 1),
};
