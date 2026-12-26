// The life cycles in a running tank: steps the simulation for DAYS game days (default 40) as fast as it goes and reports, per species, what lived,
// bloomed, spread, died and rotted; then a save there and back. Dev server or preview. [SET=choco] [DAYS=40] node tools/steps/plant-life.mjs [url]
import { chromium } from 'playwright';
const url = process.argv.slice(2).find((a) => a.startsWith('http')) ?? 'http://127.0.0.1:4466/', DAYS = +(process.env.DAYS ?? 40), SET = process.env.SET ?? 'choco';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 400, height: 300 } }), errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 300)));
await p.goto(url + '?quality=low&fixedres'); const ready = () => p.waitForFunction(() => document.getElementById('loading')?.classList.contains('gone'), null, { timeout: 60000 });
await ready(); await p.evaluate((s) => window.__ctx.start.preset(s, 5), SET); await ready();
const r = await p.evaluate(async (DAYS) => {
  const g = window.game, W = g.world, P = W.plants, E = W.env; g.setSpeed(0);
  const t0 = performance.now(), log = {}, L = (id) => (log[id] ??= { start: 0, end: 0, died: 0, rotted: 0, born: 0, bloomDays: 0, turns: 0, minH: 1 }), hum = (W.humus?.total?.() ?? null);
  for (const q of P.list) L(q.id).start++;
  const start = [...P.list], life0 = new Map(start.map((q) => [q, q.life]));
  const real = P.step.bind(P); let out = null; P.step = (...a) => (out = real(...a));
  const dt = 5, N = Math.round(DAYS * 1440 / dt), ages = [];
  let n = 0; for (; n < N && performance.now() - t0 < 70000; n++) {
    out = null; W.sim.step ? W.sim.step(dt) : W.step(dt);
    if (out) { for (const q of out.deaths) L(q.id).died++; for (const q of out.gone) L(q.id).rotted++; for (const q of out.born) L(q.id).born++; }
    if (n % 72 === 0) { for (const q of P.list) { if (q.bloom?.stage === 'open' && !q.dead) L(q.id).bloomDays += 0.5; L(q.id).minH = Math.min(L(q.id).minH, q.health); } await new Promise((r) => setTimeout(r)); }
  }
  for (const q of P.list) L(q.id).end++;
  const s1 = JSON.stringify(P.serialize()), dead = P.list.filter((q) => q.dead).length;
  const full = W.serialize ? JSON.parse(JSON.stringify(W.serialize())) : null; let same = null;
  if (full) { W.load(full); const s2 = JSON.stringify(W.plants.serialize()), A = JSON.parse(s1), B = JSON.parse(s2); same = s2 === s1 || (A.length !== B.length ? `${A.length} -> ${B.length} plants` : A.flatMap((a, i) => Object.keys(a).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(B[i]?.[k])).map((k) => `${a.id}.${k}: ${JSON.stringify(a[k])} -> ${JSON.stringify(B[i]?.[k])}`)).slice(0, 6)); }
  return { days: n * dt / 1440, sec: ((performance.now() - t0) / 1000).toFixed(1), dead, same, log };
}, DAYS).catch((e) => ({ err: String(e).slice(0, 500) }));
console.log(JSON.stringify({ ...r, log: undefined })); for (const [k, v] of Object.entries(r.log ?? {})) console.log(k.padEnd(16), JSON.stringify(v));
console.log('errors', errs.length, errs.slice(0, 3)); await b.close();
