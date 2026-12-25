// A fish's escape (util/fishstart.js) against the measured one: stages 1 and 2 in 42 ms for a 3.45 cm fish, a third of a school off within 20 ms and two
// thirds within 100 ms (Nadler et al. 2018), then a glide that decays as a tetra's does (0.80 s at 14 cm/s, Calovi et al. 2018).
import test from 'node:test';
import assert from 'node:assert/strict';
import { stages, topSpeed, latency, escapeStart, escapeStep, packBend, BEND_Q, GLIDE_BL } from '../src/util/fishstart.js';

const play = (o, dt = 1 / 240) => { const e = escapeStart(o), r = [{ ...e }]; let way = 0; for (let t = 0; t < 6 && !e.done; t += dt) { escapeStep(e, dt); way += e.u * dt; r.push({ ...e }); } return { e, r, way }; };

test('stages 1 and 2 take 42 ms in a 3.45 cm fish, longer in a bigger one', () => {
  assert.ok(Math.abs(stages(3.45) - 0.042) < 1e-9);
  assert.ok(stages(12) > 2 * stages(3.45) && stages(12) < 0.2);
});

test('a school reacts as measured: a third within 20 ms, two thirds within 100 ms', () => {
  const n = 3000, v = Array.from({ length: n }, (_, i) => latency((i + 0.5) / n));
  assert.ok(Math.abs(v.filter((x) => x <= 0.02).length / n - 1 / 3) < 0.01);
  assert.ok(Math.abs(v.filter((x) => x <= 0.1).length / n - 2 / 3) < 0.01);
  assert.ok(Math.max(...v) <= 0.25);
});

test('it bends into a C to the side it turns to, the tail flips through, and it leaves on the heading it chose', () => {
  for (const to of [2.6, -2.6, 0.8, -1.5, 3.1]) {
    const { e, r } = play({ L: 3.2, yaw: 0.3, to: 0.3 + to, room: 60 }), s = Math.sign(to), c = r.map((x) => x.c * s);
    assert.ok(Math.max(...c) > 1 && Math.max(...c) <= 2.5, `bend ${Math.max(...c)}`);
    assert.ok(Math.min(...c) < -0.2, 'no counter-stroke');
    assert.ok(c.indexOf(Math.max(...c)) < c.indexOf(Math.min(...c)));
    assert.ok(Math.abs(Math.atan2(Math.sin(e.yaw - 0.3 - to), Math.cos(e.yaw - 0.3 - to))) < 1e-6);
    // the bend comes before the speed: nothing sets off without a movement of the body
    assert.ok(c.indexOf(Math.max(...c)) < r.findIndex((x) => x.u > 0.5 * topSpeed(3.2)));
  }
});

test('the glide decays as a real tetra does, and at any frame rate it goes the same way', () => {
  const D = GLIDE_BL * 3.03; assert.ok(Math.abs(D / 14 - 0.8) < 0.01, 'the time constant at 14 cm/s');
  const a = play({ L: 3.2, yaw: 0, to: 2, room: 60 }, 1 / 240), b = play({ L: 3.2, yaw: 0, to: 2, room: 60 }, 1 / 30);
  assert.ok(Math.abs(b.way / a.way - 1) < 0.2, `${b.way.toFixed(1)} against ${a.way.toFixed(1)} cm`);
  assert.ok(a.way / 3.2 > 4 && a.way / 3.2 < 14, `${(a.way / 3.2).toFixed(1)} body lengths`);
});

test('it leaves no faster than the water ahead of it allows, and never stands still', () => {
  for (const L of [2.2, 4, 12]) for (const room of [0, 3, 10, 30, 90]) {
    const { e, way } = play({ L, yaw: 0, to: 2.8, room });
    assert.ok(way <= room + 1.6 * L, `L ${L}, room ${room}: ${way.toFixed(1)} cm`);
    assert.ok(e.done && Number.isFinite(e.yaw));
  }
});

test('the bend fits its instance word', () => {
  assert.equal(packBend(0), 0);
  for (let c = -2.8; c <= 2.8; c += 0.1) if (Math.abs(c) > 0.03) { const w = packBend(c); assert.ok(w > 0 && w < 2); assert.ok(Math.abs((w - 1) * BEND_Q - c) < 1e-9); }
});
