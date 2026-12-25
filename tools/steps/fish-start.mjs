// Do the fish flee, and do they rest and cruise as they should? Test Lab, a mixed tank run by hand at 60 steps a second (the page's own clock is
// too slow headless): SECS s (of animal time) of quiet life first (speed in body lengths a second, share of time resting on the floor, escapes nobody caused), then a splash among
// the tetras, then the lens swooping. For every escape: how long after the scare, how far, how fast, the deepest bend, whether it left the water.
// Targets: a third of a school off within 20 ms and two thirds within 100 ms (Nadler et al. 2018); all of it inside the tank; no escape without a cause.
//   SECS=200 node tools/shot.mjs --only=desktop --url=http://localhost:<port>/lab.html --steps=tools/steps/fish-start.mjs --wait=2500
export default async (page, shot, name) => {
  if (name !== 'desktop') return;
  await page.waitForFunction(() => window.lab?.L.ready.value, null, { timeout: 90000 });
  const secs = +(process.env.SECS ?? 200), N = { neon: 10, zacco: 5, bedotia: 5, loach: 4, bullhead: 1, hillloach: 1, oto: 3, cory: 4, guppy: 3 }, animals = []; let k = 0;
  for (const [sp, n] of Object.entries(N)) for (let i = 0; i < n; i++, k++) animals.push({ sp, x: -34 + (k % 8) * 9, z: -12 + Math.floor(k / 8) * 7, yaw: 0, drive: null });
  const res = await page.evaluate(async ({ spec, secs, N }) => {
    const lab = window.lab; await lab.apply(spec); lab.rate(1);
    const A = lab.game.world.animals, SP = lab.SPECIES, E = lab.game.world.env, w0 = performance.now(), dt = 1 / 60;
    while (A.all.length < spec.animals.length && performance.now() - w0 < 30000) await new Promise((r) => setTimeout(r, 200));
    await new Promise((r) => setTimeout(r, 3000));
    lab.pause(true);
    const fish = A.all.filter((a) => a.sp in N), S = {}, med = (v) => { v.sort((p, q) => p - q); return v.length ? +v[v.length >> 1].toFixed(2) : null; };
    const run = (sec, tag, each) => { for (let i = 0; i < sec * 60; i++) { A._rt = null; A.move(dt); for (const a of fish) each(a, i * dt); } };
    const quiet = (hour) => {
      E.lights = hour > 8 && hour < 20 ? 'on' : 'off'; E.minute = hour * 60;      // (both: the resting fish go by the clock)
      for (const a of fish) a.escNext = -1;
      const o = {}; run(secs, 'quiet', (a) => { const q = (o[a.sp] ??= { u: [], rest: 0, esc: 0, n: 0 }), L = A.fishLen(a, SP[a.sp]); q.n++; q.u.push(a.vel.length() / L); if (a.rest?.resting) q.rest++;
        if (q.n % 97 === 0 && SP[a.sp].school) { const o2 = fish.filter((b) => b !== a && b.sp === a.sp); if (o2.length) { (q.nn ??= []).push(Math.min(...o2.map((b) => b.pos.distanceTo(a.pos))) / L); const near = o2.filter((b) => b.pos.distanceTo(a.pos) < Math.max(9, 2.5 * L)); if (near.length) (q.pol ??= []).push(near.reduce((t, b) => t + Math.cos(b.yaw - a.yaw), 0) / near.length); } }
        if (a.esc && a.esc !== a._cnt) { a._cnt = a.esc; q.esc++; } });
      return Object.fromEntries(Object.entries(o).map(([k, q]) => [k, { 'BL/s': med(q.u), rest: +(q.rest / q.n).toFixed(2), escapes: q.esc, ...(q.nn ? { 'neighbour BL': med(q.nn), 'same way': q.pol ? med(q.pol) : null } : {}) }]));
    };
    const st0 = () => ({ relocated: A.stuckStats.relocated, unstuck: A.stuckStats.unstuck }), log = []; if (A.relocate) { const f = A.relocate; A.relocate = function (a, ...r) { log.push(`${a.sp} ${this.t.toFixed(0)}s esc ${(this.t - (a.wary ?? -99) + 5).toFixed(0)}s ago at ${a.pos.x.toFixed(1)},${a.pos.y.toFixed(1)},${a.pos.z.toFixed(1)} ${a.doing ?? ''}`); return f.call(this, a, ...r); }; }
    const day = quiet(12), night = quiet(23), calm = st0(); E.lights = 'on';
    // the splash: in the middle of the tetras
    const scare = (cause, sec) => {
      const ev = new Map(), t0 = A.t; cause();
      run(sec, 'scare', (a) => { const L = A.fishLen(a, SP[a.sp]); let r = ev.get(a);
        if (a.esc && !r) { r = { sp: a.sp, L, t: A.t - t0, x: a.pos.x, z: a.pos.z, top: 0, bend: 0, way: 0, out: false }; ev.set(a, r); }
        if (r && a.esc) { r.top = Math.max(r.top, a.esc.u); r.bend = Math.max(r.bend, Math.abs(a.esc.c)); r.way = Math.hypot(a.pos.x - r.x, a.pos.z - r.z); }
        if (r && (a.stranded || !Number.isFinite(a.pos.x))) r.out = true; });
      const v = [...ev.values()], by = {}; for (const r of v) (by[r.sp] ??= []).push(r);
      return { fled: v.length, within20ms: v.filter((r) => r.t <= 0.02 + dt).length, within100ms: v.filter((r) => r.t <= 0.1 + dt).length, out: v.filter((r) => r.out).length,
        by: Object.fromEntries(Object.entries(by).map(([sp, r]) => [sp, { n: r.length, 'top cm/s': med(r.map((q) => q.top)), 'way BL': med(r.map((q) => q.way / q.L)), bend: med(r.map((q) => q.bend)) }])) };
    };
    const again = () => { for (const a of fish) a.escNext = -1; }, sum = (rs) => { const o = { fled: 0, within20ms: 0, within100ms: 0, out: 0, by: {} }; for (const r of rs) { for (const k of ['fled', 'within20ms', 'within100ms', 'out']) o[k] += r[k]; for (const [sp, b] of Object.entries(r.by)) (o.by[sp] ??= []).push(b); }
      for (const sp in o.by) { const b = o.by[sp], m = (k) => med(b.map((q) => q[k])); o.by[sp] = { n: b.reduce((t, q) => t + q.n, 0), 'top cm/s': m('top cm/s'), 'way BL': m('way BL'), bend: m('bend') }; } return o; };
    const mid = fish.filter((a) => a.sp === 'neon'), at = () => ({ x: mid.reduce((t, a) => t + a.pos.x, 0) / mid.length, y: mid.reduce((t, a) => t + a.pos.y, 0) / mid.length, z: mid.reduce((t, a) => t + a.pos.z, 0) / mid.length });
    const splashes = [], swoops = [], cam = A.camera.position, c0 = cam.clone();
    for (let i = 0; i < 6; i++) { again(); splashes.push(scare(() => A.scareFish(at(), 14), 3)); run(12, 'calm', () => {}); }
    // the lens at 12 cm from the middle of the shoal, coming in at 40 cm/s for a third of a second
    for (let i = 0; i < 6; i++) { again(); swoops.push(scare(() => { const p = at(); cam.set(p.x, p.y, p.z + 12); (A.camVel ??= cam.clone()).set(0, 0, -40); }, 0.35)); A.camVel.set(0, 0, 0); cam.copy(c0); run(12, 'calm', () => {}); }
    const splash = sum(splashes), swoop = sum(swoops);
    const t1 = performance.now(); run(10, 'cost', () => {}); const ms = (performance.now() - t1) / 600;
    return { day, night, splash, swoop, 'ms a step': +ms.toFixed(2), nan: fish.filter((a) => !Number.isFinite(a.pos.x + a.pos.y + a.pos.z + a.yaw)).length, 'moved by the safety net': { quiet: calm, 'with the scares': st0() }, relocations: log };
  }, { spec: { v: 1, tank: process.env.TANK ?? 'long', ground: 'flat', depth: 18, obstacles: [], dots: [], rate: 1, animals }, secs, N });
  console.log('FISHSTART ' + JSON.stringify(res));
};
