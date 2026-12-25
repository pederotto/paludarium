// The first load when the network misbehaves. CASE:
//   hang     no model ever answers: the loading screen must say so and offer Try again (it used to sit there for ever)
//   dead     every model fails at once: the same, soon
//   flaky    every model's first request fails: the game must start all the same
//   one      one model never comes (MODEL: part of its file name, default dead_tree_trunk, the driftwood): the game must start without it, and a save made with it must keep it
//   none     nothing wrong
//   CASE=hang node tools/steps/load-trouble.mjs http://localhost:<port>/       (runs its own browser; several cases: CASE=hang,flaky)
import { chromium } from 'playwright';
const url = process.argv[2] ?? 'http://localhost:4173/', cases = (process.env.CASE ?? 'dead,flaky,one').split(','), limit = +(process.env.LIMIT ?? 70000);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
for (const c of cases) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 } }), page = await ctx.newPage(), seen = new Map(), t0 = Date.now(), model = process.env.MODEL ?? 'dead_tree_trunk';
  await page.route(/assets\/models\/.*\.glb/, async (r) => {
    const n = (seen.get(r.request().url()) ?? 0) + 1; seen.set(r.request().url(), n);
    if (c === 'hang') return;                                            // never answered
    if (c === 'dead' || (c === 'flaky' && n === 1) || (c === 'one' && r.request().url().includes(model))) return r.abort();
    return r.continue();
  });
  await page.goto(url);
  const end = await page.waitForFunction(() => { const v = document.querySelector('.veil-trouble'), l = document.getElementById('loading'); return v ? 'trouble: ' + v.innerText.replace(/\n+/g, ' | ') : l?.classList.contains('gone') ? 'started' : false; }, null, { timeout: limit, polling: 200 }).then((h) => h.jsonValue()).catch(() => 'STUCK: ' + limit / 1000 + ' s and neither the game nor a word');
  const t = ((Date.now() - t0) / 1000).toFixed(1);
  const more = await page.evaluate(() => { const D = window.game?.world?.decor; return { line: document.querySelector('.veil-line')?.innerText, missing: D?.missing ? [...D.missing] : null, types: D ? Object.entries(D.parts).filter(([, p]) => !p?.length).map(([k]) => k) : null, pieces: D?.pieces.length }; });
  let kept = null;
  if (c === 'one' && end === 'started') kept = await page.evaluate(() => {
    const W = window.game.world, D = W.decor, type = [...D.missing][0]; if (!type) return 'VOID: nothing missing, MODEL matched no file asked for';
    const save = JSON.parse(JSON.stringify(W.serialize?.() ?? W.save())), o = { t: type, v: 0, p: [3, 5, 2], q: [0, 0, 0, 1], s: [1, 1, 1] };
    save.pieces.push(o); W.load(save); const back = JSON.parse(JSON.stringify(W.serialize?.() ?? W.save()));
    return { type, shown: D.pieces.some((p) => p.type === type), stillInSave: back.pieces.filter((p) => p.t === type).length };
  });
  await page.screenshot({ path: `test-output/load-${c}.png` });
  console.log(`LOAD ${c}: ${end} after ${t} s; asked ${[...seen.values()].reduce((a, b) => a + b, 0)} times for ${seen.size} models`, JSON.stringify({ ...more, kept }));
  await ctx.close();
}
await browser.close();
