// The backbone of a fish and its muscles (src/sim/fishspine.js), against what was measured on real fish.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spinePlan, poseSpine, snoutOf, jointBend, redMuscle, redEffort, burst, strain, turnBendState, turnBendStep, SPINED, NODES, BEND_N, RAYS, PIVOT } from '../src/sim/fishspine.js';
import { fishStyle, envelope } from '../src/util/fishgait.js';
import { escapeStart, startBend } from '../src/util/fishstart.js';
import fs from 'node:fs';

const TAU = Math.PI * 2, D = 180 / Math.PI, out = new Float64Array(NODES * 4);
const half = (id) => fishStyle(id).sweep / 2;
const amp = (P, k, h) => Math.hypot(jointBend(P, k, 0, h), jointBend(P, k, Math.PI / 2, h));
const angle = (k) => Math.atan2(out[k * 4 + 2], out[k * 4 + 3]);
// the largest error of a bone's length and the largest angle between neighbours, for the pose in `out`
function check(P) {
  let len = 0;
  for (let k = 0; k < P.N; k++) len = Math.max(len, Math.abs(Math.hypot(out[k * 4 + 4] - out[k * 4], out[k * 4 + 5] - out[k * 4 + 1]) - (k < P.n ? P.ds : P.fds)));
  return len;
}

