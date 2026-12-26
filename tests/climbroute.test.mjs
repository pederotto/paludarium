// The way a frog climbs (sim/climbroute.js): along a line of contact points with their surfaces, moved and turned by its limbs only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { carryYaw, headingOn, rideNormal, mountArc, dressRoute, routeLength, routeStep, routeTurn, routeAt, HOLD_MAX } from '../src/sim/climbroute.js';
import { surfaceFrame } from '../src/util/contain.js';
import { climbState, CRAWL } from '../src/util/climb.js';

const V = (x, y, z) => ({ x, y, z }), near = (a, b, e = 1e-6) => Math.abs(a - b) < e, UP = V(0, 1, 0);
let seed = 5; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const forward = (n, yaw) => surfaceFrame(n.x, n.y, n.z, yaw).slice(0, 3);

test('a body facing a wall and tipped onto it faces up, and back down onto the ground it faces away', () => {
  for (const out of [V(0, 0, 1), V(1, 0, 0), V(-0.6, 0, 0.8)]) {
    const at = headingOn(UP, -out.x, 0, -out.z), up = forward(out, carryYaw(UP, out, at));
    assert.ok(near(up[1], 1, 1e-6), `up the wall: ${up}`);
    const down = headingOn(out, 0, -1, 0), away = forward(UP, carryYaw(out, UP, down));
    assert.ok(near(away[0], out.x, 1e-6) && near(away[2], out.z, 1e-6), `away from it: ${away}`);
  }
});

test('the normal of a line is square to it: up on the level, outward on the plumb', () => {
  const out = V(1, 0, 0);
  assert.ok(near(rideNormal(V(-1, 0, 0), out).y, 1)); assert.ok(near(rideNormal(V(0, 1, 0), out).x, 1));
  for (let k = 0; k < 200; k++) { const d = V(-rnd(), rnd() * 2 - 0.4, rnd() - 0.5), n = rideNormal(d, out); assert.ok(near(Math.hypot(n.x, n.y, n.z), 1, 1e-6)); assert.ok(Math.abs(n.x * d.x + n.y * d.y + n.z * d.z) < 1e-6); }
});

// ground, a stem with its foot at x = 0 climbed on its +x side, then out along a leaf
function stemRoute() {
  const out = V(1, 0, 0), g = V(6, 0, 0); g.n = UP; g.ground = true;
  const leaf = V(-3, 10.5, 1); leaf.n = V(0, 1, 0);
  return dressRoute([g, ...mountArc(V(0.3, 0, 0), out, 2.5, V), V(0.3, 5, 0), V(0.3, 9, 0), leaf], out, V);
}

for (const gait of ['crawl', 'pulse']) test(`${gait}: up a stem and down again, every advance and turn while its limbs work`, () => {
  const path = stemRoute(), cum = routeLength(path), body = { pos: V(6, 0, 0), yaw: Math.PI / 2 }, cl = climbState(rnd, gait), dt = 1 / 30;      // (it starts facing the wrong way)
  const R = { path, cum, s: 0, dir: 1 }; let still = 0, off = 0, steepest = 0, t = 0;
  for (const dir of [1, -1]) {
    R.dir = dir; let left = Infinity, n0 = null, f0 = null; const cap = t + 90;
    while (left > 0.12 && t < cap) {
      const p0 = { ...body.pos }, y0 = body.yaw, r = routeStep(body, R, cl, { bodyLen: 4, rnd }, dt); t += dt; left = r.left;
      const moved = Math.hypot(body.pos.x - p0.x, body.pos.y - p0.y, body.pos.z - p0.z);
      if (!r.act) { still++; assert.equal(moved, 0, 'moved with its limbs still'); assert.equal(body.yaw, y0, 'turned with its limbs still'); }
      // along the surface only what its limbs give; toward or off it only the grip
      if (n0) {
        const d = [body.pos.x - p0.x, body.pos.y - p0.y, body.pos.z - p0.z], k = d[0] * n0.x + d[1] * n0.y + d[2] * n0.z, along = Math.hypot(d[0] - k * n0.x, d[1] - k * n0.y, d[2] - k * n0.z);
        assert.ok(along <= r.adv * 1.02 + 1e-9, `went ${along} along the surface, its limbs gave ${r.adv}`);
        assert.ok(Math.abs(k) <= HOLD_MAX * dt + r.adv + 1e-9, `the grip moved it ${k}`);      // (rearing up its middle rises as its hind end comes in)
      }
      const f = forward(r.n, body.yaw), at = routeAt(path, cum, R.s, {});
      if (f0) { const turn = Math.acos(Math.min(1, f[0] * f0[0] + f[1] * f0[1] + f[2] * f0[2])); assert.ok(turn < 0.6, `the body jumped round by ${turn} rad in one tick`); }
      f0 = f; n0 = r.n; off = Math.max(off, Math.hypot(body.pos.x - at.x, body.pos.y - at.y, body.pos.z - at.z)); if (R.s > 5 && R.s < 9) steepest = Math.max(steepest, Math.abs(f[1]));
    }
    assert.ok(left <= 0.12, `${dir > 0 ? 'up' : 'down'}: ${left.toFixed(1)} cm short after 90 s`);
  }
  assert.ok(steepest > 0.95, `on the stem it should head up it: ${steepest}`);
  assert.ok(off < 0.9, `strayed ${off.toFixed(2)} cm from its line`);
  if (gait === 'pulse') assert.ok(still > 50, 'a dart frog holds between its pulses');
});

