// A preset started the moment the title is up waits only for the models its recipe names (Game.need). Is it the tank it would have been with every model there? Builds each
// preset of PRESETS (default: one per hardscape recipe) twice in a fresh page: at once, then again after everything has loaded; same pieces and same plants, or FAIL.
//   node tools/steps/early-start.mjs http://localhost:4173/
import { chromium } from 'playwright';
const url = process.argv[2] ?? 'http://localhost:4173/', list = (process.env.PRESETS ?? '').split(',').filter(Boolean);
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
let bad = 0;
for (const id of list) {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } }), errs = []; page.on('pageerror', (e) => errs.push(e.message));
  // the files its recipe does not name are held back until the first tank stands (on a fast line they would all be there by then, and nothing would be tested)
  let open; const gate = new Promise((r) => { open = r; }); let held = 0;
  await page.exposeFunction('openGate', () => open());
  await page.route(/models\/(mesa|redcliff|pillar|arch_|logpile)/, async (r) => { held++; await gate; await r.continue().catch(() => {}); });
  if (!/highland/.test(id)) await page.route(/models\/limestone/, async (r) => { held++; await gate; await r.continue().catch(() => {}); });
  await page.goto(url); await page.waitForFunction(() => document.getElementById('loading')?.classList.contains('gone'), null, { timeout: 60000, polling: 50 });
  const r = await page.evaluate(async (id) => {
    const g = window.game, sum = (W) => { const o = W.serialize?.() ?? W.save(); return { pieces: o.pieces.map((p) => [p.t, p.v, ...(p.p ?? []), ...(p.s ?? [])].join()).join(';'), n: o.pieces.length, plants: o.plants.map((p) => [p.id, p.v, ...p.pos.map((v) => v.toFixed(1))].join()).join(';'), np: o.plants.length, types: [...new Set(o.pieces.map((p) => p.t))] }; };
    const here = () => Object.entries(g.world.decor.parts).filter(([, p]) => p?.length).length;
    await window.__ctx.start.preset(id, 7); const h0 = here(), a = sum(g.world), tier = g.tankId; await window.openGate();
    await Promise.all([g.world.decor.preloadMore(), g.world.plants.preloadMore()]); const h1 = here();
    await window.__ctx.start.preset(id, 7); const b = sum(g.world);
    return { id, tier, 'types here early/later': `${h0}/${h1}`, pieces: `${a.n}/${b.n}`, plants: `${a.np}/${b.np}`, samePieces: a.pieces === b.pieces, samePlants: a.plants === b.plants, types: a.types.join(' '), errs: window.__errs.filter((e) => /uncaught|error/.test(e)).slice(0, 2) };
  }, id).catch((e) => ({ id, error: String(e).slice(0, 300) }));
  r.held = held; const [h0, h1] = (r['types here early/later'] ?? '0/0').split('/').map(Number); if (!(h0 < h1)) { r.void = 'everything was there: nothing tested'; bad++; }
  if (!r.samePieces || !r.samePlants) bad++;
  console.log(JSON.stringify(r)); await page.close();
}
console.log(bad ? `FAIL ${bad}` : 'PASS'); await browser.close();
