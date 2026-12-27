// The heads of the fish (26 Dec 2026): a skull and a jaw inside the skin (the mouth rule), a mouth and gill covers that open in the order and at the rate
// of living fish, and nothing that comes through the skin or stands open at rest. util/fishhead.js, tools/fish/headcut.mjs, tools/rig/skull.mjs TELEOST.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { HEADED, headOf, headState, headStep, headAct, headPose, headPoint, breathRate, breathGape, breathOper, ACTS, bendAt } from '../src/util/fishhead.js';
import { spinePlan, NODES } from '../src/sim/fishspine.js';
import { PLANS } from '../tools/rig/skull.mjs';
import { FISH, skullOf, rowOf, skinWidth } from '../tools/fish/skulls.mjs';

const man = JSON.parse(fs.readFileSync('public/assets/creatures/manifest.json', 'utf8')), all = {};
for (const id of FISH) all[id] = await skullOf(id, man);
const infoOf = (id) => rowOf(man, id).head ?? rowOf(man, id).finish?.head, key = (id) => id.split(':')[0];
const peak = (f) => { let b = 0, at = 0; for (let t = 0; t <= 1; t += 0.002) if (f(t) > b + 1e-9) { b = f(t); at = t; } return at; };

test('every fish the game draws has a head that opens, and every guppy strain too', () => {
  for (const id of HEADED) assert.ok(all[id] || id === 'guppy', `${id} has no head`);
  for (const id of ['male', 'female', ...Object.keys(man.guppy.guppy.strains)]) assert.ok(all[`guppy:${id}`], `guppy ${id} has no head lines (tools/fish/heads.mjs GUPPY)`);
  for (const id of FISH) { const m = all[id].m; assert.ok(infoOf(id), `${id}: no head in the manifest`); assert.ok(m.head.some((v, i) => i % 4 === 1 && v > 0), `${id}: its file was not cut (run tools/fish/cut-scans.mjs after an import)`); }
});

test('the skull is the teleost one, inside the skin, and the jaw turns on the quadrate', () => {
  for (const c of ['pm', 'm', 'den', 'art', 'qu', 'hm', 'pop', 'op', 'sop', 'ps', 'f', 'o.o.c', 'hy']) assert.ok(PLANS.teleost.bones.some((b) => b.code === c), `the plan lacks ${c}`);
  for (const id of FISH) {
    const { skull, H } = all[id], c = skull.checks, h = infoOf(id);
    assert.deepEqual(c.outside, [], `${id}: bones through the skin`);
    assert.ok(c.jointGapCm < 1e-3 && c.hingeOffCm < 0.02 * H.unit, `${id}: the joint is open by ${c.jointGapCm} cm or ${c.hingeOffCm} cm off the jaw's pivot`);
    assert.ok(Math.hypot(h.hinge[0] - skull.hinge[0], h.hinge[1] - skull.hinge[1]) < 0.02 * H.unit, `${id}: the game turns the jaw about ${h.hinge}, the skull has its joint at ${skull.hinge}`);
    assert.ok(c.nearestToEye > 0.55, `${id}: a cheek bone runs through the eye (${c.nearestToEye} of its radius)`);
  }
});

test('nothing stands open at rest, and nothing tears or flies off over the whole sweep', () => {
  for (const id of FISH) {
    const { m, H } = all[id], h = infoOf(id), P = headOf(key(id)), R = Math.PI / 180, n = m.pos.length / 3, at = (i, pose) => headPoint([m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]], [0, 1, 2, 3].map((k) => m.head[i * 4 + k]), h, pose);
    let still = 0, moved = 0;
    for (const pose of [[0, 0, 0, 0], [P.jaw * R, 0, 0, 0], [P.jaw * R, P.oper * R, 1, 1], [0, (P.flare ?? P.oper) * R, 0.75, 0], [P.jaw * R * 0.5, P.oper * R, 0.4, 0.5]]) for (let i = 0; i < n; i++) {
      const p = [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]], q = at(i, pose), d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
      if (pose.every((v) => v === 0)) still = Math.max(still, d); else moved = Math.max(moved, d);
      assert.ok(q.every(Number.isFinite));
    }
    assert.ok(still < 1e-6, `${id}: at rest the head is ${still} cm off its model`);
    assert.ok(moved > (H.noMouth ? 0.01 : 0.02) * H.unit && moved < 0.3 * H.unit, `${id}: the farthest point moves ${(moved / H.unit).toFixed(3)} of a length`);
    for (let i = 0; i < n; i++) { assert.ok(m.head[i * 4] >= -0.02 && m.head[i * 4] <= 1.02, `${id}: a share of the jaw of ${m.head[i * 4]}`); assert.ok(m.head[i * 4 + 1] >= -1e-3 && m.head[i * 4 + 1] < 0.35 * H.unit); }
  }
});

