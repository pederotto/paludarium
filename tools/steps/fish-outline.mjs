// The outline of every fish's mesh along its body, for the backbone plans (src/sim/fishspine.js): the share of the mesh's length where the body's
// flesh ends and the tail fin starts, and the body's half width and half height at every tenth. Needs a dev server.
//   node tools/steps/fish-outline.mjs [--url=http://127.0.0.1:4466] [ids …]
import { chromium } from 'playwright';
const args = process.argv.slice(2), url = (args.find((a) => a.startsWith('--url=')) ?? '--url=http://127.0.0.1:4466').slice(6);
const ids = args.filter((a) => !a.startsWith('--'));
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-webgpu'] }), p = await b.newPage();
p.setDefaultTimeout(60000);
await p.goto(`${url}/lab.html?shot`, { waitUntil: 'domcontentloaded' });
const rows = await p.evaluate(async (want) => {
  const A = await import('/src/sim/animals.js'), THREE = await import('/node_modules/three/build/three.webgpu.js').catch(() => null);
  const G = await import('/src/content/guppy.js').catch(() => ({}));
  const list = want.length ? want : [...Object.keys(A.SPECIES).filter((k) => A.SPECIES[k].kind === 'swim'), 'guppy:red', 'guppy:blue_lyre', 'guppy:female_red'];
  const out = [], scene = { add() {}, remove() {} };
  for (const id of list) {
    try {
      const mk = await A.modelBuilder(id), lod = mk ? mk(scene, 1) : A.createSpeciesMesh(scene, id, { cap: 1 }), g = lod.lo.geometry, P = g.attributes.position, R = g.attributes.rig;
      let z0 = Infinity, z1 = -Infinity; for (let i = 0; i < P.count; i++) { const z = P.getZ(i); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
      const L = z1 - z0, N = 40, hw = new Array(N).fill(0), y0 = new Array(N).fill(9), y1 = new Array(N).fill(-9), fy0 = new Array(N).fill(9), fy1 = new Array(N).fill(-9), ids = {}; let bodyEnd = 0, rx = 0;
      for (let i = 0; i < P.count; i++) { const s = (z1 - P.getZ(i)) / L, k = Math.min(N - 1, Math.floor(s * N)), m = Math.round(R.getW(i)), y = P.getY(i); rx = Math.max(rx, Math.abs(R.getX(i) - s));
        fy0[k] = Math.min(fy0[k], y); fy1[k] = Math.max(fy1[k], y);
        if (m === 2) { const t = Math.floor(R.getY(i)); (ids[t] ??= [1, 0, 0]); ids[t][0] = Math.min(ids[t][0], s); ids[t][1] = Math.max(ids[t][1], s); ids[t][2]++; }
        else if (m === 0) { bodyEnd = Math.max(bodyEnd, s); hw[k] = Math.max(hw[k], Math.abs(P.getX(i))); y0[k] = Math.min(y0[k], y); y1[k] = Math.max(y1[k], y); } }
      out.push({ id, glb: !!mk, L: +L.toFixed(2), bodyEnd: +bodyEnd.toFixed(3), rigOff: +rx.toFixed(3), hw: hw.map((v) => +(v / L).toFixed(3)), hh: y1.map((v, k) => +(Math.max(0, v - y0[k]) / 2 / L).toFixed(3)), all: fy1.map((v, k) => +(Math.max(0, v - fy0[k]) / 2 / L).toFixed(3)), fins: Object.fromEntries(Object.entries(ids).map(([k, v]) => [k, v.map((x) => +x.toFixed(2)).join('…')])) });
    } catch (e) { out.push({ id, err: String(e).slice(0, 120) }); }
  }
  return out;
}, ids);
await b.close();
for (const r of rows) {
  if (r.err) { console.log(r.id, r.err); continue; }
  console.log(`${r.id}${r.glb ? ' (model)' : ''}  length ${r.L} cm, flesh ends at ${r.bodyEnd}, rig.x off by ${r.rigOff}, fins ${JSON.stringify(r.fins)}`);
  for (const k of ['hw', 'hh', 'all']) console.log(`   ${k.padEnd(4)}${r[k].filter((_, i) => i % 2 === 0).map((v) => v.toFixed(3).slice(1)).join(' ')}`);
}
