// The backbones of the fish in a living tank (sim/fishspine.js, render/creatures/fishskel.js): Test Lab, a mixed shoal stepped by hand for SECS s. How far
// the bodies bend in turns, how far a joint moves between two frames (a snap shows here), rows of the pose table taken and given back, ms a frame to pose.
//   SECS=30 node tools/shot.mjs --only=desktop --url=http://localhost:<port>/lab.html --steps=tools/steps/fish-spine.mjs --wait=2500
export default async (page, shot, name) => {
  if (name !== 'desktop') return;
  await page.waitForFunction(() => window.lab?.L.ready.value, null, { timeout: 90000 });
  const secs = +(process.env.SECS ?? 30), N = { neon: 12, zacco: 4, bedotia: 4, loach: 3, bullhead: 1, hillloach: 1, oto: 3, cory: 4, guppy: 4 }, animals = []; let k = 0;
  for (const [sp, n] of Object.entries(N)) for (let i = 0; i < n; i++, k++) animals.push({ sp, x: -34 + (k % 8) * 9, z: -12 + Math.floor(k / 8) * 7, yaw: 0, drive: null });
  const res = await page.evaluate(async ({ spec, secs, N }) => {
    const S = await import('/src/sim/fishspine.js'), G = await import('/src/util/fishgait.js');
    const lab = window.lab; await lab.apply(spec); lab.rate(1);
    const A = lab.game.world.animals, SP = lab.SPECIES, w0 = performance.now(), dt = 1 / 60;
    while (A.all.length < spec.animals.length && performance.now() - w0 < 30000) await new Promise((r) => setTimeout(r, 200));
    await new Promise((r) => setTimeout(r, 3000));
    lab.pause(true);
    const fish = A.all.filter((a) => a.sp in N), out = new Float64Array(S.NODES * 4), last = new Map(), by = {};
    let ms = 0;
    for (let i = 0; i < secs * 60; i++) {
      A._rt = null; A.move(dt);
      const t0 = performance.now();
      for (const a of fish) {
        const P = S.spinePlan(a.sp), sc = A.fishLen(a, SP[a.sp]);
        S.poseSpine(P, a.fg?.phase ?? 0, G.waveAmp(a.fg ?? { sweep: 0 }, 1), a.tb?.c ?? null, out);
        const o = by[a.sp] ??= { bend: [], step: 0, turn: 0, esc: 0 }, head = Math.atan2(out[2], out[3]), q = P.n * 4, tail = Math.atan2(out[q + 2], out[q + 3]);
        const c = a.tb ? a.tb.c.reduce((x, y) => x + y) / S.BEND_N * (P.tail - P.head) : 0;
        o.bend.push(Math.abs(c)); if (a.esc) o.esc++;
        const p = last.get(a);
        if (p && !a.esc && !p.esc) { const d = Math.hypot(out[P.N * 4] - p.x, out[P.N * 4 + 1] - p.z); if (d > o.step) { o.step = d; o.hz = a.fg?.hz; } o.turn = Math.max(o.turn, Math.abs(c)); }
        last.set(a, { x: out[P.N * 4], z: out[P.N * 4 + 1], esc: !!a.esc });
      }
      ms += performance.now() - t0;
    }
    const D = 180 / Math.PI, pc = (v, k) => +(v.sort((a, b) => a - b)[Math.floor(v.length * k)] * D).toFixed(1);
    const res = Object.fromEntries(Object.entries(by).map(([sp, o]) => [sp, { 'bend, median deg': pc(o.bend, 0.5), 'p95': pc(o.bend, 0.95), 'most (no escape)': +(o.turn * D).toFixed(0), 'tail tip, most in a frame, BL': +o.step.toFixed(3), 'at beats/s': +(o.hz ?? 0).toFixed(1) }]));
    lab.pause(false); await new Promise((r) => setTimeout(r, 1500));
    const free = []; for (let i = 0; i < 20; i++) { free.push(window.__fishRows.free); await new Promise((r) => setTimeout(r, 40)); }
    return { fish: fish.length, res, 'us a frame to pose them all (with this probe)': Math.round(ms * 1000 / (secs * 60)), 'rows free of 256, least/most': [Math.min(...free), Math.max(...free)] };
  }, { spec: { v: 1, medium: 'water', w: 90, h: 45, d: 50, seed: 1, depth: 30, objects: [], animals }, secs, N });
  console.log(JSON.stringify(res, null, 1).replace(/\n\s{4,}/g, ' '));
  await shot('spine');
};
