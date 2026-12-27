// Fish as the player sees them: a finished set, the fish of IDS put one by one in open water a hand's breadth behind the front glass, side on, the
// simulation held still, the interface off. In the tank's own light, water and reflections, which the bench does not have.
//   IDS=neon,zacco [PRESET=blackwater] [DIST=3.2 body lengths] [YAW=0] [HEAD=0.6: the head alone, from so many lengths] [POSE=gape,covers,floor,lip[,flare] each 0 … 1; several split by /] [TAG=look] [LIGHTS=on|off|auto] node tools/steps/fish-look.mjs http://127.0.0.1:4466/ [--webgl]
import { chromium } from 'playwright';
import fs from 'node:fs';
const url = process.argv.slice(2).find((a) => a.startsWith('http')), gl = process.argv.includes('--webgl'), q = process.env, ids = (q.IDS ?? 'neon,zacco').split(','), tag = q.TAG ?? 'look';
fs.mkdirSync('test-output/fish', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: gl ? ['--use-angle=metal', '--ignore-gpu-blocklist', '--disable-features=WebGPU'] : ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1000, height: 560 } }); page.on('pageerror', (e) => console.log('pageerror', String(e).slice(0, 200))); page.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) console.log('error', m.text().slice(0, 300)); });
await page.goto(url + (gl ? '?webgl' : '')); await page.waitForFunction(() => document.getElementById('loading')?.classList.contains('gone'), null, { timeout: 60000, polling: 50 });
await page.addStyleTag({ content: '#ui,#toasts,.veil,.toast{display:none!important}' });
console.log(await page.evaluate(async ({ preset, ids, lights }) => {
  await window.__ctx.start.preset(preset, 5); const g = window.game, W = g.world, A = W.animals;
  W.env.lights = lights; if (g.gfx?.setQuality) g.gfx.setQuality('high'); await g.settle?.(); await new Promise((r) => setTimeout(r, 1500)); g.paused = true; g.setSpeed?.(0);
  for (const id of ids) { const [sp] = id.split(':'); if (!A.by[sp].length) A.add(sp, W.center?.clone?.() ?? A.all[0].pos.clone(), {}); }
  return JSON.stringify({ backend: g.gfx.backend, level: W.env?.waterLevel ?? W.water?.level, dims: W.dims ?? W.size });
}, { preset: q.PRESET ?? 'blackwater', ids, lights: q.LIGHTS ?? 'on' }));
await page.waitForTimeout(5000);
const poses = (q.POSE ?? '0.02,0.05,0,0').split('/').map((t) => t.split(',').map(Number));
for (const [id, k] of [[ids[0], 0], [ids[0], 0], ...ids.flatMap((id) => poses.map((_, k) => [id, k]))]) {                                                            // (the first one twice: the loading veil may still be up)
  const r = await page.evaluate(async ({ id, dist, yaw, spot, head, pose }) => {
    const [sp, morph] = id.split(':'), g = window.game, W = g.world, A = W.animals, a = A.by[sp][0]; if (!a) return null;
    if (window.__last) window.__last.a.pos.copy(window.__last.p);                       // (the one before goes back to where it swam)
    window.__last = { a, p: a.pos.clone() }; a.pos.set(...spot);
    for (const o of A.all) if (o !== a && o.pos.distanceTo(a.pos) < 14 && o.fg) { o.pos.x += 25; }                                                 // (nobody else in the picture)
    const p = a.pos; g.rig.stopOrbit?.(); g.rig.moved = true; a.vel.set(0, 0, 0); a.yaw = Math.PI / 2 + yaw; a.pitch = 0;
    if (morph) a.morph = morph;
    A.fishHead = () => {};                                                                                                                        // (the pose is held: the head's own clock would write over it)
    a.head = { act: null, t: 0, dur: 1, demand: 0, chews: 0, rnd: 1, gape: pose[0], oper: pose[1], hyoid: pose[2], prot: pose[3], flare: pose[4] ?? 0, ph: 0, idle: 99 };
    const L = window.__SP?.[sp]?.size ?? ({ zacco: 12, bedotia: 9.6, bullhead: 9, loach: 7, hillloach: 6.5, betta: 5.2, cory: 4.5, pygmy: 3, tanichthys: 4.2 }[sp] ?? 3.2), d = Math.max(L * dist, 6);
    if (head) { const hx = p.x + L * 0.33 * Math.cos(yaw), hz = p.z - L * 0.33 * Math.sin(yaw); g.controls.setLookAt(hx, p.y + L * head * 0.1, hz + L * head, hx, p.y, hz, false); }      // (the head fills the picture)
    else g.controls.setLookAt(p.x, p.y + L * 0.12, p.z + d, p.x, p.y, p.z, false);
    return [p.x, p.y, p.z].map((v) => +v.toFixed(1)).join(',');
  }, { id, dist: +(q.DIST ?? 2.2), yaw: +(q.YAW ?? 0), head: +(q.HEAD ?? 0), pose: poses[k], spot: (q.SPOT ?? '-22.5,16.1,6.6').split(',').map(Number) });
  if (!r) { console.log('none', id); continue; }
  await page.waitForTimeout(700); const f = `test-output/fish/${tag}-${id.replace(':', '-')}${poses.length > 1 ? `-${k}` : ''}.png`; await page.screenshot({ path: f }); console.log(id, r, f);
}
await browser.close();
