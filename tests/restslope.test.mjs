// Where a ground animal settles (sim/facerise.js restSlope): level under its whole body, not at one point.
import test from 'node:test';
import assert from 'node:assert/strict';
import { restSlope, REST_GRADE } from '../src/sim/facerise.js';

test('a slope is measured under the whole body', () => {
  assert.ok(Math.abs(restSlope((x) => x * 0.5, 3, 4) - 0.5) < 1e-9);
  assert.ok(Math.abs(restSlope((x, z) => x * 0.3 + z * 0.4, 0, 0) - 0.5) < 1e-9);
});
test('a cliff is no place to rest, a pebble on level ground is', () => {
  assert.ok(restSlope((x) => x * 1.7, 0, 0) > REST_GRADE);                                         // 60 degrees
  assert.ok(restSlope((x, z) => (Math.hypot(x - 0.4, z) < 0.6 ? 0.8 : 0), 0, 0) < REST_GRADE);     // a pebble under its belly
});