test('every swimming species has a backbone of its own, and it fits the texture row', () => {
  const src = fs.readFileSync(new URL('../src/sim/animals.js', import.meta.url), 'utf8');
  let id = null; const ids = [];
  for (const l of src.split('\n')) { const m = /^  (\w+): \{\s*$/.exec(l); if (m) id = m[1]; if (id && /^\s{4}name: .*kind: 'swim'/.test(l)) ids.push(id); }
  assert.ok(ids.length >= 16, `found ${ids}`);
  for (const k of ids) assert.ok(SPINED.includes(k), `${k} has no plan`);
  for (const id of SPINED) { const P = spinePlan(id); assert.ok(P.N + 1 <= NODES, id); assert.equal(P.N, P.n + RAYS); assert.ok(Math.abs(P.s[P.n] - P.tail) < 1e-9 && Math.abs(P.s[P.N] - 1) < 1e-9, id); }
});

test('counted vertebrae: danio, bullhead, betta and chub inside their published ranges', () => {
  for (const [id, a, b] of [['cpd', 30, 32], ['bullhead', 31, 34], ['betta', 29, 34], ['zacco', 38, 41]]) { const { n } = spinePlan(id); assert.ok(n >= a && n <= b, `${id} ${n}`); }
});

test('no bone changes its length, in a beat, a turn, an escape or all at once', () => {
  for (const id of SPINED) {
    const P = spinePlan(id), e = escapeStart({ L: 4, yaw: 0, to: 2.4, room: 40 }), c = new Float32Array(BEND_N);
    for (let i = 0; i < 40; i++) {
      e.t = (i / 40) * 2.2 * (e.T1 + e.T2);
      for (let j = 0; j < BEND_N; j++) c[j] = startBend(e, j / (BEND_N - 1)) + 0.8;
      poseSpine(P, i * 0.7, half(id), i % 2 ? c : null, out);
      assert.ok(check(P) < 1e-9, `${id} ${check(P)}`);
      for (let k = 0; k <= P.N; k++) assert.ok(Math.abs(Math.hypot(out[k * 4 + 2], out[k * 4 + 3]) - 1) < 1e-9);
    }
  }
});

test('the midline takes the measured path: the tail tip sweeps what the style says, the snout and the body what 44 species do', () => {
  for (const id of SPINED) {
    const P = spinePlan(id), h = half(id), top = new Float64Array(P.N + 1); let snout = 0;
    for (let i = 0; i < 96; i++) { poseSpine(P, i / 96 * TAU, h, null, out); for (let k = 0; k <= P.N; k++) top[k] = Math.max(top[k], Math.abs(out[k * 4])); snout = Math.max(snout, Math.abs(snoutOf(P, out)[0])); }
    assert.ok(Math.abs(top[P.N] / h - 1) < 0.02, `${id} tip ${top[P.N] / h}`);
    if (id === 'tadpole') continue;                                        // (a ball of a body, not a fish: its head swings more)
    assert.ok(Math.abs(snout / h - envelope(0)) < 0.07, `${id} snout ${snout / h}`);
    for (let k = P.stiff + 6; k <= P.n; k++) assert.ok(Math.abs(top[k] / h - envelope(P.s[k])) < 0.01, `${id} at ${P.s[k]}: ${top[k] / h}`);
  }
});

test('the joints bend as a largemouth bass\'s were measured to, though they were worked out without it', () => {
  // (Jayne and Lauder 1995, at 2.4 BL/s: the tail near its tip swings 0.068 BL to a side; joints 0.0188 BL apart)
  const P = spinePlan('neon'), h = 0.068 / envelope(0.969);
  for (const [s, deg] of [[0.435, 0.63], [0.572, 1.1], [0.719, 2.45]]) {
    let k = 0; while (P.s[k] < s) k++;
    const got = amp(P, k, h) * D * 0.0188 / P.ds;
    assert.ok(Math.abs(got - deg) < 0.45, `at ${s}: ${got.toFixed(2)} degrees, the bass ${deg}`);
  }
  // the bend grows towards the tail, and the sideways swing runs 0.3 to 0.4 of a beat ahead of it
  let k = 0; while (P.s[k] < 0.6) k++;
  let zt = 0, zb = -1, bt = 0, bb = -1;
  for (let i = 0; i < 360; i++) { const ph = i / 360 * TAU; poseSpine(P, ph, h, null, out); if (out[k * 4] > zb) { zb = out[k * 4]; zt = i / 360; } const b = jointBend(P, k, ph, h); if (b > bb) { bb = b; bt = i / 360; } }
  const lead = ((bt - zt) % 1 + 1) % 1;
  assert.ok(lead > 0.28 && lead < 0.42, `the swing leads the bend by ${lead}`);
});

test('the skull is stiff and passes into the body without a kink', () => {
  for (const id of SPINED) {
    const P = spinePlan(id), h = half(id); let most = 0, head = 0;
    for (let k = 0; k < P.n; k++) most = Math.max(most, amp(P, k, h));
    for (let k = 0; k < P.stiff; k++) head = Math.max(head, amp(P, k, h));
    assert.ok(head < 1e-9, `${id}: the vertebrae of the Weberian apparatus bend`);
    for (let k = P.stiff; k < P.stiff + 8; k++) assert.ok(amp(P, k, h) < 0.75 * most + 1e-9 || P.tail < 0.7, `${id}: a kink of ${amp(P, k, h) * D} degrees behind the skull`);
  }
});

test('red muscle: one side at a time, on while it is long, off before it is shortest, later towards the tail', () => {
  const P = spinePlan('neon');
  for (const [s, wide] of [[0.33, 0.063], [0.45, 0.061], [0.6, 0.038], [0.77, 0.023]]) {      // (a neon's half width there, tools/steps/fish-outline.mjs)
    let k = 0; while (P.s[k] < s) k++;
    const both = [], on = [], len = [];
    for (let i = 0; i < 400; i++) { const ph = i / 400 * TAU, [l, r] = redMuscle(P, k, ph); both.push(l && r ? 1 : 0); on.push(l); len.push(strain(jointBend(P, k, ph, 0.09) / P.ds, wide)); }
    const duty = on.reduce((a, b) => a + b) / 400;
    assert.ok(Math.abs(duty - burst(P.s[k]).dur) < 0.01 && duty >= 0.33 && duty <= 0.46, `at ${s} on for ${duty}`);
    assert.equal(both.reduce((a, b) => a + b), 0, 'both sides pull at once');
    const start = on.findIndex((v, i) => v && !on[(i + 399) % 400]), end = on.findIndex((v, i) => !v && on[(i + 399) % 400]);
    assert.ok(len[start] > 0.5 * Math.max(...len), `at ${s} it comes on at ${len[start]} of ${Math.max(...len)}`);
    assert.ok(len[end] > 0.99 * Math.min(...len), 'it has let go by the time it is shortest');
    assert.ok(Math.max(...len) > 0.03 && Math.max(...len) < 0.1, `strain ${Math.max(...len)}`);      // (red muscle: 4 to 9 % in sharks and tuna)
  }
  assert.ok(redEffort(2.4) / redEffort(0.7) > 3.5 && redEffort(2.4) / redEffort(0.7) < 5);
});

test('a turn starts behind the skull and passes back along the body', () => {
  const P = spinePlan('zacco'), b = turnBendState(), first = new Array(BEND_N).fill(null);
  for (let i = 0; i < 120; i++) { turnBendStep(b, P, i < 60 ? 3 : 0, 2, 1 / 60); for (let j = 0; j < BEND_N; j++) if (first[j] == null && b.c[j] > 0.7) first[j] = i; }
  for (let j = 1; j < BEND_N; j++) assert.ok(first[j] != null && first[j] >= first[j - 1], `place ${j}: ${first}`);
  assert.ok(first[BEND_N - 1] - first[0] >= 10 && first[BEND_N - 1] - first[0] <= 22, `head to tail in ${first[BEND_N - 1] - first[0]} frames`);
  assert.ok(b.c.every((v) => Math.abs(v) < 0.02), 'it is straight again after the turn');
  // the same at 30 frames a second
  const s60 = turnBendState(), s30 = turnBendState();
  for (let i = 0; i < 24; i++) turnBendStep(s60, P, 3, 2, 1 / 60);
  for (let i = 0; i < 12; i++) turnBendStep(s30, P, 3, 2, 1 / 30);
  for (let j = 0; j < BEND_N; j++) assert.ok(Math.abs(s60.c[j] - s30.c[j]) < 0.35, `${s60.c} | ${s30.c}`);
});

test('nose and tail bend to the side of the turn, about the centre of mass', () => {
  for (const id of ['neon', 'zacco', 'bullhead', 'guppy']) {
    const P = spinePlan(id), c = new Float32Array(BEND_N).fill(1.5);
    poseSpine(P, 0, 0, c, out);
    const [nx] = snoutOf(P, out);
    assert.ok(nx > 0.02 && out[P.N * 4] > 0.05, `${id}: nose ${nx}, tail ${out[P.N * 4]}`);
    assert.ok(Math.abs(out[P.ip * 4]) < 1e-9 && Math.abs(P.s[P.ip] - PIVOT) < 0.03);
    assert.ok(angle(0) > 0 && angle(P.N) < 0);
    let total = angle(0) - angle(P.n); if (id === 'zacco') assert.ok(total > 0.6 && total < 1.2, `bent through ${total}`);
  }
});

test('an escape: the whole side at once, then the tail comes round last, and never tighter than a fish can bend', () => {
  const e = escapeStart({ L: 3, yaw: 0, to: 2.8, room: 40 }), P = spinePlan('neon'), c = new Float32Array(BEND_N);
  let deepest = 0, joint = 0;
  for (let i = 0; i <= 100; i++) {
    e.t = i / 100 * 1.6 * (e.T1 + e.T2);
    for (let j = 0; j < BEND_N; j++) c[j] = startBend(e, j / (BEND_N - 1));
    if (e.t > 0.02 * e.T1 && e.t < e.T1) assert.ok(c.every((v) => v * e.s > 0), 'stage 1 pulls one side only');
    poseSpine(P, 0, 0, c, out);
    let a = 0; for (let k = 0; k < P.n; k++) { let d = angle(k) - angle(k + 1); d = Math.atan2(Math.sin(d), Math.cos(d)); joint = Math.max(joint, Math.abs(d)); a += d; }
    deepest = Math.max(deepest, a * e.s);
  }
  e.t = e.T1 + 0.75 * e.T2;
  assert.ok(startBend(e, 0) * e.s < 0.3 * startBend(e, 1) * e.s, 'the head has straightened while the tail is still hooked round');
  assert.ok(deepest > 1.2 && deepest < 2.8, `bent through ${deepest * D} degrees`);
  assert.ok(joint * D < 11, `one joint bends ${joint * D} degrees`);
});
