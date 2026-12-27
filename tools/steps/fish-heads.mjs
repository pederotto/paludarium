// The heads of the fish at work, on the bench, in the game's own shader: a row a fish, a column a pose (rest, breath, bite, yawn, from the front, from below).
//   IDS=neon,betta [OUT=test-output/fish/heads.jpg] node tools/steps/fish-heads.mjs http://127.0.0.1:4466/ [--webgl]        (two pages at once; exits 1 on a page or shader error)
import { chromium } from 'playwright';
import sharp from 'sharp';
import fs from 'node:fs';
const url = process.argv.slice(2).find((a) => a.startsWith('http')), gl = process.argv.includes('--webgl'), q = process.env, ids = (q.IDS ?? 'neon,betta').split(','), W = 420, H = 320, out = q.OUT ?? 'test-output/fish/heads.jpg';
const COLS = [['breathe', 0, 'side'], ['breathe', 0.35, 'side'], ['bite', 0.36, 'side'], ['yawn', 0.5, 'tq'], ['yawn', 0.5, 'front'], ['yawn', 0.62, 'below'], ['flare', 1, 'tq']];
const EYE = { side: [1, 0.08, 0.12], tq: [0.75, 0.12, 0.75], front: [0.28, 0.06, 1], below: [0.55, -0.8, 0.25] };
fs.mkdirSync('test-output/fish', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: gl ? ['--use-angle=metal', '--ignore-gpu-blocklist', '--disable-features=WebGPU'] : ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const tiles = []; let bad = 0; const todo = ids.map((id, i) => [id, i]);
const work = async () => {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  page.on('pageerror', (e) => { bad++; console.log('pageerror', String(e).slice(0, 400)); }); page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/404/.test(m.text())) { if (/error/i.test(m.text())) bad++; console.log(m.type(), m.text().slice(0, 1200)); } });
  for (let job; (job = todo.shift());) {
    const [id, row] = job, sp = id.split(':')[0];
    await page.goto(`${url}bench.html?sp=${id}&src=glb&lod=hi&water=0&size=${W}${gl ? '&webgl' : ''}`); await page.waitForFunction(() => window.bench?.ready, null, { timeout: 40000, polling: 50 }); await page.waitForTimeout(500);
    for (const [c, [pose, t, view]] of COLS.entries()) {
      if (pose === 'flare' && sp !== 'betta') continue;
      await page.evaluate(([pose, t, e]) => { const b = window.bench, L = b.bodyLen(), n = b.nose?.() ?? [0, L / 2], at = [0, n[0], n[1] - L * 0.1], d = L * 0.85; b.pose(pose, t); b.cam(at.map((v, i) => v + e[i] * d), at, [0, 1, 0], 24); b.frame(); }, [pose, t, EYE[view]]);
      await page.waitForTimeout(150); tiles.push({ input: await sharp(await page.screenshot()).resize(W, H).toBuffer(), left: c * W, top: row * H });
    }
  }
};
await Promise.all([work(), work()].slice(0, ids.length));
await browser.close();
await sharp({ create: { width: COLS.length * W, height: ids.length * H, channels: 3, background: '#222' } }).composite(tiles).jpeg({ quality: 90 }).toFile(out); console.log(out, bad ? `${bad} errors` : 'no errors'); process.exit(bad ? 1 : 0);
