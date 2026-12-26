// The body-first movement rule (owner, 6 Oct 2026; CLAUDE.md "Movement rule"): a frog moves itself only while a body movement is playing
// (skeleton keys + the muscles that drive them), and root motion comes out of that movement, never the other way round.
import test from 'node:test';
import assert from 'node:assert/strict';
import { swimState, swimStep, strokeAngles, KICK } from '../src/util/gait.js';
import { swimProfile } from '../src/util/bodyplan.js';
import { swimMotion, queuePush, DRIFT_MAX } from '../src/util/swimturn.js';
import { climbState, climbStep } from '../src/util/climb.js';

const prof = swimProfile('toad'), dt = 0.05;
let seed = 11; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

test('no stroke playing: no yaw, no side step, speed only decays, a passive drift is bounded', () => {
  const st = swimState(rnd); let idle = 0, v0 = 0, act0 = 1;
  for (let i = 0; i < 6000; i++) {
    if (i % 200 === 0) { st.steer = rnd() * 2 - 1; st.hold = rnd() < 0.3 ? 1 : 0; }
    if (i % 90 === 0) queuePush(st, rnd() * 3 - 1.5, rnd() * 3 - 1.5);
    const floating = (i % 700) > 400;
    swimStep(st, prof, { urgency: rnd(), steer: st.steer, floating, rnd }, dt);
    const m = swimMotion(st, prof, {}, dt), speed = Math.hypot(m.px, m.pz) / dt;
    if (!st.act) {
      idle++;
      assert.equal(m.dyaw, 0, 'turned with no stroke');
      assert.equal(m.side, 0, 'slid sideways with no stroke');
      if (speed > 0) {                                                // a push moves a body with no stroke only as a bounded passive drift of a floater or sitter
        assert.ok((st.fl ?? 0) > 0.5 || (st.sit ?? 0) > 0.5, 'a swimmer was pushed along with no kick');
        assert.ok(speed <= DRIFT_MAX + 1e-9, `drift ${speed} cm/s`);
      }
      // (the first tick of a diamond hold is the last tick of the stroke: its phase still advanced; a start from rest is the todo below)
      if (act0 === 0 && v0 > 1e-6) assert.ok(st.v <= v0 + 1e-9, `speed grew with no stroke: ${v0} -> ${st.v}`);
    }
    v0 = st.v; act0 = st.act;
  }
  assert.ok(idle > 500, `too few idle ticks to mean anything: ${idle}`);
});

test('the legs move while they drive: the stroke pose changes through the kick window', () => {
  const a = new Float32Array(9), b = new Float32Array(9);
  strokeAngles(0.10, a); strokeAngles(0.16, b);
  let d = 0; for (let k = 0; k < 8; k++) d = Math.max(d, Math.abs(a[k] - b[k]));
  assert.ok(d > 5, `the legs hardly move during the kick: ${d} deg`);
});

