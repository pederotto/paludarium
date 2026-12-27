// Root wood (27 Dec 2026): what keepers call spider wood, the dug-out root of a shrub: a knot from which limbs arch out and down onto the ground,
// a few reach up like antlers, each forking into thinner ones that twist as they go. Grown, not scanned: the scan it replaces was a root
// ball with its plug of orange clay, a cut disc of earth that stood in every tank that wanted roots.
//
// Local units: the largest side is 1, the footprint centred, the lowest point at y = 0. Bark coordinates (uv) in tiles round the wood and
// along it, as sim/decor.js barkMaterial reads them.
import * as THREE from 'three/webgpu';

const TAU = Math.PI * 2;

export function rootWoodGeo(r, { limbs = 7, up = 2, spread = 0.5, high = 0.34, knot = 0.17, thick = 0.04 } = {}) {
  const P = [], N = [], UV = [], I = [], seams = [];
  const a = new THREE.Vector3(), b = new THREE.Vector3(), t = new THREE.Vector3(), x = new THREE.Vector3(), z = new THREE.Vector3(), prev = new THREE.Vector3();
  // One limb: a tube through `path`, its section never round (two ridges that turn slowly along it), swollen where it forks.
  const tube = (path, r0, r1, sides = 9) => {
    const curve = new THREE.CatmullRomCurve3(path, false, 'centripetal'), len = curve.getLength(), n = Math.max(8, Math.round(len / 0.035)), ph = r() * TAU, tw = (r() - 0.5) * 9, base = P.length / 3; let v = 0;
    prev.set(0.3, 0.1, 0.9);
    for (let i = 0; i <= n; i++) {
      const s = i / n, k = r1 + (r0 - r1) * Math.pow(1 - s, 0.8) , rad = k * (1 + 0.1 * Math.sin(s * 23 + ph) + 0.06 * Math.sin(s * 51 + ph * 2)) * (s > 0.96 ? 0.55 : 1);
      curve.getPointAt(s, a); curve.getTangentAt(s, t);
      x.copy(prev).addScaledVector(t, -prev.dot(t)).normalize(); prev.copy(x); z.crossVectors(t, x);
      if (i) v += a.distanceTo(b) / (TAU * Math.max(k, 0.006)); b.copy(a);
      for (let q = 0; q <= sides; q++) {
        const w = q / sides * TAU, m = 1 + 0.2 * Math.sin(2 * w + ph + s * tw) + 0.1 * Math.sin(3 * w - ph + s * tw * 1.7), c = Math.cos(w) * m, d = Math.sin(w) * m;
        P.push(a.x + (x.x * c + z.x * d) * rad, a.y + (x.y * c + z.y * d) * rad, a.z + (x.z * c + z.z * d) * rad); N.push(x.x * c + z.x * d, x.y * c + z.y * d, x.z * c + z.z * d); UV.push(q / sides, v);
        if (q === sides) seams.push([base + i * (sides + 1), base + i * (sides + 1) + sides]);
        if (i < n && q < sides) { const o = base + i * (sides + 1) + q, u = o + sides + 1; I.push(o, u, o + 1, o + 1, u, u + 1); }
      }
    }
    return curve;
  };
  const wig = (k) => (r() - 0.5) * 2 * k, K = new THREE.Vector3(0, knot, 0);
  const fork = (curve, r0, depth, lift) => {
    const n = depth ? 2 + (r() < 0.5) : 1 + (r() < 0.6);
    for (let i = 0; i < n; i++) {
      const s = 0.35 + 0.5 * r(), p = curve.getPointAt(s), d = curve.getTangentAt(s), side = (i % 2 ? 1 : -1) * (0.5 + 0.6 * r()), L = (0.13 + 0.16 * r()) * (depth ? 1 : 0.65);
      const out = new THREE.Vector3(d.x * Math.cos(side) - d.z * Math.sin(side), d.y * 0.4 + lift * (0.4 + 0.7 * r()), d.x * Math.sin(side) + d.z * Math.cos(side)).normalize();
      const pts = [p]; for (let j = 1; j <= 3; j++) { out.x += wig(0.25); out.z += wig(0.25); out.y += lift > 0 ? wig(0.2) : -0.22; out.normalize(); const q = pts[j - 1].clone().addScaledVector(out, L / 3); q.y = Math.max(q.y, 0.012); pts.push(q); }
      const c = tube(pts, r0 * (0.62 - 0.2 * s), 0.0045, 7); if (depth > 0 && r() < 0.7) fork(c, r0 * 0.45, 0, lift);
    }
  };
  // the limbs that carry it: out of the knot, over a bow, down to the ground and a hand's breadth along it
  for (let i = 0; i < limbs; i++) {
    const az = (i + 0.5 * wig(0.7)) * TAU / limbs, R = spread * (0.7 + 0.45 * r()), bow = knot * (0.75 + 0.75 * r()), bend = wig(0.55), at = (s, y) => new THREE.Vector3(Math.cos(az + bend * s) * R * s + wig(0.018), y, Math.sin(az + bend * s) * R * s + wig(0.018));
    const r0 = thick * (0.7 + 0.5 * r());
    fork(tube([K.clone().setY(knot * (0.8 + 0.3 * r())), at(0.2, bow * 1.05), at(0.45, bow * 0.75), at(0.7, r0 * 0.9 + 0.01), at(0.88, r0 * 0.4 + 0.02 * r()), at(1.02, 0.01 + 0.03 * r())], r0 * 1.25, 0.007), r0, 1, -0.15);
  }
  for (let i = 0; i < up; i++) {
    const az = i * TAU / up + r() * 1.5, H = high * (0.75 + 0.4 * r()), lean = 0.12 + 0.2 * r(), at = (s) => new THREE.Vector3(Math.cos(az + s * 0.8) * lean * s + wig(0.03), knot + (H - 0.02) * s, Math.sin(az + s * 0.8) * lean * s + wig(0.03));
    const r0 = thick * (0.75 + 0.35 * r()); fork(tube([K.clone().setY(knot * 0.85), at(0.25), at(0.5), at(0.78), at(1)], r0 * 1.3, 0.006), r0, 1, 0.5);
  }
  // the knot itself: a lumpy fist the limbs grow out of
  const ball = new THREE.SphereGeometry(thick * 1.9, 14, 10), bp = ball.attributes.position, off = P.length / 3, p0 = r() * 9;
  for (let i = 0; i < bp.count; i++) { a.fromBufferAttribute(bp, i); const m = 1 + 0.22 * Math.sin(a.x * 90 + p0) * Math.cos(a.z * 80 + a.y * 60); P.push(a.x * m * 1.15, knot + a.y * m * 0.8, a.z * m); N.push(ball.attributes.normal.getX(i), ball.attributes.normal.getY(i), ball.attributes.normal.getZ(i)); UV.push(ball.attributes.uv.getX(i) * 2, ball.attributes.uv.getY(i)); }
  for (const i of ball.index.array) I.push(off + i);
  ball.dispose();

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I);
  g.computeBoundingBox(); const s = g.boundingBox.getSize(a), k = 1 / Math.max(s.x, s.y, s.z), c = g.boundingBox.getCenter(b);
  g.translate(-c.x, -g.boundingBox.min.y, -c.z); g.scale(k, k, k); g.computeVertexNormals();
  // (computeVertexNormals leaves a seam where a tube's section closes: the first and the last side share their place, so they share a normal)
  const nn = g.attributes.normal; for (const [p, q] of seams) { a.fromBufferAttribute(nn, p).add(b.fromBufferAttribute(nn, q)).normalize(); nn.setXYZ(p, a.x, a.y, a.z); nn.setXYZ(q, a.x, a.y, a.z); }
  g.computeBoundingBox(); g.computeBoundingSphere();
  return g;
}
