// The ends of the background, where it meets the side glass: a keeper cuts the foam to the glass and runs a bead of black silicone down the joint.
// Without them the relief ended in the air a hair from the pane, a ragged cut-out from the front and an open shell from the side.
import * as THREE from 'three/webgpu';
import { TANK, NMAT } from '../sim/tank.js';
import { TEX } from './assets.js';
import { groundMeans } from './glassmirror.js';

const BEAD = 0.13;                               // cm the joint shows (26 Dec 2026: a 5 mm bead of black drew a ragged crack down both corners; the foam is cut tight and coated over the joint)

// Three points a row of the relief, at each end: on the back glass, on the pane in front of the relief, on the relief beside the pane.
// zAt(x, y): the background's face. Returns { pos, idx }.
export function edgeStrips(w, d, rows, yAt, zAt, bead = BEAD) {
  const pos = [], idx = [];
  for (const sx of [-1, 1]) {
    const base = pos.length / 3, x = sx * (w / 2 - 0.021), xi = sx * (w / 2 - bead);
    for (let j = 0; j < rows; j++) {
      const y = yAt(j); let z = -1e9;
      for (const jj of [j - 1, j, j + 1]) z = Math.max(z, (zAt(x, yAt(Math.min(rows - 1, Math.max(0, jj)))) + zAt(x, y)) / 2);      // (a finger smooths the bead over the small dents)
      pos.push(x, y, -d / 2, x, y, z + bead, xi, y, Math.max(zAt(xi, y) + 0.02, -d / 2));
    }
    for (let j = 0; j < rows - 1; j++) for (const k of [0, 1]) {
      const a = base + j * 3 + k, b = a + 1, c = a + 3, e = b + 3;
      if (sx > 0) idx.push(a, c, b, b, c, e); else idx.push(a, b, c, b, e, c);
    }
  }
  return { pos, idx };
}

export class WallEdge {
  constructor(parent, world) {
    this.world = world;
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide }));
    this.mesh.name = 'wall-edge'; this.mesh.receiveShadow = true;
    parent.add(this.mesh);
  }

  update() {
    const Wl = this.world.wall, v = Wl.geo.attributes.position.version;
    if (v === this.v || this.wait-- > 0) return;
    this.v = v; this.wait = 20;
    const f = Wl.field, { pos, idx } = edgeStrips(TANK.w, TANK.d, f.rows, (j) => f.ob + j * f.db, (x, y) => Wl.zAt(x, y));
    const old = this.mesh.geometry, geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.coat(f), 3));
    this.mesh.geometry = geo; old.dispose();
  }

  // The joint is coated with what the background wears beside it (27 Dec 2026: near-black, it drew a wobbly crack down both corners).
  coat(f) {
    const mean = groundMeans(TEX.ground.map((t) => t?.image)), out = [], smooth = [0, 0, 0];
    for (const i of [1, f.cols - 2]) for (let j = 0; j < f.rows; j++) {
      const o = (j * f.cols + i) * NMAT; let w = 0; const c = [0, 0, 0];
      for (let m = 0; m < NMAT; m++) { const k = f.mat[o + m]; if (k) { w += k; for (let n = 0; n < 3; n++) c[n] += mean[m][n] * k; } }
      for (let n = 0; n < 3; n++) smooth[n] = j ? smooth[n] * 0.6 + (c[n] / (w || 1)) * 0.4 : c[n] / (w || 1);
      for (let v = 0; v < 3; v++) out.push(...smooth);
    }
    return out;
  }

  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
