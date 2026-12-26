// The corners and side panes of finished tanks, by day, the same view every time (compare two builds, or two graphics paths).
//   SETS=choco,blackwater,highland [VIEWS=front,left,right,side,above,joint] [TAG=now] [OUT=test-output/corners] [QUAL=high] [EVAL="js"] node tools/steps/corner-look.mjs [http://127.0.0.1:4466/] [--webgl]
import { chromium } from 'playwright';
import fs from 'node:fs';
const url = process.argv.slice(2).find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:4466/', gl = process.argv.includes('--webgl'), q = process.env;
const sets = (q.SETS ?? 'choco,blackwater,highland').split(','), views = (q.VIEWS ?? 'front,left,right,side').split(','), tag = q.TAG ?? 'now', out = q.OUT ?? 'test-output/corners';
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } }), errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 300))); p.on('console', (m) => { if (m.type() === 'error' || /WGSL|shader|validation/i.test(m.text())) errs.push(m.text().slice(0, 300)); });
await p.goto(`${url}?quality=${q.QUAL ?? 'high'}&fixedres${gl ? '&webgl' : ''}`); await p.waitForFunction(() => document.getElementById('loading')?.classList.contains('gone'), null, { timeout: 90000, polling: 100 });
await p.addStyleTag({ content: '#ui{display:none!important}' });
for (const id of sets) {
  await p.evaluate(async ([id, ev]) => { await window.__ctx.start.preset(id, 5); const g = window.game; g.world.env.lights = 'on'; await g.settle?.(); g.rig?.stopOrbit?.(); if (ev) await (0, eval)(ev); }, [id, q.EVAL ?? '']);
  await p.waitForFunction(() => document.getElementById('loading')?.classList.contains('gone'), null, { timeout: 90000, polling: 100 });
  for (const v of views) {
    const size = await p.evaluate(async (v) => {
      const g = window.game, B = g.world.terrain.mesh.geometry.boundingBox ?? (g.world.terrain.mesh.geometry.computeBoundingBox(), g.world.terrain.mesh.geometry.boundingBox), w = B.max.x - B.min.x, d = B.max.z - B.min.z, h = g.world.wall.field.lb ?? 45;
      const H = g.world.wall.mesh.geometry.boundingBox.max.y, C = { front: [0, H * 0.62, d * 0.5 + w * 0.95, 0, H * 0.45, 0], left: [w * 0.12, H * 0.72, d * 0.5 + w * 0.22, -w * 0.5, H * 0.5, -d * 0.25], right: [-w * 0.12, H * 0.72, d * 0.5 + w * 0.22, w * 0.5, H * 0.5, -d * 0.25], side: [w * 0.95, H * 0.85, d * 0.9, 0, H * 0.4, 0], above: [w * 0.1, H * 1.9, d * 0.9, 0, H * 0.3, 0], joint: [-w * 0.3, H * 0.75, d * 0.2, -w * 0.5, H * 0.7, -d * 0.45] }[v];
      g.rig.moved = true; g.controls.setLookAt(...C, false); await new Promise((f) => setTimeout(f, 1500)); return { w, d, H, h };
    }, v);
    await p.screenshot({ path: `${out}/${tag}-${gl ? 'gl-' : ''}${id}-${v}.jpg`, type: 'jpeg', quality: 88 });
    if (v === views[0]) console.log(id, JSON.stringify(size));
  }
}
console.log('errors', errs.length, [...new Set(errs)].slice(0, 5)); await b.close();
