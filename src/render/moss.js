// Moss shoots near the lens (25 Dec 2026, a trial on the Chocó set). From across the room moss is the picture in the ground and hardscape
// materials (public/assets/ground/g_moss_cushion.webp); within a hand's breadth or two of the lens, star-shaped shoots stand up from it, so moss has an
// outline, depth and dark gaps. Where they stand is worked out by sim/moss.js (`sites`: position, normal, size, tone); here they are kept as
// ready matrices sorted into cubes of `CELL` cm, and only the nearest cubes in view are copied into the one InstancedMesh, when the lens has moved.
// The idea of near shoots over a mat, in distance tiers, is from WeedsJS createSurfaceCover (maxliebscher, MIT); the code and the shapes are our own.
import * as THREE from 'three/webgpu';
import { attribute, cameraPosition, clamp, float, max, mix, mrt, normalView, normalViewGeometry, packNormalToRGB, positionLocal, positionWorld, smoothstep, uniform, vec3, vec4 } from 'three/tsl';
import { FOLIAGE, wet } from './shaders.js';
import { domeAt, ease } from '../sim/moss.js';

const CELL = 5, CAP = 5000, BUDGET = 1;       // (ms a frame for working out where moss stands, only after a change)
export const MOSS = { range: uniform(26), glow: uniform(0.35) };        // cm from the lens at which the last shoots have gone