test('a shut mouth is shut: seen from the side, no light shows between the lips', () => {      // (corydoras and loach: their barbels stand in the way, looked at by eye)
  for (const id of FISH) {
    const { H, m } = all[id]; if (H.noMouth || ['cory', 'loach'].includes(id)) continue; const w = skinWidth(m, H.unit, H.hinge[0] - 0.2 * H.unit); let open = 0, n = 0;
    for (let i = 0; i + 1 < H.mouth.length; i++) for (let k = 0; k < 6; k++) { const z = H.mouth[i][0] + ((H.mouth[i + 1][0] - H.mouth[i][0]) * k) / 6, y = H.mouth[i][1] + ((H.mouth[i + 1][1] - H.mouth[i][1]) * k) / 6; if (w(z, y - 0.012 * H.unit) <= 0 || w(z, y + 0.012 * H.unit) <= 0) continue; n++; if (w(z, y + 0.002 * H.unit) <= 0 && w(z, y - 0.002 * H.unit) <= 0) open++; }
    assert.ok(n >= 3 && open / n < 0.12, `${id}: ${open} of ${n} places along the lips stand open`);
  }
});

test('the pose of the head has a texel of its own: no backbone reaches it', () => {
  for (const id of HEADED) { const p = spinePlan(id); assert.ok(p.N + 1 < NODES, `${id}: ${p.N} joints of ${NODES}`); }
  assert.match(fs.readFileSync('src/render/creatures/fishskel.js', 'utf8'), /HEAD_TEXEL = NODES - 1/);
});

test('a bite runs front to back: jaw, lip, floor of the mouth, gill covers (Whitlow 2022, Galindo 2019)', () => {
  for (const act of ['bite', 'yawn', 'cough', 'chew']) { const g = peak((t) => ACTS[act].at(t).gape), h = peak((t) => ACTS[act].at(t).hyoid), o = peak((t) => ACTS[act].at(t).oper); assert.ok(g < h && h < o, `${act}: ${g} ${h} ${o}`); const e = ACTS[act].at(1); assert.ok(e.gape + e.hyoid + e.oper < 1e-6); }
  for (const L of [2, 3.5, 6, 12]) { const d = ACTS.bite.dur(L); assert.ok(d >= 0.05 && d <= 0.16, `a ${L} cm fish strikes in ${d.toFixed(3)} s`); }
  assert.ok(peak(breathGape) < peak(breathOper), 'the mouth leads the gill covers in a breath');
});

test('breathing: a zebrafish’s rate, faster when short of oxygen, slower in a big fish', () => {
  assert.ok(breathRate(3.5) * 60 > 80 && breathRate(3.5) * 60 < 130 && breathRate(3.5, 1) * 60 > 140 && breathRate(3.5, 1) * 60 < 190);
  assert.ok(breathRate(12) < breathRate(6) && breathRate(6) < breathRate(2.5));
  for (const id of HEADED) {
    const h = headState(3); let ups = 0, was = false, wide = 0; for (let i = 0; i < 60 * 20; i++) { headStep(h, id, { L: 4, demand: 0, still: false, dt: 1 / 60 }); const up = h.oper > 0.2; if (up && !was) ups++; was = up; wide = Math.max(wide, h.gape); }
    assert.ok(Math.abs(ups / 20 - breathRate(4)) < 0.15, `${id}: ${ups} breaths in 20 s, wanted ${(breathRate(4) * 20).toFixed(0)}`);
    assert.ok(wide < 0.4, `${id} gapes ${wide} while it only breathes`);
  }
});

test('acts end, a startled fish shuts its mouth, only a betta flares, idle fish yawn now and then', () => {
  const run = (h, id, o, s) => { let yawns = 0, top = 0; for (let i = 0; i < s * 60; i++) { if (headStep(h, id, { L: 4, dt: 1 / 60, ...o })) yawns++; top = Math.max(top, h.gape); } return { yawns, top }; };
  const a = headState(1); headAct(a, 'bite', 4); a.chews = 3; assert.ok(run(a, 'neon', { still: false }, 0.2).top > 0.9); run(a, 'neon', { still: false }, 2); assert.equal(a.act, null); assert.equal(a.chews, 0);
  const b = headState(1); headAct(b, 'yawn', 4); assert.ok(run(b, 'neon', { shut: 1 }, 0.5).top < 0.1);
  const c = headState(2), d = headState(2), out = [0, 0, 0, 0]; run(c, 'betta', { flare: 1 }, 2); run(d, 'neon', { flare: 1 }, 2); assert.ok(c.flare > 0.95 && d.flare === 0); assert.ok(headPose(c, 'betta', out)[1] > 0.9);
  run(c, 'betta', { flare: 0 }, 5); assert.equal(c.flare, 0);
  const y = headState(5), r = run(y, 'neon', { still: true }, 3600); assert.ok(r.yawns >= 3 && r.yawns <= 25, `${r.yawns} yawns in an hour`);
});

test('a bent model is brought onto its midline without a step', () => {
  const bend = [[2, 0.1], [1.5, 0.05], [1, 0]]; assert.equal(bendAt(bend, 3), 0.1); assert.equal(bendAt(bend, 0.5), 0); assert.ok(Math.abs(bendAt(bend, 1.75) - 0.075) < 1e-9);
});
