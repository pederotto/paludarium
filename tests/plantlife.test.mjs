// The life of a plant's leaves (util/plantlife.js) and the plants that carry it (sim/foliage.js, render/geo.js organs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { LIFE, lifeOf, clockRate, windows, organLook, presence, bloomDays, scapeOf, scapeSize, packOrgan, unpackOrgan, packState, findOrgans, BODY, SCAPE, PLANT_DAYS, ROT_DAYS } from '../src/util/plantlife.js';
import { FOLIAGE, shadeInside, weld, hibiscusLeaves } from '../src/sim/foliage.js';
import { FLOWERING } from '../src/sim/flowering.js';
import { stepBloom } from '../src/sim/bloom.js';
import { PLANTS as ROWS } from '../src/content/economy.js';

const near = (a, b, e, m) => assert.ok(Math.abs(a - b) <= e, `${m}: ${a} vs ${b}`);

test('an organ survives being packed into one float32', () => {
  for (let i = 0; i < 400; i++) {
    const o = { az: (i * 0.37) % 6.28, el: ((i * 0.13) % 1) * Math.PI / 2, phase: (i * 0.618) % 1, rank: (i * 0.41) % 1 };
    const w = packOrgan(o), q = unpackOrgan(Math.fround(w));
    assert.equal(Math.fround(w), w, 'exact in a float32'); assert.ok(w >= 0);
    near(Math.cos(q.az - o.az), 1, 0.002, 'azimuth'); near(q.el, o.el, 0.03, 'slope'); near(q.phase, o.phase, 0.016, 'phase'); near(q.rank, o.rank, 0.017, 'rank');
  }
});

test("a plant's state packs a flower stem and rot without mixing them", () => {
  for (const d of [0, 0.3, 0.99]) for (const s of [0, 0.5, 1, 1.9]) { const v = Math.fround(packState(d, s)); near(v % 1, d, 1e-3, 'rot'); near(Math.floor(v) / 64, s, 1 / 64, 'stem'); }
});

test('every plant for sale has a life of its own, with its leaf in real days', () => {
  for (const id of Object.keys(ROWS)) { assert.ok(LIFE[id], id + ' has no row in LIFE'); const { E, O } = windows(lifeOf(id)); assert.ok(E > 0 && O > 0 && E + O < 0.7, id); }
  near(1 / clockRate(LIFE.vallisneria), 104 / PLANT_DAYS, 1e-9, 'a vallisneria leaf: 3.5 turnovers a year');
});

test('a leaf unrolls, stands green, yellows before it browns, and is gone at the end', () => {
  for (const [id, L] of Object.entries(LIFE)) {
    const { E, O } = windows(L);
    assert.ok(organLook(L, 0).size < 0.2 && organLook(L, 1).size < 0.01, id);
    const mid = organLook(L, (E + 1 - O) / 2); near(mid.size, 1, 0.01, id); assert.ok(mid.yellow < 0.01 && mid.brown < 0.01, id);
    let py = 0, pb = 0;
    for (let a = 0.5; a <= 1; a += 0.01) { const q = organLook(L, a); assert.ok(q.yellow >= q.brown - 1e-6, id + ' browns before it yellows'); assert.ok(q.yellow >= py - 1e-9 && q.brown >= pb - 1e-9, id); py = q.yellow; pb = q.brown; }
    assert.ok(organLook(L, 1 - O * 1.2, 0.3).yellow > organLook(L, 1 - O * 1.2, 1).yellow, id + ': a weak plant gives up its old leaves early');
  }
});

test('no leaf jumps: size, colour and pose change by small steps over a whole turn of the clock', () => {
  for (const [id, L] of Object.entries(LIFE)) { let p = organLook(L, 0); for (let a = 0.0004; a <= 1; a += 0.0004) { const q = organLook(L, a); for (const k of ['size', 'roll', 'up', 'sag', 'yellow', 'brown']) assert.ok(Math.abs(q[k] - p[k]) < 0.3, `${id} ${k} at ${a.toFixed(3)}`); p = q; } }
});

test('a seedling has a few leaves, a grown plant all of them', () => {
  const ranks = Array.from({ length: 20 }, (_, i) => i / 19), n = (g) => ranks.filter((r) => presence(g, r) > 0.5).length;
  assert.ok(n(0.15) <= 4 && n(0.15) >= 1); assert.ok(n(0.5) > n(0.15)); assert.equal(n(1), 20);
});

