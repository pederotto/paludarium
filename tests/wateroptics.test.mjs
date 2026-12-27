// The water's optics (src/util/wateroptics.js) against what is measured in real water.
import test from 'node:test';
import assert from 'node:assert/strict';
import { waterOptics, HAZE } from '../src/util/wateroptics.js';

const T = (see, cm) => see.map((c) => Math.exp(-c * cm));

test('clean water over a tank\'s depth takes next to nothing, and red first', () => {
  const o = waterOptics();
  const t = T(o.see, 45);
  assert.ok(t.every((x) => x > 0.82), `45 cm of clear water lets ${t.map((x) => x.toFixed(2))} through`);
  assert.ok(t[0] < t[1] && t[1] < t[2], 'red goes first');
  // Pope & Fry 1997: 0.2644 per m at 610 nm
  assert.ok(Math.abs((o.see[0] - HAZE) * 100 - 0.2644) < 0.001);
});

test('blackwater goes amber: blue is taken first, more of it the deeper', () => {
  const o = waterOptics({ tannin: 8 }), a = T(o.see, 20), b = T(o.see, 60);
  assert.ok(a[0] > a[1] && a[1] > a[2]);
  assert.ok(b[2] < 0.05 && b[0] > 0.55, `60 cm of it lets ${b.map((x) => x.toFixed(2))} through`);
  assert.ok(o.tint[0] > 2 * o.tint[2]);
});

test('algae leave green, silt goes brown and thick, nothing shines brighter than the lamp', () => {
  const g = waterOptics({ algae: 1 }), s = waterOptics({ silt: 1 });
  assert.ok(g.tint[1] > g.tint[0] && g.tint[1] > g.tint[2]);
  assert.ok(s.tint[0] > s.tint[1] && s.tint[1] > s.tint[2]);
  assert.ok(T(s.see, 30).every((x) => x < 0.15), 'you cannot see 30 cm through mud');
  for (const o of [g, s, waterOptics(), waterOptics({ tannin: 20 })]) assert.ok(o.glow.every((x) => x > 0 && x <= 0.2));
});
