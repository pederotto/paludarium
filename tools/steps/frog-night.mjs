// Who is up when? Test Lab, dry ground with things to climb, three red-eyed tree frogs, three reed frogs and three dart frogs, stepped by hand for MIN animal
// minutes with the lamps on and as long with them off. For each species: share of the time on the move, on a perch and asleep there, cm travelled a minute, and calls.
// Target: the tree frogs asleep by day and on the move at night (Hyla: night-active), the dart frogs the other way round (Oophaga: day-active;
// both Rosencrans et al. 2018, doi 10.1002/cne.24531).
//   MIN=6 node tools/shot.mjs --only=desktop --url=http://localhost:<port>/lab.html --steps=tools/steps/frog-night.mjs --wait=2500
export default async (page, shot, name) => {
  if (name !== 'desktop') return;
  await page.waitForFunction(() => window.lab?.L.ready.value, null, { timeout: 90000 });
  const min = +(process.env.MIN ?? 6), N = { redeye: 3, reedfrog: 3, dartfrog: 3 }, animals = []; let k = 0;
  for (const [sp, n] of Object.entries(N)) for (let i = 0; i < n; i++, k++) animals.push({ sp, x: -24 + (k % 5) * 11, z: -4 + Math.floor(k / 5) * 9, yaw: 0, drive: null });
  const res = await page.evaluate(async ({ spec, min, N }) => {
    const lab = window.lab; await lab.apply(spec); lab.rate(1);
    const A = lab.game.world.animals, E = lab.game.world.env, w0 = performance.now(), dt = 1 / 30;
    for (const [i, kind] of ['wood', 'bamboopole', 'roots'].entries()) for (let k = 0; k < 20; k++) { if (lab.obstacles.add({ kind, size: lab.L.obSize.value, rot: 0 }, -20 + i * 20, 10)) break; await new Promise((r) => setTimeout(r, 300)); }
    while (A.all.length < spec.animals.length && performance.now() - w0 < 30000) await new Promise((r) => setTimeout(r, 200));
    await new Promise((r) => setTimeout(r, 1500)); lab.pause(true);
    const frogs = A.all.filter((a) => a.sp in N), part = (lights, hour) => {
      E.lights = lights; E.minute = hour * 60;
      const o = {}, last = new Map();
      for (const settle of [true, false]) for (let i = 0; i < (settle ? 90 : min * 60) * 30; i++) {
        for (const a of frogs) a.hunger = Math.min(a.hunger, 0.4);
        A._rt = null; A.move(dt); if (settle) continue;
        for (const a of frogs) {
          const q = (o[a.sp] ??= { n: 0, move: 0, perch: 0, asleep: 0, way: 0, calls: 0, climbs: 0 }), p = last.get(a); q.n++;
          if (a.perch?.ph === 'sit') { q.perch++; if ((a.sleepEye ?? 0) > 0.6) q.asleep++; }
          const ph = a.perch?.ph ?? null; if (ph === 'up' && a._ph0 !== 'up') q.climbs++; a._ph0 = ph;
          if (a.v?.call && !a._call0) q.calls++; a._call0 = !!a.v?.call;
          if (i % 6 === 0) { if (p) { const d = Math.hypot(a.pos.x - p.x, a.pos.y - p.y, a.pos.z - p.z); if (d > 0.04) { q.move += 6; q.way += d; } } last.set(a, { x: a.pos.x, y: a.pos.y, z: a.pos.z }); }
        }
      }
      return Object.fromEntries(Object.entries(o).map(([sp, q]) => [sp, { moving: +(q.move / q.n).toFixed(2), perched: +(q.perch / q.n).toFixed(2), asleep: +(q.asleep / q.n).toFixed(2), 'cm/min': +(q.way / min / N[sp]).toFixed(1), climbs: q.climbs, calls: q.calls }]));
    };
    return { day: part('on', 12), night: part('off', 21), relocated: A.stuckStats.relocated, unstuck: A.stuckStats.unstuck, bad: frogs.filter((a) => !Number.isFinite(a.pos.x + a.pos.y + a.pos.z)).length };
  }, { spec: { v: 1, tank: 'standard', ground: 'flat', depth: 0, obstacles: [], dots: [], rate: 1, animals }, min, N });
  console.log('FROGNIGHT ' + JSON.stringify(res));
};