test('flowers come and go within a tank day or two of play, and never faster than one can see', () => {
  const orchid = bloomDays({ budDays: 60, openDays: 150, fadeDays: 20, restDays: 200 });
  assert.ok(orchid.openDays === 5 && orchid.budDays === 2 && orchid.restDays < 8);
  assert.ok(bloomDays({ budDays: 5, openDays: 3, fadeDays: 2, restDays: 8 }).openDays >= 2);
  assert.equal(scapeOf(null), 0); assert.equal(scapeOf({ stage: 'open', t: 0.4 }), 1); assert.equal(scapeOf({ stage: 'rest', t: 0.4 }), 0);
  assert.equal(scapeSize(1), 1); assert.ok(scapeSize(1.99) < 0.02);
});

test('the flowers of a dead plant are gone long before the plant has rotted', () => {
  const cycle = bloomDays({ budDays: 60, openDays: 150, fadeDays: 20, restDays: 200 }), b = { stage: 'fade', t: 0, k: 1 };
  let days = 0; while (b.stage !== 'rest' && days < 30) { stepBloom(b, cycle, { health: 0, grown: 1, light: 0 }, 0.05); days += 0.05; }
  assert.ok(days < ROT_DAYS / PLANT_DAYS, `${days} days, rot ${ROT_DAYS / PLANT_DAYS}`);
  const bud = { stage: 'bud', t: 0.5, k: 1 }; assert.equal(stepBloom(bud, cycle, { health: 0, grown: 1, light: 0 }, 0.01), 'blast');
});

test('a leaf and the stalk that carries it are one organ', () => {
  const c = [{ from: [0, 0, 0], to: [0, 2, 0], leaf: false }, { from: [0, 2, 0], to: [1, 4, 0], leaf: true }, { from: [0, 0, 0], to: [3, 0, 0], leaf: true }, { from: [0, 0, 0], to: [0, 9, 0], scape: true }];
  const { parts, count } = findOrgans(c);
  assert.equal(count, 2); assert.equal(parts[0].organ, parts[1].organ); assert.deepEqual(parts[1].pivot, [0, 0, 0]); assert.notEqual(parts[2].organ, parts[1].organ); assert.equal(parts[3].organ, SCAPE);
});

test('the plants built leaf by leaf: finite, within budget, leaves that can age one by one', () => {
  for (const [id, sp] of Object.entries(FOLIAGE)) {
    const g = shadeInside(sp.build()), A = g.attributes, n = A.position.count;
    assert.ok(n / 3 <= 8000, `${id}: ${n / 3} triangles`);
    for (const k of ['position', 'normal', 'color', 'sway', 'organ']) { assert.ok(A[k], id + ' ' + k); assert.ok(A[k].array.every(Number.isFinite), id + ' ' + k); }
    for (const v of A.sway.array) assert.ok(v >= 0 && v <= 1.001, id + ' sway ' + v);
    const own = new Set(); for (let i = 0; i < n; i++) if (A.organ.getW(i) >= 0) own.add(A.organ.getW(i));
    assert.ok(own.size >= 5, `${id}: ${own.size} organs`);
    if (sp.flower?.build === undefined && sp.flower) { let s = 0; for (let i = 0; i < n; i++) if (A.organ.getW(i) === SCAPE) s++; assert.ok(s > 0, id + ' blooms but has no flower stem'); }
    const w = weld(g); assert.equal(w.index.count, n, id); assert.ok(w.attributes.position.count < n * 0.75, `${id}: ${w.attributes.position.count} corners of ${n}`);
    for (const i of [0, 7, n >> 1, n - 1]) for (let c = 0; c < 3; c++) assert.ok(Math.abs(w.attributes.position.array[w.index.array[i] * 3 + c] - A.position.array[i * 3 + c]) < 1e-3, id + ' corner');
    g.computeBoundingBox(); assert.ok(g.boundingBox.min.y > -1.6, `${id} reaches ${g.boundingBox.min.y} under the ground`);
  }
  assert.ok(hibiscusLeaves().attributes.organ);
});

test('flower stems of the flowering plants are stems, not leaves', () => {
  for (const id of ['masdevallia', 'dracula', 'cuthbertsonii', 'sinningia']) { const o = FLOWERING[id].build().attributes.organ; let s = 0; for (let i = 0; i < o.count; i++) if (o.getW(i) === SCAPE) s++; assert.ok(s > 0, id); }
  assert.equal(BODY, -1);
});
