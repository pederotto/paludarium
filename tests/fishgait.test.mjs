// A fish's tail beats as its speed through the water says (util/fishgait.js), within what is measured on real fish: Strouhal number 0.24 … 0.35 in the
// middle half of 44 species, 0.15 … 0.82 over all (Di Santo et al. 2021), tail sweep 0.15 … 0.21 of the body, the head nearly still.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fishStyle, fishGaitState, fishGaitStep, kickOf, kickWay, envelope, waveAmp, packFins, FIN_Q } from '../src/util/fishgait.js';

const FISH = { neon: 3.25, cardinal: 3.45, ember: 2.17, cpd: 2.12, tanichthys: 4.2, guppy: 3.3, betta: 5.1, pygmy: 3, cory: 4.1, oto: 3, loach: 7, zacco: 12.5, hillloach: 6.5, bullhead: 10.8, bedotia: 9.6 };
const run = (id, u, { sec = 12, dt = 1 / 60, ...x } = {}) => {
  const g = fishGaitState(1.3), st = fishStyle(id), L = FISH[id];
  let ph = g.phase, way = 0, peak = 0, sum2 = 0, n = 0;
  const p0 = g.phase;
  for (let t = 0; t < sec; t += dt) { way += fishGaitStep(g, st, { u, L, dt, ...x }) * u * dt; if (t > 2) { peak = Math.max(peak, g.sweep); sum2 += g.sweep ** 2; n++; } ph = g.phase; }
  return { hz: (ph - p0) / (2 * Math.PI) / sec, way, peak, rms: Math.sqrt(sum2 / n), g, L, st, sec };
};

test('a steady swimmer: Strouhal number and stride of a real fish, at every size', () => {
  for (const id of Object.keys(FISH)) for (const U of [1.3, 2, 3]) {
    const u = U * FISH[id], r = run(id, u, { steady: true }), S = r.hz * r.peak * r.L / u;
    assert.ok(S >= 0.24 && S <= 0.35, `${id} at ${U} BL/s: Strouhal ${S.toFixed(2)}`);
    assert.ok(r.peak >= 0.15 && r.peak <= 0.21, `${id}: sweep ${r.peak.toFixed(2)} BL`);
  }
});

test('a small fish beats faster than a big one at the same speed, and any fish faster when it swims faster', () => {
  assert.ok(run('ember', 6, { steady: true }).hz > 3 * run('zacco', 6, { steady: true }).hz);
  assert.ok(run('neon', 10, { steady: true }).hz > 1.8 * run('neon', 5, { steady: true }).hz);
});

test('a fish hanging in the water holds its tail nearly still and rows with its pectorals', () => {
  for (const id of Object.keys(FISH)) {
    const r = run(id, 0);
    assert.ok(r.peak <= 0.031, `${id}: the tail sweeps ${r.peak.toFixed(3)} BL at rest`);
    assert.ok(r.g.fins > 0.9 * r.st.fin, `${id}: the fins do not row`);
  }
  const fast = run('guppy', 3 * FISH.guppy);
  assert.ok(fast.g.fins < 0.2, 'fins folded back at speed');
  assert.equal(run('bullhead', 0, { still: true }).hz, 0);
});

test('a tetra kicks and glides, and covers exactly the way its mean speed says, at any frame rate', () => {
  for (const dt of [1 / 120, 1 / 60, 1 / 25, 0.1]) for (const U of [0.8, 1.5, 3]) {
    const u = U * FISH.neon, r = run('neon', u, { dt, sec: 30 }), want = u * Math.round(30 / dt) * dt;
    assert.ok(Math.abs(r.way / want - 1) < 0.06, `dt ${dt.toFixed(3)}, ${U} BL/s: way ${(r.way / want).toFixed(3)} of the mean`);
  }
  const g = fishGaitState(0), st = fishStyle('neon'), f = [], sw = [];
  for (let i = 0; i < 600; i++) { f.push(fishGaitStep(g, st, { u: 4, L: 3.25, dt: 1 / 60 })); sw.push(g.sweep); }
  assert.ok(Math.max(...f) / Math.min(...f) > 1.8, 'the speed surges and decays');
  assert.ok(sw.filter((s) => s < 0.02).length > 0.5 * sw.length, 'the body is straight through the glide');
  for (let k = 0; k < 5; k++) assert.ok(Math.abs(kickWay(k + 1, 0.2, 1) - k - 1) < 1e-9);
});

test('a bottom fish scoots: a flick, a slide, a rest; it never creeps along with a still tail', () => {
  for (const id of ['bullhead', 'cory', 'hillloach', 'oto']) {
    const g = fishGaitState(0), st = fishStyle(id), L = FISH[id], v = [], sw = [], u = 0.15 * L;
    for (let i = 0; i < 1800; i++) { v.push(fishGaitStep(g, st, { u, L, dt: 1 / 60 })); sw.push(g.sweep); }
    const slow = v.filter((x) => x < 0.35).length / v.length;
    assert.ok(slow > 0.4, `${id}: at rest ${(100 * slow).toFixed(0)}% of the time between scoots`);
    assert.ok(Math.max(...sw) >= 0.1, `${id}: no flick`);
    // (going its fastest right after the flick, never while it has not beaten for a while)
    const top = v.indexOf(Math.max(...v)); assert.ok(Math.max(...sw.slice(Math.max(0, top - 40), top + 1)) > 0.08);
    assert.ok(Math.abs(v.reduce((t, x) => t + x, 0) / v.length - 1) < 0.08);
  }
});

test('a glide decays with the measured time constant, and at the measured speed a 3 cm tetra kicks about twice a second', () => {
  const T = 1.2, b = 0.18, h = 1e-4, v = (c) => (kickWay(c + h, b, T) - kickWay(c, b, T)) / h;
  const c0 = 0.3, c1 = 0.9, tau = (c1 - c0) * T / Math.log(v(c0) / v(c1));
  assert.ok(Math.abs(tau - 0.8) < 0.01, `tau ${tau.toFixed(3)} s`);
  const K = kickOf(14 / 3, 3);
  assert.ok(K.T >= 0.4 && K.T <= 0.6, `a kick every ${K.T} s`);
});

test('a dart is never a glide', () => {
  const g = fishGaitState(0), st = fishStyle('neon');
  for (let i = 0; i < 200; i++) assert.equal(fishGaitStep(g, st, { u: 10, L: 3.25, dt: 1 / 60, steady: true }), 1);
});

test('the sweep along the body: a little at the snout, least behind the head, all of it at the tail tip', () => {
  assert.ok(Math.abs(envelope(1) - 1) < 1e-9 && envelope(0) < 0.3 && envelope(0.23) < envelope(0) && envelope(0.5) < 0.35);
  let m = 0; for (let s = 0; s <= 1; s += 0.01) if (envelope(s) < envelope(m)) m = s;
  assert.ok(m > 0.15 && m < 0.35, `least at ${m}`);
});

test('what the shader is handed: half the sweep in mesh cm; the fins pack and unpack', () => {
  const g = { ...fishGaitState(2), sweep: 0.18, fins: 0.6, finPh: 5.5 };
  assert.ok(Math.abs(waveAmp(g, 3.25) - 0.2925) < 1e-9);
  const z = packFins(g), s = Math.floor(z / FIN_Q) / 15, ph = z - Math.floor(z / FIN_Q) * FIN_Q;
  assert.ok(Math.abs(s - 0.6) < 0.04 && Math.abs(ph - 5.5) < 1e-6);
});