// One tuft, about 0.8 cm across: nine upright shoots side by side, each a star some 3 mm wide. Its leaves stand nearly closed, as in a cushion that is
// not dry: seven spread at the shoulder (a hollow blade of two triangles), four shut over the heart (one triangle each).
function tuftGeometry() {
  const pos = [], nor = [], col = [], idx = [], D = new THREE.Vector3(), W = new THREE.Vector3(), N = new THREE.Vector3(), P = new THREE.Vector3(), Q = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), axis = new THREE.Vector3();
  let seed = 7; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const v = (q, n, k) => { pos.push(q.x, q.y, q.z); nor.push(n.x, n.y, n.z); col.push(k); return pos.length / 3 - 1; };
  for (let s = 0; s < 9; s++) {
    const a0 = s * 2.4 + 0.4 * r(), R = 0.125 * Math.sqrt(s) * (0.92 + 0.16 * r()), x = Math.cos(a0) * R, z = Math.sin(a0) * R, tall = 0.17 + 0.07 * r() - R * 0.16, size = 0.85 + 0.3 * r(), pale = 0.92 + 0.16 * r();
    axis.set(x * 0.6, 1, z * 0.6).normalize();
    for (const [n, open, len, at, shade] of [[7, 0.95, 0.17, 0.62, 0.8], [4, 0.36, 0.12, 1, 1.24]]) for (let k = 0; k < n; k++) {
      const a = (k + 0.4 * r()) / n * 6.2832 + at * 3, o = open * (0.85 + 0.3 * r()), l = len * size * (0.85 + 0.3 * r()), w = l * 0.115, heart = n === 4;
      D.set(Math.cos(a) * Math.sin(o), 0, Math.sin(a) * Math.sin(o)).addScaledVector(axis, Math.cos(o)).normalize(); W.crossVectors(D, up).normalize(); N.crossVectors(W, D).normalize(); if (N.y < 0) N.negate(); N.lerp(axis, 0.7).normalize();
      P.set(x, 0, z).addScaledVector(axis, tall * at);
      const e = (side, t) => { Q.copy(P).addScaledVector(D, l * t).addScaledVector(W, side * w); return v(Q, new THREE.Vector3().copy(N).addScaledVector(W, side * -0.25).normalize(), shade * pale * (heart ? 0.9 : 0.96)); };
      const tip = () => v(Q.copy(P).addScaledVector(D, l).addScaledVector(up, -l * 0.1 * o), N, shade * pale * 1.1);
      if (heart) idx.push(e(1, 0.1), tip(), e(-1, 0.1));
      else { const root = v(P, N, shade * 0.4), l1 = e(1, 0.4), t = tip(), l2 = e(-1, 0.4); idx.push(root, l1, t, root, t, l2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('shade', new THREE.Float32BufferAttribute(col, 1)); g.setIndex(idx);
  return g;
}

function shootMaterial() {
  const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.86, metalness: 0, side: THREE.DoubleSide });
  m.userData.foliage = true;
  if (FOLIAGE.mrt) m.mrtNode = mrt({ normal: vec4(packNormalToRGB(normalView), 0) });
  // They sink into the mat as the lens draws away, each at its own distance (the instance's rank), so none pops.
  const seat = attribute('seat', 'vec4'), far = seat.xyz.distance(cameraPosition), k = clamp(MOSS.range.mul(seat.w.mul(0.45).add(0.55)).sub(far).div(MOSS.range.mul(0.14)), 0, 1);
  m.positionNode = mix(seat.xyz, positionLocal, k);
  const shade = attribute('shade', 'float'), leaf = attribute('tint', 'vec3').mul(shade);      // (not instanceColor: three multiplies that in by itself, and twice over the shoots were nearly black)
  const [c, em] = wet(leaf, positionWorld);
  m.colorNode = c;
  m.normalNode = normalViewGeometry.normalize();      // (a leaf one cell thick is lit alike from both sides: turned toward the lens, the far side of every shoot went black)
  // Light through leaves one cell thick: those between the lens and the lamp are lit from behind.
  m.emissiveNode = em.add(leaf.mul(vec3(1.1, 1.15, 0.5)).mul(MOSS.glow).mul(max(positionWorld.sub(cameraPosition).normalize().y, 0)).mul(smoothstep(0.75, 1.1, shade)).mul(float(0.5)));
  return m;
}

export class MossView {
  constructor(scene, world) {
    this.world = world; this.rev = -1; this.cells = []; this.at = new THREE.Vector3(1e9, 0, 0); this.dir = new THREE.Vector3(); this.now = new THREE.Vector3();
    const g = tuftGeometry(), M = this.mesh = new THREE.InstancedMesh(g, shootMaterial(), CAP);
    this.seat = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); g.setAttribute('seat', this.seat);
    this.tint = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 3), 3); g.setAttribute('tint', this.tint);
    for (const a of [M.instanceMatrix, this.tint, this.seat]) a.setUsage(THREE.DynamicDrawUsage);
    M.count = 0; M.visible = false; M.frustumCulled = false; M.castShadow = false; M.receiveShadow = true; M.name = 'moss shoots';
    this.frustum = new THREE.Frustum(); this.pv = new THREE.Matrix4(); this.ball = new THREE.Sphere();
    scene.add(M);
  }

  // Matrices, colours and seats of every shoot, sorted by cube (a job, like the placing: it is swapped in whole at the end).
  * build(rev) {
    const s = this.world.moss.sites, n = s.length / 9 | 0, key = new Map();
    for (let i = 0; i < n; i++) { const o = i * 9, k = `${Math.floor(s[o] / CELL)},${Math.floor(s[o + 1] / CELL)},${Math.floor(s[o + 2] / CELL)}`; let c = key.get(k); if (!c) key.set(k, c = []); c.push(i); if (i % 2000 === 1999) yield; }
    const mat = new Float32Array(n * 16), col = new Float32Array(n * 3), seat = new Float32Array(n * 4), cells = [];
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), N = new THREE.Vector3(), p = new THREE.Vector3(), S = new THREE.Vector3(); let k = 0;
    for (const list of key.values()) {
      const from = k, c = new THREE.Vector3();
      for (const i of list) {
        const o = i * 9, r = s[o + 7], t = s[o + 8]; p.set(s[o], s[o + 1], s[o + 2]); N.set(s[o + 3], s[o + 4], s[o + 5]); c.add(p);
        q.setFromUnitVectors(up, N).multiply(turn.setFromAxisAngle(up, r * 6.2832 * 7)); m.compose(p, q, S.setScalar(s[o + 6])).toArray(mat, k * 16);
        // the mat's own colour (the picture's mean, toned and domed as shaders.js mossOn does it), a little different from tuft to tuft
        const g = (0.88 + 0.24 * ((r * 13) % 1)) * (domeAt(p.x, p.y, p.z) * 0.9 + 0.42), y = ease(-0.45, 0.45, t), w = ease(0.35, 0.75, t) * 0.6, tone = (a, b, c) => { const m = a + (b - a) * y; return m + (c - m) * w; };
        col[k * 3] = 0.15 * g * tone(0.82, 1.1, 1.25); col[k * 3 + 1] = 0.195 * g * tone(0.84, 1.04, 0.82); col[k * 3 + 2] = 0.04 * g * tone(0.66, 0.82, 0.75);
        seat[k * 4] = p.x; seat[k * 4 + 1] = p.y; seat[k * 4 + 2] = p.z; seat[k * 4 + 3] = (r * 101) % 1; k++;
      }
      cells.push({ from, n: list.length, c: c.divideScalar(list.length), d: 0 }); yield;
    }
    this.mat = mat; this.col = col; this.seats = seat; this.cells = cells; this.rev = rev; this.fresh = true;
  }

  update(camera) {
    const moss = this.world.moss; if (!moss) return;
    const jobs = moss.jobs; if (!jobs.busy && moss.rev !== this.rev) jobs.add(this.build(moss.rev)); jobs.pump(BUDGET); const fresh = this.fresh; this.fresh = false;
    camera.getWorldPosition(this.now); const d = camera.matrixWorld.elements;
    if (!fresh && this.now.distanceTo(this.at) < 1.5 && Math.abs(d[8] - this.dir.x) + Math.abs(d[9] - this.dir.y) + Math.abs(d[10] - this.dir.z) < 0.03) return;
    this.at.copy(this.now); this.dir.set(d[8], d[9], d[10]); this.frustum.setFromProjectionMatrix(this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem);
    const R = MOSS.range.value, near = this.cells.filter((c) => (c.d = c.c.distanceTo(this.now)) < R + CELL && this.frustum.intersectsSphere(this.ball.set(c.c, CELL * 1.3))).sort((a, b) => a.d - b.d), M = this.mesh; let k = 0;
    for (const c of near) {
      const n = Math.min(c.n, CAP - k); if (n <= 0) break;
      M.instanceMatrix.array.set(this.mat.subarray(c.from * 16, (c.from + n) * 16), k * 16); this.tint.array.set(this.col.subarray(c.from * 3, (c.from + n) * 3), k * 3); this.seat.array.set(this.seats.subarray(c.from * 4, (c.from + n) * 4), k * 4); k += n;
    }
    M.count = k; M.visible = k > 0;
    if (k) for (const a of [M.instanceMatrix, this.tint, this.seat]) { a.clearUpdateRanges(); a.addUpdateRange(0, k * a.itemSize); a.needsUpdate = true; }
  }
}
