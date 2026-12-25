// A real save, there and back: a preset game is saved, the page is opened again and the save loaded, once on a full line and once with the models held back
// 1.5 s each (so the load has to wait for just what it holds). Pieces, plants and animals per kind must be the same.
//   PRESET=cascade node tools/steps/save-load.mjs [http://localhost:4173/]
import { chromium } from 'playwright';
const url = process.argv[2] ?? 'http://localhost:4173/', preset = process.env.PRESET ?? 'cascade';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 900, height: 600 } }), page = await ctx.newPage(), errors = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
const open = async () => { await page.goto(url); await page.waitForFunction(() => document.getElementById('loading')?.classList.contains('gone'), null, { timeout: 60000, polling: 50 }); };
const count = () => page.evaluate(() => { const W = window.game.world, by = (l, k) => { const o = {}; for (const x of l) o[x[k]] = (o[x[k]] ?? 0) + 1; return Object.fromEntries(Object.entries(o).sort()); };
  return { pieces: by(W.decor.pieces, 'type'), plants: by((W.plants.all ?? W.plants.list).map((p) => ({ k: typeof p.species === 'object' ? p.species.id : p.species ?? p.sp ?? p.id ?? p.kind ?? `? ${Object.keys(p).slice(0, 8)}` })), 'k'), animals: by(W.animals.all.filter((a) => !a.dead), 'sp') }; });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
await open();
await page.evaluate((id) => window.__ctx.start.preset(id, 5), preset); await page.evaluate(() => { window.game.paused = true; });
await page.evaluate(() => window.__ctx.director.save()); const was = await count(); console.log('SAVED', preset, JSON.stringify(was));
for (const held of [false, true]) {
  if (held) await page.route(/\.glb/, async (r) => { await new Promise((s) => setTimeout(s, 1500)); await r.continue().catch(() => {}); });
  await open(); const t = Date.now(); await page.evaluate(async () => { await window.__ctx.director.load(); window.game.paused = true; });
  const now = await count(), ok = ['pieces', 'plants', 'animals'].map((k) => [k, same(was[k], now[k])]);
  console.log('LOADED', held ? 'models held back' : 'full line', `${((Date.now() - t) / 1000).toFixed(1)} s`, ok.every(([, v]) => v) ? 'PASS' : `FAIL ${ok.filter(([, v]) => !v).map(([k]) => `${k} ${JSON.stringify(now[k])}`).join(' ')}`);
}
console.log('errors', errors.length, errors.slice(0, 3)); await browser.close();
