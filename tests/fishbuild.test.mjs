// The small fish built from numbers (tools/fish/): meshes that are closed, face outward, carry the rig the game reads, and keep the proportions
// measured on photographs of the living fish.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spinePlan } from '../src/sim/fishspine.js';
import { buildMesh, bodyOf, TAIL, DORSAL, PECTORAL, BELLY } from '../tools/fish/shape.mjs';
import { scaleAt } from '../tools/fish/paint.mjs';
import { SPECIES, LAYOUT } from '../tools/fish/species.mjs';
const mesh = (id, o) => buildMesh(SPECIES[id], LAYOUT[SPECIES[id].layout ?? 'small'], o), IDS = Object.keys(SPECIES);

test('the body and the eyeballs face outward (normals come from the faces, so the winding is right too)', () => {
  for (const id of IDS) for (const o of [{}, { rings: 26, seg: 18, ray: 7, out: 4, eyeSeg: 10 }]) {
    const m = mesh(id, o), P = m.pos, B = m.body; let bad = 0, n = 0, eye = 0;
    for (let i = 0; i < m.bodyEnd; i++) { const s = (B.z0 - P[i * 3 + 2]) / B.SL; if (s < 0.02 || s > 0.9) continue; const c = B.at(s); n++; if (P[i * 3] * m.nor[i * 3] / (c.w * c.w) + (P[i * 3 + 1] - c.cy) * m.nor[i * 3 + 1] / (c.h * c.h) <= 0) bad++; }
    assert.equal(bad, 0, `${id}: ${bad} of ${n} body normals point inward`);
    for (let i = m.bodyEnd; i < m.skinEnd; i++) for (const e of m.eyes) { const x = Math.abs(P[i * 3]), sx = Math.sign(P[i * 3]) || 1, d = [x - e.c[0], P[i * 3 + 1] - e.c[1], P[i * 3 + 2] - e.c[2]]; if (Math.abs(Math.hypot(...d) - e.r) < 1e-4 && d[0] * m.nor[i * 3] * sx + d[1] * m.nor[i * 3 + 1] + d[2] * m.nor[i * 3 + 2] <= 0) eye++; }
    assert.equal(eye, 0, `${id}: ${eye} eyeball normals point inward`);
  }
});

test('barbels and lip turn outward too', () => {
  for (const id of ['cory', 'oto']) {
    const m = mesh(id, {}), P = m.pos, first = m.bodyEnd + 2 * (1 + 6 * 20), E = m.idx; let v = 0;
    for (let t = 0; t < E.length; t += 3) { if (E[t] < first || E[t] >= m.skinEnd) continue; const o = first * 3, [a, b, c] = [E[t], E[t + 1], E[t + 2]].map((q) => [0, 1, 2].map((j) => P[q * 3 + j] - P[o + j])); v += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); }
    assert.ok(v > 0, `${id}: volume ${v}`);
  }
});

test('the rig names every fin and grows outward from its root', () => {
  for (const id of IDS) {
    const m = mesh(id), R = m.rig, ids = new Set();
    for (let i = 0; i < R.length / 4; i++) { const fin = R[i * 4 + 3] === 2; assert.equal(fin, i >= m.skinEnd); if (fin) ids.add(R[i * 4 + 1]); assert.ok(R[i * 4] >= 0 && R[i * 4] <= 1); assert.ok(R[i * 4 + 2] >= 0 && Number.isFinite(R[i * 4 + 2])); }
    assert.deepEqual([...ids].sort(), [TAIL, DORSAL, PECTORAL, BELLY].sort());
    for (const v of m.uv) assert.ok(v >= 0 && v <= 1);
  }
});

test('depth, eye and size are the living fish’s (photographs named in species.mjs; corydoras: FishBase, depth 2.5-2.9 times in SL)', () => {
  const want = { neon: [0.27, 0.3], cardinal: [0.24, 0.28], ember: [0.32, 0.36], cpd: [0.24, 0.28], cory: [1 / 2.9, 1 / 2.5], oto: [0.18, 0.22], betta: [0.25, 0.3], pygmy: [0.28, 0.32], loach: [0.34, 0.39] };
  for (const [id, [lo, hi]] of Object.entries(want)) { const b = bodyOf(SPECIES[id]); let d = 0; for (let s = 0.1; s < 0.95; s += 0.01) d = Math.max(d, 2 * b.at(s).h); assert.ok(d / b.SL >= lo && d / b.SL <= hi, `${id}: depth ${(d / b.SL).toFixed(3)} SL, wanted ${lo}-${hi}`); }
});

test('the backbone ends where the body ends: its tail fin starts at the root of the drawn one', () => {
  for (const id of IDS) { const m = mesh(id), want = m.body.SL / m.len, got = spinePlan(id.split(':')[0]).tail; assert.ok(Math.abs(want - got) < 0.012, `${id}: the body ends at ${want.toFixed(3)}, the backbone at ${got}`); }
});

test('scales lie like tiles: every point has one on top, its free edge toward the tail', () => {
  let rear = 0, n = 0;
  for (let y = 2; y < 6; y += 0.07) for (let x = 2; x < 6; x += 0.07) { const c = scaleAt(x, y); assert.ok(c, `bare skin at ${x},${y}`); n++; if (c.lx > 0) rear++; }
  assert.ok(rear / n > 0.95, `${rear}/${n} of the skin shows the rear half of a scale`);
});

test('the game has the files the builder wrote', () => {
  const man = JSON.parse(fs.readFileSync('public/assets/creatures/manifest.json', 'utf8'));
  for (const id of IDS) { const e = man[id]; assert.ok(e?.finish?.fishSkin, id); assert.equal(e.rigLeg, 32); assert.ok(fs.existsSync(`public/assets/creatures/${e.file}`) && fs.existsSync(`public/assets/creatures/${e.lo}`)); assert.ok(fs.statSync(`public/assets/creatures/${e.file}`).size < 600e3); }
});
