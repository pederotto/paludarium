// Do the fish in a running tank breathe, eat, yawn and flare with their heads? Test Lab, a mixed tank at real time: every frame each head (a.head, util/fishhead.js) is read;
// after a third of the time flakes are fed. Reports per species: breaths a minute, how far the mouth opens in a breath, bites (and how wide open the mouth was in the
// frame the flake went in: it should be near its widest), yawns, coughs, share of the time a betta flared. Then a picture of one fish a species, its mouth caught open.
//   [N=betta:3,cory:4] SECS=24 SHOTS=neon,betta node tools/shot.mjs --only=desktop --url=http://localhost:<port>/lab.html --steps=tools/steps/fish-breath.mjs --wait=2500
export default async (page, shot, name) => {
  if (name !== 'desktop') return;
  await page.waitForFunction(() => window.lab?.L.ready.value, null, { timeout: 90000 });
  const secs = +(process.env.SECS ?? 24), N = process.env.N ? Object.fromEntries(process.env.N.split(',').map((t) => t.split(':')).map(([a, b]) => [a, +b])) : { neon: 8, betta: 2, guppy: 3, cory: 3, zacco: 2, bedotia: 2 }, animals = []; let k = 0;
  for (const [sp, n] of Object.entries(N)) for (let i = 0; i < n; i++, k++) animals.push({ sp, x: -16 + (k % 8) * 4.6, z: -8 + Math.floor(k / 8) * 6, yaw: 0, drive: null });
  const res = await page.evaluate(async ({ spec, secs, N }) => {
    const lab = window.lab; await lab.apply(spec); lab.rate(1); lab.pause(false);
    const A = lab.game.world.animals, w0 = performance.now(); for (const a of A.all) a.hunger = Math.max(a.hunger ?? 0, 0.6);      // (hungry, or a slow eater such as a corydoras waits for days)
   
    while (Object.entries(N).some(([sp, n]) => A.all.filter((a) => a.sp === sp && !a.dead).length < n) && performance.now() - w0 < 30000) await new Promise((r) => setTimeout(r, 200));
    await new Promise((r) => { let ok = 0, last = performance.now(); const f = () => { const t = performance.now(); ok = t - last < 60 ? ok + 1 : 0; last = t; if (ok > 90 || t - w0 > 50000) r(); else requestAnimationFrame(f); }; f(); });      // (the models and shaders come in first: seconds without a frame)
    const S = {}, last = new Map(), t0 = performance.now(); let frames = 0, fed = false;
    await new Promise((done) => { const f = () => {
      const t = (performance.now() - t0) / 1000; frames++; if (!fed && t > secs / 3) { fed = true; for (const a of A.all) a.hunger = 1; for (let i = 0; i < 3; i++) A.feed('flake'); }
      for (const a of A.all) { const h = a.head; if (!(a.sp in N) || a.dead || !h) continue;
        const o = (S[a.sp] ??= { breath: 0, time: 0, gape: 0, bites: 0, eaten: 0, atEat: [], yawns: 0, coughs: 0, flare: 0, n: 0, bad: 0 }), p = last.get(a);
        o.n++; if (h.flare > 0.5) o.flare++; if (![h.gape, h.oper, h.hyoid, h.prot].every((v) => v >= 0 && v <= 1.0001)) o.bad++;
        if (p) { o.breath += h.ph - p.ph; o.time += t - p.t; if (!h.act) o.gape = Math.max(o.gape, h.gape); if (h.act && h.act !== p.act) o[{ bite: 'bites', yawn: 'yawns', cough: 'coughs' }[h.act] ?? 'chew'] = (o[{ bite: 'bites', yawn: 'yawns', cough: 'coughs' }[h.act] ?? 'chew'] ?? 0) + 1; if ((a.ate ?? 0) > p.ate) { o.eaten++; o.atEat.push(+Math.max(h.gape, p.gape).toFixed(2)); } }
        last.set(a, { ph: h.ph, t, act: h.act, gape: h.gape, ate: a.ate ?? 0 }); }
      if (t < secs) requestAnimationFrame(f); else done(); }; requestAnimationFrame(f); });
    const out = {}; for (const [sp, o] of Object.entries(S)) out[sp] = { breathsPerMin: +(60 * o.breath / o.time).toFixed(0), breathGape: +o.gape.toFixed(2), eaten: o.eaten, bites: o.bites, chews: o.chew ?? 0, gapeAtFood: o.atEat, yawns: o.yawns, coughs: o.coughs, flaring: +(o.flare / o.n).toFixed(2), outOfRange: o.bad };
    return { fps: +(frames / secs).toFixed(0), out };
  }, { spec: { v: 1, tank: 'standard', ground: 'flat', depth: 18, obstacles: [], dots: [], rate: 1, animals }, secs, N });
  console.log('FISHBREATH ' + JSON.stringify(res));
  await page.addStyleTag({ content: 'body > *:not(:has(canvas)){visibility:hidden!important}' });
  for (const id of (process.env.SHOTS ?? 'neon,betta').split(',').filter(Boolean)) {
    const ok = await page.evaluate(async (id) => {
      const g = window.lab.game, a = g.world.animals.all.find((b) => b.sp === id && !b.dead); if (!a?.head) return false;
      const L = g.world.animals.fishLen(a, window.lab.SPECIES[id]); g.rig?.stopOrbit?.(); if (g.rig) g.rig.moved = true;
      const look = () => { const p = a.pos, y = a.yaw ?? 0, nx = p.x + Math.sin(y) * L * 0.3, nz = p.z + Math.cos(y) * L * 0.3; g.controls.setLookAt(nx + Math.cos(y) * L * 1.1 + Math.sin(y) * L * 0.8, p.y + L * 0.1, nz - Math.sin(y) * L * 1.1 + Math.cos(y) * L * 0.8, nx, p.y, nz, false); };
      a.head.act = 'yawn'; a.head.t = 0; a.head.dur = 1.3; const t0 = performance.now();
      await new Promise((r) => { const f = () => { look(); if (a.head.t > 0.45 * a.head.dur || performance.now() - t0 > 3000) { window.lab.pause(true); r(); } else requestAnimationFrame(f); }; f(); }); look(); return true;
    }, id);
    await page.waitForTimeout(500); if (ok) await shot(`head-${id}`); await page.evaluate(() => window.lab.pause(false));
  }
};