// (known violations are kept here as `todo`, so they show in the report and cannot be forgotten: none since 26 Dec 2026)
test('a resting frog does not start moving before its first kick', () => {
  // a floater woken at any phase of its idle paddle (the diamond hold, the glide, mid-kick) is at 0 until a leg drives
  const st = swimState(() => 0.5);
  for (let k = 0; k < 100; k++) {
    st.fl = 1; st.v = 0; st.phase = k / 100; st.hold = 0; st.rest = 0; st.alt = 0;
    swimStep(st, prof, { urgency: 0.5, floating: false, wake: true, rnd: () => 0.5 }, dt);
    const p = st.phase - Math.floor(st.phase);
    if (!(p < KICK.thrust && st.act)) assert.equal(st.v, 0, `phase ${(k / 100).toFixed(2)}: ${st.v} cm/s with no leg driving`);
  }
  // and from rest it does get going: a few strokes later it moves
  const s2 = swimState(() => 0.5); s2.fl = 1; s2.v = 0; let top = 0;
  for (let i = 0; i < 100; i++) { swimStep(s2, prof, { urgency: 0.5, wake: true, rnd: () => 0.5 }, dt); top = Math.max(top, s2.v); }
  assert.ok(top > 1, `never got going: ${top}`);
});
test('spin on the spot turns only with a stroke playing', () => {
  const st = swimState(rnd); st.act = 0;
  assert.equal(swimMotion(st, prof, { intent: 'spin', dir: 1 }, dt).dyaw, 0);                      // no spin movement at all: no yaw
  for (const style of ['pivot', 'opposed']) {
    const s = swimState(rnd); let out = 0, any = 0;
    for (let k = 0; k < 200; k++) {
      swimStep(s, prof, { spin: 1, spinStyle: style, rnd }, dt);
      const d = swimMotion(s, prof, { intent: 'spin', dir: 1 }, dt).dyaw;
      if (d) { any++; if (!s.act) out++; }
    }
    assert.ok(any > 0 && out === 0, `${style}: ${any} turning ticks, ${out} outside a thrust`);
  }
});
// The climb (util/climb.js; sim/animals.js perchFrog, belly to the pane or a piece's side): advance and yaw come only out of a pulse of the limbs, the frog is
// drawn on its swimming body posed by the same phases, the muscles read them (tests/climb.test.mjs has the rest).
test('a climbing frog moves and turns only while a pulse of its limbs plays', () => {
  const st = climbState(rnd); let moved = 0;
  for (let i = 0; i < 4000; i++) {
    const wasIn = st.t >= 0, p0 = st.pulses, m = climbStep(st, { go: i % 700 < 500 ? 1 : 0, steer: Math.sin(i / 90), urgency: rnd(), rnd }, dt);
    if (m.adv || m.dyaw) { moved++; assert.ok(wasIn || st.pulses > p0, 'moved with no pulse playing'); }
  }
  assert.ok(moved > 100);
});
// Every other climb: a stem, the background, a tilted leaf, a bank, over an edge, up and down (26 Dec 2026, sim/climbroute.js: until then the sim carried the frog along its
// points and wrote its heading). The sim only lays the line; what moves and turns the body on it is the limbs' own drive. (tests/climbroute.test.mjs has the line itself.)
test('a frog climbing a stem, the background or bare ground moves and turns by its limbs', async () => {
  const { dressRoute, mountArc, routeLength, routeStep, routeTurn, HOLD_MAX } = await import('../src/sim/climbroute.js');
  const V = (x, y, z) => ({ x, y, z }), UP = V(0, 1, 0), g = (x, z, y = 0) => Object.assign(V(x, y, z), { n: UP, ground: true }), t = 0.35, tilt = V(Math.cos(t), Math.sin(t), 0);
  const out = V(1, 0, 0), ways = {
    stem: [g(6, 0), ...mountArc(V(0.3, 0, 0), out, 2.5, V), V(0.3, 9, 0), Object.assign(V(-3, 10.5, 1), { n: UP })],
    // the background leans back: up it means toward -x too
    background: [g(6, 1), ...mountArc(V(0, 0, 0), out, 2.5, V), ...[4, 8, 12].map((y) => Object.assign(V(-Math.tan(t) * (y - 2), y, 1), { n: tilt }))],
    // bare ground, over a hummock and round a corner
    ground: [g(6, 0), g(3, 1, 0.8), g(0, 3, 1.4), g(-3, 3, 0.6), g(-4, 0)],
  };
  for (const [name, pts] of Object.entries(ways)) for (const gait of ['crawl', 'pulse']) {
    const path = dressRoute(pts, out, V), cum = routeLength(path), body = { pos: V(6, 0, name === 'background' ? 1 : 0), yaw: 2.4 }, cl = climbState(rnd, gait), R = { path, cum, s: 0, dir: 1 };
    let given = 0, gone = 0, turned = 0, idle = 0;
    for (const dir of [1, -1]) {
      R.dir = dir; let left = Infinity;
      for (let k = 0; k < 3600 && left > 0.12; k++) {
        const p0 = { ...body.pos }, y0 = body.yaw, r = routeStep(body, R, cl, { bodyLen: 4, rnd }, 1 / 30); left = r.left;
        const d = Math.hypot(body.pos.x - p0.x, body.pos.y - p0.y, body.pos.z - p0.z);
        if (!r.act) { idle++; assert.equal(d, 0, `${name} ${gait}: moved with its limbs still`); assert.equal(body.yaw, y0, `${name} ${gait}: turned with its limbs still`); }
        assert.ok(d <= r.adv * 1.02 + HOLD_MAX / 30 + 1e-9, `${name} ${gait}: went ${d}, its limbs gave ${r.adv}`);
        given += r.adv; gone += d; if (body.yaw !== y0) turned++;
      }
      assert.ok(left <= 0.12, `${name} ${gait} ${dir > 0 ? 'out' : 'back'}: ${left.toFixed(1)} cm short`);
    }
    assert.ok(given > 0.9 * 2 * cum[cum.length - 1] - 2, `${name} ${gait}: its limbs gave ${given.toFixed(1)} cm for a way of ${(2 * cum[cum.length - 1]).toFixed(1)} there and back`);
    assert.ok(turned > 0); if (gait === 'pulse') assert.ok(idle > 20, 'it holds between pulses');
    // and turning on the spot, up on its perch
    const y1 = body.yaw, c2 = climbState(rnd, gait);
    for (let k = 0; k < 600; k++) { const y0 = body.yaw, was = c2.act; routeTurn(body, y1 + 1.2, c2, { bodyLen: 4, rnd }, 1 / 30); if (body.yaw !== y0) assert.ok(c2.act || was, `${name} ${gait}: turned on the spot with its limbs still`); }
    assert.ok(Math.abs(body.yaw - y1 - 1.2) < 0.2, `${name} ${gait}: did not turn round (${(body.yaw - y1).toFixed(2)})`);
  }
  // the sim has no other way to move or turn a climbing frog: perchFrog writes a heading only out of a gait or a stroke (dyaw), or to carry it over to the next surface's frame
  const fs = await import('node:fs'), src = fs.readFileSync('src/sim/animals.js', 'utf8'), i = src.indexOf('\n  perchFrog(a, sp, dt) {'), body = src.slice(i, src.indexOf('\n  }\n', i));
  assert.ok(i > 0 && /routeStep\(/.test(body) && /routeTurn\(/.test(body));
  for (const line of body.split('\n')) for (const m of line.matchAll(/a\.yaw\s*(?:\+|-)?=(?!=)\s*([^;]+);/g)) assert.match(m[1], /dyaw|carryYaw/, `perchFrog writes a heading of its own: ${m[0]}`);
  assert.doesNotMatch(body, /angLerp\(|a\.pitch\s*(?:\+|-)=/);
});

// The muscles behind every movement (docs/MUSCLES.md; the arms and the flank wall since 26 Dec 2026): whatever moves a frog's body, some of its hind limb's, its arms' and
// its trunk's muscles are at work while it does, on every body that is drawn doing it, and at rest none is above a low tone.
// The one frog whose sitting body has no skeleton, the red-eyed tree frog, must not move in it: on the ground it walks and turns by its crawl, on its climbing body.
test('the red-eyed tree frog turns on the ground by its limbs', async () => {
  const { routeTurn } = await import('../src/sim/climbroute.js'), fs = await import('node:fs'), src = fs.readFileSync('src/sim/animals.js', 'utf8');
  const man = JSON.parse(fs.readFileSync('public/assets/creatures/manifest.json', 'utf8')), bare = Object.keys(man).filter((k) => /oad|frog|redeye|auratus|bumblebee|leucomelas|strawberry|harlequin/.test(k) && !k.endsWith('.sleep') && !man[k].skeleton);
  assert.deepEqual(bare, ['redeye'], 'another frog has a body without a skeleton: it needs one, or limbTurner (sim/animals.js)');
  const redeye = src.slice(src.indexOf('\n  redeye: {'), src.indexOf('\n  },', src.indexOf('\n  redeye: {'))); assert.match(redeye, /perch: true, crawlSet: 'redeye'/);
  assert.match(src, /limbTurner\(a, sp\) \{ return !!sp\.crawlSet && !a\.perch && !a\.swimming && !a\.hop; \}/);
  const turn = src.slice(src.indexOf("      case 'turn': {"), src.indexOf("      case 'crouch': {")); assert.match(turn, /this\.limbTurn\(/); assert.match(turn, /if \(!limb\) this\.turnTo\(/);
  for (const [ang, urgency, most] of [[2.8, 0.4, 5], [-2.8, 1, 3], [0.4, 0.4, 3]]) {
    const b = { yaw: 0 }, cl = climbState(rnd, 'crawl', 'redeye'); let t = 0, done = false;
    while (!done && t < 20) { const y0 = b.yaw, was = cl.act; done = routeTurn(b, ang, cl, { bodyLen: 4, urgency, rnd }, 1 / 60); t += 1 / 60; if (b.yaw !== y0) assert.ok(cl.act || was, 'turned with its limbs still'); }
    assert.ok(done && Math.abs(b.yaw - ang) < 0.031 && t < most, `${ang} rad took ${t.toFixed(1)} s`);
  }
});

test('every moving frog has its muscles active', async () => {
  const fs = await import('node:fs');
  const { skeletonRig, poseStroke, poseBones, ROW_FLOATS } = await import('../src/render/creatures/skeleton.js');
  const { bellyTexel, bellyChannel } = await import('../src/render/creatures/muscles.js');
  const { climbPose } = await import('../src/util/climb.js'), { leapPose, swimPose, STROKE } = await import('../src/util/gait.js'), { hopPlan, hopFrame, svlOf } = await import('../src/util/hop.js');
  const man = JSON.parse(fs.readFileSync('public/assets/creatures/manifest.json', 'utf8')), row = new Float32Array(ROW_FLOATS), HARD = 0.15;       // (well above the tone of 0.05)
  // (which frogs live in one body, read from the species' text: animals.js imports three)
  const text = fs.readFileSync('src/sim/animals.js', 'utf8'), ONE_BODY = new Set([...text.matchAll(/\n  (\w+): \{\n((?:    .*\n)+?)  \},/g)].filter((x) => /^ {4}oneBody: true/m.test(x[2])).map((x) => x[1]));
  assert.deepEqual([...ONE_BODY].sort(), ['commonfrog', 'harlequin']);
  const group = (d) => (d.fore ? 'arms' : d.trunk ? 'trunk' : 'legs');
  let bodies = 0;
  for (const [id, m] of Object.entries(man)) {
    if (!m.skeleton || (m.skeleton.plan ?? 'anuran') !== 'anuran' || id.endsWith('.sleep')) continue;
    const rig = skeletonRig(m.skeleton, { legLift: 0.3, legStride: 0.35, limb: 1, muscles: true }); bodies++;
    assert.ok(rig.belly && ['DEL', 'PECT', 'TRB', 'FDC', 'OBE', 'LGD', 'PL'].every((k) => rig.belly.items.filter((it) => it.mu.id === k).length === 2), `${id}: a muscle is missing`);
    // the hardest-working muscle of each group in the pose just drawn, and how far the bellies swell from rest
    const now = () => { const o = { legs: 0, arms: 0, trunk: 0 }; for (const it of rig.belly.items) { const k = group(it.mu.def); o[k] = Math.max(o[k], it.a); } return o; };
    const bellies = () => rig.belly.items.map((it) => row[bellyTexel(it.slot) * 4 + bellyChannel(it.slot)]);
    const draw = (st) => { if (rig.stroke) poseStroke(rig, st, row); else poseBones(rig, st, row); return now(); };
    // at rest, and the bellies' shape there (the flank wall is held drawn in through a walk, it does not beat with the steps: so shapes are compared with rest)
    draw(rig.stroke ? { legA: new Float32Array(18), armA: new Float32Array(12) } : { phase: 0, tau: 0, hop: 0, calm: 1, pose: 0 }); const atRest = bellies();
    const over = (what, frames) => {                       // over the frames that move the body: every group works in some of them, and something works in every one
      const top = { legs: 0, arms: 0, trunk: 0 }; let n = 0, lo = atRest, hi = [...atRest];
      for (const [st, moves] of frames) {
        const o = draw(st), b = bellies(); lo = lo.map((v, i) => Math.min(v, b[i])); hi = hi.map((v, i) => Math.max(v, b[i]));
        if (!moves) continue;
        n++; for (const k in top) top[k] = Math.max(top[k], o[k]);
        assert.ok(Math.max(o.legs, o.arms) > HARD, `${id} ${what}: the body moves with its limbs' muscles at rest (${JSON.stringify(o)})`);
      }
      assert.ok(n > 3, `${id} ${what}: ${n} moving frames`);
      for (const k in top) assert.ok(top[k] > HARD, `${id} ${what}: the ${k} never work (${top[k].toFixed(2)})`);
      // (a belly that is not wired reads 0; the least of those that are is the toad's calf in its walk, 0.014 of its thickness)
      for (const k of ['PL', 'DEL', 'PECT', 'TRB', 'OBE']) assert.ok(rig.belly.items.some((it, i) => it.mu.id === k && hi[i] - lo[i] > 0.01), `${id} ${what}: ${k} keeps the shape it has at rest`);
    };
    if (rig.stroke) {
      const oneBody = ONE_BODY.has(id.replace('.swim', '').split(':')[0]);
      const st = swimState(rnd), frames = [];
      for (let k = 0; k < 120; k++) { swimStep(st, prof, { urgency: 0.7, rnd }, 0.03); frames.push([swimPose(st, prof, { level: 0, t: k * 0.03 }).stroke, st.act && st.phase - Math.floor(st.phase) < STROKE.thrust]); }
      over('swimming', frames.map(([s, mv]) => [{ ...s }, mv]));
      for (const gait of ['pulse', 'crawl']) {
        const cl = climbState(rnd, gait), F = [];
        for (let k = 0; k < 160; k++) { const mv = climbStep(cl, { go: 1, steer: Math.sin(k / 25), urgency: 0.6, bodyLen: 4, rnd }, 0.03), pz = climbPose(cl, {}); F.push([{ ...pz, legA: pz.legA.slice(), armA: pz.armA.slice(), trunk: Float32Array.from(pz.trunk), move: { ...pz.move } }, mv.adv > 1e-4 || Math.abs(mv.dyaw) > 1e-4]); }
        over(`climbing (${gait})`, F);
      }
      const hip = (s) => m.skeleton.bones.find((b) => b.name === 'thigh' + s).head, pv = [0, 1, 2].map((i) => (hip('L')[i] + hip('R')[i]) / 2), hop = { d: 3, rise: 0 }; hop.plan = hopPlan(hop, svlOf(1.4, 1), [0.3, 0.6]);
      over('hopping', Array.from({ length: 21 }, (_, i) => { const fr = hopFrame(i / 20, hop, 1.4, 1, pv), s = leapPose(hop.plan, fr.at); s.frames = { f0: hopFrame(0, hop, 1.4, 1, pv), ft: fr }; return [s, true]; }));
      if (oneBody) {                                       // (a one-body frog on land: its legs are in the pose itself, and until 26 Dec 2026 it sat with the leap's folding muscles half on)
        const legA = leapPose(hop.plan, hopFrame(0, hop, 1.4, 1, pv).at).legA, armA = new Float32Array(12), foot = (u) => ({ u, T: [0, 0, 0], D: [0, 0, 1] });
        const rest = draw({ legA, armA }); assert.ok(Math.max(rest.legs, rest.trunk) <= 0.06 && rest.arms <= 0.15, `${id} sitting: ${JSON.stringify(rest)}`);
        const { motionOf } = await import('../src/render/creatures/muscles.js'), { excitation, ANURAN_MUSCLES } = await import('../src/content/anuranmuscles.js');
        const step = motionOf({ legA, feet: { 'h-1': foot(0.5), h1: foot(0), 'f-1': foot(0), f1: foot(0.5) } }, true, 'L'), D = (k) => ANURAN_MUSCLES.find((d) => d.id === k);
        assert.equal(step.mode, 'step'); assert.ok(excitation(D('ILI'), step) > 0.4 && excitation(D('TRB'), step) > 0.3, `${id}: stepping, the swinging leg folds and the planted arm props`);
      }
    } else {
      over('walking', Array.from({ length: 24 }, (_, i) => [{ phase: (i / 24) * 2 * Math.PI, tau: 0, hop: 0, calm: 0, pose: 0 }, true]));
      const rest = draw({ phase: 0, tau: 0, hop: 0, calm: 1, pose: 0 }); assert.ok(Math.max(rest.legs, rest.trunk) <= 0.06 && rest.arms <= 0.15, `${id} sitting: ${JSON.stringify(rest)}`);
    }
  }
  assert.ok(bodies >= 20, `only ${bodies} bodies`);
});

// A one-body frog's yaw comes with its feet stepping (9 Oct 2026: util/steps.js, sim/animals.js oneBodySteps, drawn through render/creatures/skeleton.js stepDirs): a body turned
// on the spot over planted feet carries each foot's home away from it, so the feet lift and land again round the turn, one diagonal pair at a time; a body that does not turn
// moves no foot. (tests/steps.test.mjs has the stepper alone and the legs solved to it.)
test('a one-body frog turns on land with its legs', async () => {
  const { STEP, stepperNew, stepperStep, stepTurnCap } = await import('../src/util/steps.js');
  const homes = [{ key: 'h-1', G: [-0.9, -0.2, -1.6], D: [0, -0.3, 0.9] }, { key: 'h1', G: [0.9, -0.2, -1.6], D: [0, -0.3, 0.9] }, { key: 'f-1', G: [-0.8, 0, 1.1], D: [0, -0.2, 1] }, { key: 'f1', G: [0.8, 0, 1.1], D: [0, -0.2, 1] }];
  const turn = (rate, secs) => { const S = stepperNew(homes); let yaw = 0, steps = 0, was = [0, 0, 0, 0]; for (let f = 0; f < secs * 60; f++) { yaw += rate / 60; stepperStep(S, { pos: [0, 0, 0], q: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)], sc: 1 }, 1 / 60, STEP, 2.73); S.feet.forEach((ft, k) => { if (ft.to && !was[k]) steps++; was[k] = ft.to ? 1 : 0; }); } return { steps, yaw }; };
  const half = turn(stepTurnCap(2.73), Math.PI / stepTurnCap(2.73));        // (a half turn at the fastest yaw its feet can follow)
  assert.ok(half.steps >= 8, `a half turn took ${half.steps} steps`);
  assert.equal(turn(0, 1).steps, 0, 'a body that does not turn moves no foot');
});

// The common frog's strike lunge (util/frogstrike.js lungePose, 7 Oct 2026): its root motion (the body tipped down about the vent and slid forward) comes with
// the hind legs opening over feet that stay planted (poseStroke's planted-leg solver, as in a hop's launch), and with no strike playing the body is the stance.
test('the strike lunge: the body moves over planted hind feet, and only while the strike plays', async () => {
  const fs = await import('node:fs');
  const { skeletonRig, poseStroke, ROW_FLOATS } = await import('../src/render/creatures/skeleton.js');
  const { lungePose, FROG_LUNGE } = await import('../src/util/frogstrike.js');
  const { HIND, FORE } = await import('../src/util/gait.js');
  const man = JSON.parse(fs.readFileSync('public/assets/creatures/manifest.json', 'utf8'))['commonfrog.swim'];
  const sit = { pitchDeg: 22, offsetCm: [0, 1.123, 0.237], pivotCm: [0, 1.076, -3.901], legKey: 'crouch', armDeg: [0, 0], armA: [83, -177, -170, -36, -77, -17, 74, -167, -171, -43, -68, -24], roll: [-46, -7, -14, 0, 0, 0], legA: [154, -22, 156, 127, -19, 10, -40, -19, -30] };   // (SPECIES.commonfrog.sit: checked against it below)
  const src = fs.readFileSync('src/sim/animals.js', 'utf8');
  assert.ok(src.includes("sit: { pitchDeg: 22, offsetCm: [0, 1.123, 0.237], pivotCm: [0, 1.076, -3.901], legKey: 'crouch', armDeg: [0, 0], armA: [83, -177, -170, -36, -77, -17, 74, -167, -171, -43, -68, -24], roll: [-46, -7, -14, 0, 0, 0], legA: [154, -22, 156, 127, -19, 10, -40, -19, -30]"), 'this test\'s stance is the species\'');
  const rig = skeletonRig(man.skeleton, {}), out = new Float32Array(ROW_FLOATS), N = rig.byName;
  const toes = (dip, slide, t) => { const st = lungePose(sit, t, dip, slide, HIND, FORE, {}); poseStroke(rig, st, out); const R = st.root, c = Math.cos(R.pitch), s = Math.sin(R.pitch);
    return { R, P: ['toesL', 'toesR'].map((k) => { const b = N[k], m = b * 12, p = rig.tail[b], x = out[m] * p[0] + out[m + 1] * p[1] + out[m + 2] * p[2] + out[m + 3], y = out[m + 4] * p[0] + out[m + 5] * p[1] + out[m + 6] * p[2] + out[m + 7], z = out[m + 8] * p[0] + out[m + 9] * p[1] + out[m + 10] * p[2] + out[m + 11];
      return [x + R.off[0], c * y - s * z + R.off[1], s * y + c * z + R.off[2]]; }) }; };
  const rest = toes(0, 0, 0);
  for (const [dip, slide] of [[0, 0.5], [10, 1.0], [20, 1.4], [FROG_LUNGE.maxDipDeg, FROG_LUNGE.maxSlideCm]]) {
    let moved = 0;
    for (let t = 0; t <= 1.0001; t += 0.02) {
      const { R, P } = toes(dip, slide, t);
      const slip = Math.max(...P.map((p, k) => Math.hypot(p[0] - rest.P[k][0], p[2] - rest.P[k][2])));
      assert.ok(slip < 0.3, `dip ${dip} slide ${slide} t ${t.toFixed(2)}: the toes slid ${slip.toFixed(2)} cm`);
      moved = Math.max(moved, Math.abs(R.off[2] - rest.R.off[2]) + Math.abs(R.pitch - rest.R.pitch));
    }
    if (dip || slide) assert.ok(moved > 0.1, 'the lunge moved the body');
  }
  // no strike playing (strikeT 0, or past the gulp): the stance itself, whatever the lunge was fitted to
  for (const t of [0, 0.9, 1]) { const a = toes(30, 1.2, t).R; assert.ok(Math.abs(a.pitch - rest.R.pitch) < 1e-6 && Math.abs(a.off[2] - rest.R.off[2]) < 1e-6 && Math.abs(a.off[1] - rest.R.off[1]) < 1e-6, `t ${t}`); }
});
