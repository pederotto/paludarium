// Who is up when (util/diel.js): a night animal is livelier in the dark than by day, a day animal the other way round.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dielActivity, asleepBy, callMood, fishPace } from '../src/util/diel.js';

test('night animals are up at night, day animals by day, dusk animals most while the light changes', () => {
  assert.ok(dielActivity('night', 0.03) > 3 * dielActivity('night', 1));
  assert.ok(dielActivity('day', 1) > 3 * dielActivity('day', 0.03));
  assert.equal(dielActivity(undefined, 0.5), 0.3 + 0.9 * 0.5);              // (the dart frogs' curve, as it was)
  assert.ok(dielActivity('dusk', 0.3) > dielActivity('dusk', 0.03) && dielActivity('dusk', 0.03) > 2 * dielActivity('dusk', 1));
  for (const d of ['day', 'night', 'dusk']) for (let l = 0; l <= 1; l += 0.05) { const v = dielActivity(d, l); assert.ok(v >= 0.19 && v <= 1.21); }
});

test('night frogs sleep by day and call after dark; dart frogs call in the morning', () => {
  assert.ok(asleepBy('night', 1) && !asleepBy('night', 0.03) && !asleepBy('day', 1) && !asleepBy(undefined, 1));
  assert.ok(callMood('night', 21 * 60, 480, 1200, 0.03) > 10 * callMood('night', 12 * 60, 480, 1200, 1));
  assert.ok(callMood('day', 9 * 60, 480, 1200, 1) > 5 * callMood('day', 15 * 60, 480, 1200, 1));
  assert.ok(callMood('dusk', 60, 480, 1200, 0.03) > 0.3);                   // (past midnight: still the same night)
});

test('a day fish slows down in the dark, a night fish by day', () => {
  assert.ok(fishPace('day', 1) === 1 && fishPace('day', 0.03) < 0.4 && fishPace('night', 0.03) > 0.8 && fishPace('night', 1) < 0.35);
});