test('pushed aside or along while it climbs, it takes the push in and climbs on; the way through the surface is closed', () => {
  const path = stemRoute(), body = { pos: V(6, 0, 0), yaw: -Math.PI / 2 }, cl = climbState(rnd, 'crawl'), R = { path, s: 0, dir: 1 }; let r = {}, deep = 0;
  for (let i = 0; i < 1800 && !r.there; i++) {
    if (i % 60 === 30) { body.pos.x += (rnd() - 0.5) * 0.6; body.pos.y += (rnd() - 0.5) * 0.6; body.pos.z += (rnd() - 0.5) * 0.6; }
    r = routeStep(body, R, cl, { bodyLen: 4, rnd }, 1 / 30); const at = routeAt(path, R.cum, R.s, {});
    if (i % 60 > 50 || i % 60 < 30) deep = Math.min(deep, (body.pos.x - at.x) * at.n.x + (body.pos.y - at.y) * at.n.y + (body.pos.z - at.z) * at.n.z);
  }
  assert.ok(r.there, `stopped ${r.left} short`); assert.ok(deep > -0.12, `${deep.toFixed(2)} cm inside the stem`);
});

test('a leaf that tilts away from the frog is hauled up onto, not circled', () => {
  const base = V(32.1, 26.2, -15); base.n = V(-0.63, 0.76, -0.15); base.ground = true;
  const top = V(31.8, 29.8, -17.3); top.n = V(0.14, 0.8, -0.59);
  const path = dressRoute([base, V(32, 27.4, -15.8), V(31.9, 28.6, -16.5), top], V(0.1, 0, 0.99), V, 1.9);
  for (let k = 0; k < 12; k++) {
    const body = { pos: V(32.1, 26.2, -15), yaw: k / 2 }, cl = climbState(rnd, 'crawl', 'redeye'), R = { path, s: 0, dir: 1 }; let t = 0, left = 9;
    while (left > 0.15 && t < 12) { left = routeStep(body, R, cl, { bodyLen: 6.4, rnd }, 1 / 30).left; t += 1 / 30; }
    assert.ok(left <= 0.15, `from yaw ${k / 2}: ${left.toFixed(1)} cm short after 12 s`);
  }
});

for (const [gait, L] of [['pulse', 3], ['crawl', 6.4]]) test(`${gait}: out of the water up a pane, along it and head first down onto the land`, () => {
  const half = L / 2 + 0.15, N = V(0, 0, -1), on = (x, y) => { const q = V(x, y, 0); q.n = N; return q; }, top = half + 1.5;
  for (const [along, d] of [[0, 1], [4, 0.8 * half], [-9, half]]) for (let k = 0; k < 6; k++) {
    const w = V(0, 0, -d); w.n = UP;
    const path = dressRoute([w, ...mountArc(V(0, 0, 0), N, Math.min(d, half), V, { rise: half }), on(0, top), ...(along ? [on(along, top)] : []), ...mountArc(V(along, 0.5, 0), N, half, V, { rise: half, down: true })], N, V, 1.5);
    const body = { pos: V(0, 0, -d), yaw: k }, cl = climbState(rnd, gait), R = { path, s: 0, dir: 1 }; let t = 0, r = {};
    while (!r.there && t < 25) { r = routeStep(body, R, cl, { bodyLen: L, urgency: 1.3, rnd }, 1 / 30); t += 1 / 30; }
    assert.ok(r.there, `${along} cm along, from yaw ${k}: ${r.left.toFixed(1)} cm short after 25 s, at ${R.s.toFixed(1)}`);
    assert.ok(forward(r.n, body.yaw)[2] < -0.7, 'it comes down facing away from the pane');
  }
});

test('turning round on a perch is stepped, not spun', () => {
  const body = { pos: V(0, 0, 0), yaw: 0 }, cl = climbState(rnd, 'crawl'); let t = 0, top = 0;
  while (!routeTurn(body, 1.2, cl, { rnd }, 1 / 30) && t < 20) { const y = body.yaw; t += 1 / 30; routeTurn(body, 1.2, cl, { rnd }, 1 / 30); top = Math.max(top, Math.abs(body.yaw - y)); }
  assert.ok(Math.abs(body.yaw - 1.2) < 0.05 && t > 0.5, `${body.yaw} after ${t} s`); assert.ok(top < CRAWL.yawCycle * 0.2);
});
