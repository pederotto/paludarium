// The fish of finished tanks: each preset of PRESETS built from its seed and run by hand for SECS animal seconds by day. For each kind of fish: speed in body lengths a second, share of the time it hangs
// still without resting, longest such stretch, how often the safety net moved an animal, and any body inside a rock.
//   PRESETS=blackwater,matano SECS=120 [SEED=5] node tools/steps/set-fish.mjs http://localhost:4173/ [old=http://localhost:4174/]
import { chromium } from 'playwright';
const sites = process.argv.slice(2).map((a) => (a.includes('=') ? a.split(/=(.*)/s) : ['new', a])), list = (process.env.PRESETS ?? 'blackwater,matano').split(','), secs = +(process.env.SECS ?? 120);
const q = process.env, browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
for (const id of list) for (const [name, url] of sites) {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
  await page.goto(url); await page.waitForFunction(() => document.getElementById('loading')?.classList.contains('gone'), null, { timeout: 60000, polling: 50 });
  const r = await page.evaluate(async ({ id, secs, seed }) => {
    await window.__ctx.start.preset(id, seed); const g = window.game, W = g.world, A = W.animals, dt = 1 / 60;
    g.paused = true; W.env.lights = 'on'; const o = {}, st = new Map(), s0 = { ...A.stuckStats };
    const fish = A.all.filter((a) => a.fm !== undefined || a.fg).filter((a) => !a.dead), len = (a) => { const b = A.bodyBox(a, window.__SP?.[a.sp] ?? { size: 3 }); return A.fishLen ? 0 : b.z1 - b.z0; };
    const log = [], rel = A.relocate; A.relocate = function (a, ...r) { const from = a.pos.clone(), v = rel.call(this, a, ...r); log.push(`${a.sp}${a.id} ${from.x.toFixed(0)},${from.y.toFixed(1)},${from.z.toFixed(0)}>${a.pos.x.toFixed(0)},${a.pos.y.toFixed(1)},${a.pos.z.toFixed(0)} fl ${W.terrain.heightAt(from.x, from.z).toFixed(1)} top ${A.waterTop(from.x, from.z).toFixed(1)}`); return v; };
    const t0 = performance.now(); let inside = 0, n = 0;
    for (let i = 0; i < secs * 60; i++) { A._rt = null; A.move(dt); if (i % 6) continue;
      for (const a of fish) { const q = (o[a.sp] ??= { fish: new Set(), n: 0, u: 0, still: 0, longest: 0 }), u = a.vel.length(); q.fish.add(a); q.n++; q.u += u; n++;
        if (A.occ?.count && A.occ.solidAt(a.pos.x, a.pos.y, a.pos.z)) inside++;
        if (u < 0.15 && !a.rest?.resting && !a.nib) { q.still++; const s = (st.get(a) ?? 0) + 0.1; st.set(a, s); q.longest = Math.max(q.longest, s); } else st.set(a, 0); } }
    return { ms: +((performance.now() - t0) / (secs * 60)).toFixed(2), by: Object.fromEntries(Object.entries(o).map(([k, q]) => [k, `${q.fish.size}: ${(q.u / q.n).toFixed(1)} cm/s, still ${(100 * q.still / q.n).toFixed(0)}%, longest ${q.longest.toFixed(0)} s`])), relocated: A.stuckStats.relocated - s0.relocated, unstuck: A.stuckStats.unstuck - s0.unstuck, log: log.slice(0, 40), 'inside a rock %': +(100 * inside / Math.max(1, n)).toFixed(2) };
  }, { id, secs, seed: +(q.SEED ?? 5) }).catch((e) => String(e).slice(0, 300));
  console.log('SETFISH', id, name, JSON.stringify(r)); await page.close();
}
await browser.close();
