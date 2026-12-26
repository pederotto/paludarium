// Moss shoots stand where the materials show moss (sim/moss.js), so the code has to read the same noise as the shaders (render/noise3.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MAT, NMAT } from '../src/sim/tank.js';
import { Moss, domeAt } from '../src/sim/moss.js';
import { noiseAt, noiseField, NOISE_SIZE as N, NOISE_CELLS as C } from '../src/util/noise.js';

test('noiseAt reads the shaders\' noise volume as a texture unit does: exact at texel centres, repeating, smooth between', () => {
  const f = noiseField(), at = (i, j, k) => f[(k * N + j) * N + i], p = (i) => (i + 0.5) * C / N;
  for (const [i, j, k] of [[0, 0, 0], [5, 17, 40], [63, 63, 63], [31, 2, 9]]) {
    assert.ok(Math.abs(noiseAt(p(i), p(j), p(k)) - at(i, j, k)) < 1e-6);
    assert.ok(Math.abs(noiseAt(p(i) - C, p(j) + C, p(k) + 2 * C) - at(i, j, k)) < 1e-5, 'repeats every 8 units, also below zero');
  }
  const mid = noiseAt((p(5) + p(6)) / 2, p(17), p(40)); assert.ok(Math.abs(mid - (at(5, 17, 40) + at(6, 17, 40)) / 2) < 1e-6);
});

// A flat, dry floor of 20 x 10 cm, moss on its left half; no wall moss, no pieces.
function world() {
  const field = (nx, ny, moss) => { const mat = new Float32Array((nx + 1) * (ny + 1) * NMAT), f = { nx, ny, da: 0.5, db: 0.5, stamped: new Uint8Array((nx + 1) * (ny + 1)), mat, idx: (i, j) => j * (nx + 1) + i, toWorld: (i, j) => [i * 0.5, j * 0.5], gradient: () => [0, 0] }; if (moss) for (let j = 0; j <= ny; j++) for (let i = 0; i < nx / 2; i++) mat[f.idx(i, j) * NMAT + MAT.moss] = 1; return f; };
  return { terrain: { field: field(40, 20, true), heightAt: () => 5, normalAt: () => new THREE.Vector3(0, 1, 0) }, wall: { field: field(4, 4, false), zAt: () => 0 }, water: { level: 0, surfaceAt: () => 0 }, decor: { pieces: [] } };
}

test('moss: tufts stand only on moss, about three a cm2, and a job in small pieces places the same ones as one go', () => {
  const run = (budget) => { const m = new Moss(world()); m.scatter(); let frames = 0; while (m.jobs.busy) { m.jobs.pump(budget); frames++; } return [m, frames]; };
  const [a] = run(1e9), [b, frames] = run(1e-9), n = a.sites.length / 9;
  assert.deepEqual(a.sites, b.sites); assert.ok(frames > 10, `${frames} pieces`); assert.equal(a.rev, 1);
  for (let i = 0; i < n; i++) { assert.ok(a.sites[i * 9] < 10.01); const e = a.sites[i * 9 + 1] - 5; assert.ok(e > -0.06 && e < 0.35, 'at the ground, lifted by its dome at most'); }
  assert.ok(n / (20 * 21 * 0.25) > 2.6 && n / (20 * 21 * 0.25) < 3.4, `${n} tufts`);
});

test('moss: the old tufts stay until the new ones are placed, and a second change starts over', () => {
  const m = new Moss(world()); m.scatter(); m.jobs.pump(1e9); const old = m.sites; m.scatter(); m.jobs.pump(1e-9); assert.equal(m.sites, old);
  m.scatter(); assert.equal(m.jobs.list.length, 1); m.jobs.pump(1e9); assert.equal(m.rev, 2);
});

test('moss: a dome is between 0 and 1', () => { for (let i = 0; i < 500; i++) { const d = domeAt(i * 0.37, i * 0.11, -i * 0.23); assert.ok(d >= 0 && d <= 1); } });
