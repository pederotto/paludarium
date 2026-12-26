// Where moss shoots stand (render/moss.js draws them): scattered over the floor, the background and the hardscape wherever the materials show moss.
// On a scanned or carved piece the material grows moss by its own rule (render/shaders.js hardscapeMaterial: faces that look up, a noise, above the
// water), worked out here with the same noise, so shoots stand exactly on the green.
import * as THREE from 'three/webgpu';
import { MAT, NMAT } from './tank.js';
import { Jobs } from './jobs.js';
import { rng } from '../util/math.js';
import { noiseAt } from '../util/noise.js';

const PER_CM2 = 3, MOST = 40000;         // tufts of nine shoots: about 27 shoots a cm2 (est.)
export const ease = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

// The domes the materials draw (render/shaders.js mossDome), 0 the crease between two … 1 the top.
export function domeAt(x, y, z) {
  const s = noiseAt(x * 0.06, y * 0.06, z * 0.06), n = noiseAt(x * 0.42 + s * 2.2, y * 0.42 - s * 1.54, z * 0.42 + s * 1.98);
  return (n * 0.5 + 0.5) * (ease(0, 0.14, Math.abs(n)) * 0.3 + 0.7);
}

export class Moss {
  constructor(world) { this.world = world; this.sites = new Float32Array(0); this.rev = 0; this.jobs = new Jobs(); }

  // Work out anew where moss stands. It took 25 to 45 ms in one go (M1, Chocó), a hitch after every brush stroke: now a job of small pieces, and the
  // shoots of before stay until it is done.
  scatter(rockMoss = 0.9) { this.jobs.clear(); this.jobs.add(this.place(rockMoss)); }

  // x y z, nx ny nz, size (cm), a random number, tone (the slow noise that also tones the mat) for each tuft.
  * place(rockMoss) {
    const W = this.world, r = rng(99), out = [], up = new THREE.Vector3(0, 1, 0), N = new THREE.Vector3();
    // (shoots stand taller on a dome and are lifted with it, so the cushions have an outline of their own)
    const put = (x, y, z, n, k) => {
      if (out.length >= MOST * 9) return;
      const d = domeAt(x, y, z), e = 0.34 * d * k; out.push(x + n.x * e, y + n.y * e, z + n.z * e, n.x, n.y, n.z, (0.72 + 0.5 * d) * (0.85 + 0.3 * r()) * (0.5 + 0.5 * k), r(), noiseAt(x * 0.06, y * 0.06, z * 0.06));
    };
    for (const [f, wall] of [[W.terrain.field, false], [W.wall.field, true]]) {
      const per = f.da * f.db * PER_CM2;
      for (let j = 0; j <= f.ny; j++, yield) for (let i = 0; i <= f.nx; i++) {
        const c = f.idx(i, j), w = f.mat[c * NMAT + MAT.moss]; if (w < 0.52 || (!wall && f.stamped[c])) continue;
        for (let m = per * ease(0.5, 0.72, w); m > 0; m--) {
          if (m < 1 && r() > m) break;
          const u = i + r() - 0.5, v = j + r() - 0.5; if (u < 0 || v < 0 || u > f.nx || v > f.ny) continue;      // (past the edge of the ground or the background they hung in the air)
          const [a, b] = f.toWorld(u, v);
          if (wall) {
            const z = W.wall.zAt(a, b); if (b < W.water.level || b < W.terrain.heightAt(a, z + 0.5) - 0.3) continue;
            const [gx, gy] = f.gradient(a, b); put(a, b, z - 0.05, N.set(-gx, -gy, 1).normalize().lerp(up, 0.12).normalize(), w);
          } else {
            const y = W.terrain.heightAt(a, b); if (W.water.surfaceAt(a, b, 0.4) > y + 0.3) continue;
            put(a, y - 0.05, b, W.terrain.normalAt(a, b), w);
          }
        }
      }
    }
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), E = new THREE.Vector3(), P = new THREE.Vector3(), L = W.water.level;
    for (const p of W.decor.pieces) {
      const rule = W.decor.mossRule(p); if (!rule) continue;
      const g = p.mesh.geometry, v = g.attributes.position, ix = g.index, mw = p.mesh.matrixWorld, { lo, hi, bark, noise: [f1, a1, f2, a2] = [0, 0, 0, 0] } = rule, n = (ix ? ix.count : v.count) / 3;
      p.mesh.updateWorldMatrix(true, false);
      for (let t = 0; t < n; t++) {
        if (t % 400 === 399) yield;
        const at = (q, o) => o.fromBufferAttribute(v, ix ? ix.getX(t * 3 + q) : t * 3 + q).applyMatrix4(mw); at(0, A); at(1, B); at(2, C);
        N.crossVectors(B.sub(A), E.copy(C).sub(A)); const len = N.length(); if (len < 1e-6) continue; N.divideScalar(len); if (bark === undefined ? N.y < lo - a1 - a2 : N.y * 0.6 + bark + 0.45 < lo) continue;
        for (let m = len / 2 * PER_CM2; m > 0; m--) {
          if (m < 1 && r() > m) break;
          let a = r(), b = r(); if (a + b > 1) { a = 1 - a; b = 1 - b; } P.copy(A).addScaledVector(B, a).addScaledVector(E, b); if (P.y < L + 0.4) continue;
          const s = (bark === undefined ? N.y + noiseAt(P.x * f1, P.y * f1, P.z * f1) * a1 + noiseAt(P.x * f2, P.y * f2, P.z * f2) * a2 : N.y * 0.6 + bark + (1 - ease(0.5, 9, P.y - L)) * 0.45) - (1 - rockMoss) * 0.9, k = ease(lo, hi, s) * ease(0, 1.5, P.y - L); if (k < 0.7) continue;
          C.copy(N).lerp(up, 0.12).normalize(); put(P.x - N.x * 0.05, P.y - N.y * 0.05, P.z - N.z * 0.05, C, ease(0.6, 1, k) * 0.85);
        }
      }
    }
    this.sites = new Float32Array(out); this.rev++;
  }
}
