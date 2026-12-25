// Do the fish in a tank swim as real fish do? Test Lab, a planted-depth tank with a mixed shoal at real time: for SECS s every fish's speed through the
// water, beat, sweep and glide is read each frame from what is drawn (a.fg, util/fishgait.js), then a close film strip of one fish per species.
// Targets (44 species, Di Santo et al. 2021): Strouhal number median 0.29, middle half 0.24 … 0.35, all within 0.15 … 0.82; tail sweep 0.15 … 0.21 BL
// while the tail does the work; a fish that hangs still holds its tail nearly still. "jump" = the largest step of a fish in a frame, cm.
//   SECS=20 STRIP=neon,cory node tools/shot.mjs --only=desktop --url=http://localhost:<port>/lab.html --steps=tools/steps/fish-gait.mjs --wait=2500
export default async (page, shot, name) => {
  if (name !== 'desktop') return;
  await page.waitForFunction(() => window.lab?.L.ready.value, null, { timeout: 90000 });
  const secs = +(process.env.SECS ?? 20), N = { neon: 8, guppy: 3, cory: 4, zacco: 2, bullhead: 1, loach: 2 }, animals = []; let k = 0;
  for (const [sp, n] of Object.entries(N)) for (let i = 0; i < n; i++, k++) animals.push({ sp, x: -16 + (k % 8) * 4.6, z: -8 + Math.floor(k / 8) * 6, yaw: 0, drive: null });
  const res = await page.evaluate(async ({ spec, secs, N }) => {
    const lab = window.lab; await lab.apply(spec); lab.rate(1); lab.pause(false);
    const A = lab.game.world.animals, SP = lab.SPECIES, w0 = performance.now();
    while (Object.entries(N).some(([sp, n]) => A.all.filter((a) => a.sp === sp && !a.dead).length < n) && performance.now() - w0 < 30000) await new Promise((r) => setTimeout(r, 200));
    await new Promise((r) => setTimeout(r, 4000));
    const S = {}, last = new Map(), med = (v) => { v.sort((a, b) => a - b); return v.length ? +v[v.length >> 1].toFixed(3) : null; };
    const t0 = performance.now(); let frames = 0;
    await new Promise((done) => { const f = () => {
      frames++;
      for (const a of A.all) { if (!(a.sp in N) || a.dead || !a.fg) continue;
        const o = (S[a.sp] ??= { St: [], hz: [], sweep: [], rest: [], U: [], kicks: 0, burst: 0, n: 0, jump: 0 }), L = A.fishLen(a, SP[a.sp]), u = a.vel.length(), g = a.fg, p = last.get(a);
        o.n++; o.U.push(u / L);
        if (p) o.jump = Math.max(o.jump, Math.hypot(a.pos.x - p.x, a.pos.y - p.y, a.pos.z - p.z));
        if (g.kicking) { o.kicks++; if (g.hz > 0) { o.burst++; o.hz.push(g.hz); } }
        else if (u / L > 0.6) { o.St.push(g.hz * g.sweep * L / u); o.hz.push(g.hz); o.sweep.push(g.sweep); }
        else if (u / L < 0.1) o.rest.push(g.sweep);
        last.set(a, { x: a.pos.x, y: a.pos.y, z: a.pos.z }); }
      if (performance.now() - t0 < secs * 1000) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); });
    const out = {}; for (const [sp, o] of Object.entries(S)) out[sp] = { 'BL/s': med(o.U), Hz: med(o.hz), sweep: med(o.sweep), Strouhal: med(o.St), restSweep: med(o.rest), kicking: +(o.kicks / o.n).toFixed(2), beatingOfKick: o.kicks ? +(o.burst / o.kicks).toFixed(2) : null, jump: +o.jump.toFixed(2) };
    return { fps: +(frames / secs).toFixed(0), out, teleports: lab.radar.rows().filter((x) => x.kind === 'teleport').length };
  }, { spec: { v: 1, tank: 'standard', ground: 'flat', depth: 18, obstacles: [], dots: [], rate: 1, animals }, secs, N });
  console.log('FISHGAIT ' + JSON.stringify(res, null, 1));
  await page.addStyleTag({ content: 'body > *:not(:has(canvas)){visibility:hidden!important}' });
  for (const id of (process.env.STRIP ?? 'neon').split(',')) for (let i = 0; i < +(process.env.FRAMES ?? 1); i++) {
    const ok = await page.evaluate((id) => {
      const g = window.lab.game, a = g.world.animals.all.find((b) => b.sp === id && !b.dead); if (!a) return false;
      const p = a.pos, b = g.world.animals.bodyBox(a, window.lab.SPECIES[id]), d = 5 + (b.z1 - b.z0) * 1.1;
      g.rig?.stopOrbit?.(); if (g.rig) g.rig.moved = true;
      g.controls.setLookAt(p.x + 1, p.y + d * 0.35, p.z + d, p.x, p.y, p.z, false); return true;
    }, id);
    await page.waitForTimeout(+(process.env.HOLD ?? 120));
    if (ok) await shot(`fish-${id}-${i}`);
  }
};
