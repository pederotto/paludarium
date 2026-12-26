// The muscles of a climbing frog in the Test Lab (docs/MUSCLES.md): one frog sent up a pane, frozen at a few moments of its crawl, each drawn with its muscles and with them held
// at rest (window.__muscles.on), the same frame both times, with their difference x6. Prints how far each belly is from rest at that moment, and any error of the page.
//   node tools/steps/muscle-climb.mjs [--url=http://127.0.0.1:4466/] [--id=redeye] [--pane=left] [--out=test-output/muscles] [--webgl=1] [--dist=9] [--n=4]
import { chromium } from 'playwright';
import sharp from 'sharp';
import fs from 'node:fs';

const arg = (k, d) => (process.argv.find((a) => a.startsWith(`--${k}=`)) ?? `=${d}`).split('=').slice(1).join('=');
const url = arg('url', 'http://127.0.0.1:4466/'), id = arg('id', 'redeye'), pane = arg('pane', 'left'), out = arg('out', 'test-output/muscles'), webgl = arg('webgl', '0') === '1', dist = +arg('dist', '9'), N = +arg('n', '4');
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 520, height: 520 } }), errors = [];
p.on('pageerror', (e) => errors.push(String(e.message ?? e).slice(0, 300))); p.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errors.push(m.text().slice(0, 300)); });
await p.goto(`${url}lab.html${webgl ? '?webgl' : ''}`); await p.waitForFunction(() => window.lab?.L.ready.value, null, { timeout: 60000 });
await p.evaluate(({ id, pane }) => {
  const lab = window.lab; lab.clearAll(); lab.ground('flat'); lab.depth(0); lab.rate(1); lab.pause(false);
  const st = document.createElement('style'); st.textContent = 'body > *:not(canvas):not(:has(canvas)) { display: none !important }'; document.head.append(st);
  lab.add(id, 1, pane === 'front' ? -10 : pane === 'left' ? -36 : 36, pane === 'front' ? 12 : 0); lab.driver.climb(pane);
}, { id, pane });
const rows = [], seen = [];
for (let i = 0; i < 240 && rows.length < N; i++) {
  const s = await p.evaluate(({ dist, seen }) => {
    const lab = window.lab, a = lab.L.sel.value, g = window.game ?? lab.game; if (a?.perch?.ph !== 'up' || !a.climb || !a.climbOn || Math.abs(a.normal?.y ?? 1) > 0.3) return null;
    const ph = a.climb.fL - Math.floor(a.climb.fL);      // (the left arm's own cycle: 0 it lifts, 0.30 it holds, 0.30-0.80 it pulls)
    if (seen.some((q) => Math.abs(((ph - q + 1.5) % 1) - 0.5) < 0.18)) return null;      // (moments spread over the cycle)
    lab.pause(true); const n = a.normal, l = Math.hypot(n.x, n.z), s = [n.z / l, -n.x / l], o = [n.x * 0.75 + s[0] * 0.8, 0.12, n.z * 0.75 + s[1] * 0.8], c = g.rig.controls;
    c.minDistance = 1; c.setLookAt(a.pos.x + o[0] * dist, a.pos.y + o[1] * dist, a.pos.z + o[2] * dist, a.pos.x, a.pos.y, a.pos.z, false); c.update?.(0.001);
    return { ph, gpu: g.renderer?.backend?.constructor?.name ?? null };
  }, { dist, seen });
  if (!s) { await p.waitForTimeout(90); continue; }
  seen.push(s.ph); const shot = async (on) => { await p.evaluate((v) => { window.__muscles.on = v; }, on); await p.waitForTimeout(250); return p.screenshot(); };
  const A = await shot(true), B = await shot(false), A2 = await shot(true), raw = async (x) => sharp(x).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const [a, c, a2] = await Promise.all([raw(A), raw(B), raw(A2)]), d = Buffer.alloc(a.data.length); let changed = 0, noise = 0;
  for (let k = 0; k < d.length; k += 3) { let m = 0, q = 0; for (let j = 0; j < 3; j++) { m = Math.max(m, Math.abs(a.data[k + j] - c.data[k + j])); q = Math.max(q, Math.abs(a.data[k + j] - a2.data[k + j])); } if (m > 6) changed++; if (q > 6) noise++; for (let j = 0; j < 3; j++) d[k + j] = Math.min(255, m * 6); }
  const diff = await sharp(d, { raw: a.info }).png().toBuffer(), W = a.info.width, H = a.info.height;
  rows.push(await sharp({ create: { width: W * 3, height: H, channels: 3, background: '#000' } }).composite([A, B, diff].map((input, k) => ({ input, left: k * W, top: 0 }))).png().toBuffer());
  console.log(`left arm at ${s.ph.toFixed(2)} (${s.gpu}): ${changed} pixels differ with the muscles, ${noise} between two pictures alike`);
  await p.evaluate(() => window.lab.pause(false));
}
await b.close();
if (errors.length) console.log('page errors: ' + [...new Set(errors)].slice(0, 5).join(' | ')); else console.log('no page errors');
if (!rows.length) { console.log('FAIL: it never got onto the pane'); process.exit(1); }
const m = await sharp(rows[0]).metadata(), f = `${out}/climb-${id}-${pane}${webgl ? '-webgl' : ''}.png`;
await sharp({ create: { width: m.width, height: m.height * rows.length, channels: 3, background: '#000' } }).composite(rows.map((input, i) => ({ input, left: 0, top: i * m.height }))).png().toFile(f);
console.log(`wrote ${f} (columns: muscles, at rest, difference x6)`);
