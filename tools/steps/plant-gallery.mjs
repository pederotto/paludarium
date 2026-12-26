// Every plant alone in an empty tank under the real lamp, the same view each time: the way to compare all species, two builds, or one
// species through its life. Writes one contact sheet (and the single pictures with KEEP=1). Dev server only (it imports /src modules).
//   IDS=a,b (default all) [TAG=now] [QUAL=high] [STATES="grown=.1;grown=.5;grown=1"] [VIEW=0.35] [NEAR=1] [OUT=test-output/plants] node tools/steps/plant-gallery.mjs [http://127.0.0.1:4466/] [--webgl]
//   STATES: one picture per state and species, each a list of field=number set on the plant (grown, health, variant, `stage=open` and `t` for the
//   bloom, anything else as it is named on the plant). VIEW = how far above the horizon the camera stands (sine); NEAR < 1 goes closer.
import { chromium } from 'playwright';
import fs from 'node:fs';
const q = process.env, url = process.argv.slice(2).find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:4466/', gl = process.argv.includes('--webgl');
const out = q.OUT ?? 'test-output/plants', tag = (q.TAG ?? 'now') + (gl ? '-gl' : ''), states = (q.STATES ?? 'grown=1').split(';');
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const S = +(q.SIZE ?? 420), p = await b.newPage({ viewport: { width: S, height: S } }), errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 300)));
p.on('console', (m) => { if (m.type() === 'error' || /WGSL|shader|validation/i.test(m.text())) errs.push(m.text().slice(0, 300)); });
await p.goto(`${url}?quality=${q.QUAL ?? 'high'}&fixedres${gl ? '&webgl' : ''}`);
const ready = () => p.waitForFunction(() => document.getElementById('loading')?.classList.contains('gone'), null, { timeout: 90000, polling: 100 });
await ready(); await p.addStyleTag({ content: '#ui{display:none!important}' });
await p.evaluate(async (set) => { await window.__ctx.start.preset(set, 5); }, q.SET ?? 'choco'); await ready();
const ids = await p.evaluate(async (want) => {
  const g = window.game, W = g.world, P = W.plants; g.setSpeed(0); W.env.lights = 'on';
  for (const x of [...P.list]) P.remove(x);
  window.__PL = (await import('/src/sim/plants.js')).PLANTS;
  for (const pc of W.decor?.pieces ?? []) if (pc.mesh) pc.mesh.visible = false;
  for (const a of [...W.animals.all]) W.animals.remove?.(a);
  const list = want ? want.split(',') : Object.keys(window.__PL); await P.need?.(list); return list;
}, q.IDS ?? '');
const shots = [];
for (const id of ids) for (const st of states) {
  const r = await p.evaluate(async ([id, st, view, near]) => {
    const g = window.game, W = g.world, P = W.plants, sp = window.__PL[id];
    for (const x of [...P.list]) P.remove(x);
    const pos = W.terrain.mesh.position.clone().set(0, 0, 6); pos.y = W.terrain.heightAt(0, 6) + (/floating|aquatic/.test(sp.habitat) ? 6 : 0);
    const o = Object.fromEntries(st.split(',').map((s) => { const [k, v] = s.split('='); return [k, k === 'stage' ? v : +v]; }));
    const pl = P.add(id, pos, { normal: pos.clone().set(0, 1, 0), scale: 1, rot: 0.6, grown: o.grown ?? 1, health: o.health ?? 1, variant: o.variant ?? null });
    if (!pl) return null;
    for (const [k, v] of Object.entries(o)) if (!['grown', 'health', 'stage', 'variant', 't'].includes(k)) pl[k] = v;
    if (pl.bloom) { pl.bloom.stage = o.stage ?? 'open'; pl.bloom.t = o.t ?? 0.5; pl.bloom.palette = 0; }
    P.live = true; pl.pos.copy(pos);
    pl.grown = 1; const h = P.heightOf(pl); pl.grown = o.grown ?? 1; P.writeInstance(pl); P.flushFlowers();
    const im = P.meshes[P.key(pl)], R = Math.max(h, P.reachOf(im, id, 1) * 1.7) * 0.62 * near + 0.6, D = R / Math.tan((g.camera.fov * Math.PI) / 360) + R * 0.6;
    g.rig?.stopOrbit?.(); g.rig.moved = true;
    const c = Math.sqrt(1 - view * view), y = pos.y + h * 0.48;
    g.controls.setLookAt(D * c * 0.35, y + D * view, pos.z + D * c * 0.94, 0, y, pos.z, false);
    await new Promise((f) => setTimeout(f, 260));
    return { h: +h.toFixed(1), tris: (im.geometry.index?.count ?? im.geometry.attributes.position.count) / 3 };
  }, [id, st, +(q.VIEW ?? 0.35), +(q.NEAR ?? 1)]);
  if (!r) { console.log('no plant', id); continue; }
  const jpg = await p.screenshot({ type: 'jpeg', quality: 88 });
  shots.push([`${id}${states.length > 1 ? ' ' + st : ''} ${r.h}cm ${r.tris | 0}t`, jpg.toString('base64')]);
  if (q.KEEP) fs.writeFileSync(`${out}/${tag}-${id}${states.length > 1 ? '-' + states.indexOf(st) : ''}.jpg`, jpg);
}
const cols = +(q.COLS ?? (states.length > 1 ? states.length : Math.min(8, Math.ceil(Math.sqrt(shots.length * 1.6))))), cell = +(q.CELL ?? 240);
const s = await b.newPage({ viewport: { width: cols * cell, height: 100 } });
await s.setContent(`<body style="margin:0;background:#111;color:#ddd;font:11px sans-serif;display:grid;grid-template-columns:repeat(${cols},${cell}px)">${shots.map(([t, d]) => `<div style="position:relative"><img src="data:image/jpeg;base64,${d}" style="width:${cell}px;height:${cell}px;display:block"><span style="position:absolute;left:3px;top:2px;background:#000a">${t}</span></div>`).join('')}`);
await s.screenshot({ path: `${out}/${tag}.jpg`, type: 'jpeg', quality: 88, fullPage: true });
console.log(shots.length, 'pictures', `${out}/${tag}.jpg`, 'errors', errs.length, [...new Set(errs)].slice(0, 4));
await b.close();
