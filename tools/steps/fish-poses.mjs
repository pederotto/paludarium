// Every fish's mesh on its backbone at both levels of detail: from the side at rest, from above in a hard beat, from above in a tight turn. For what a
// still side view hides: fins that tear off a bending body, a kink at the tail root, a far mesh with another outline than the near one.
//   IDS=neon,loach node tools/steps/fish-poses.mjs http://127.0.0.1:4466 [--webgl]  → test-output/fish/poses.png (rows: near side, beat, turn | far side, turn)
import { chromium } from 'playwright';
import sharp from 'sharp';
const url = process.argv.slice(2).find((a) => a.startsWith('http')), gl = process.argv.includes('--webgl'), ids = (process.env.IDS ?? 'neon,cory,loach,zacco').split(','), W = 330;
const b = await chromium.launch({ channel: 'chrome', headless: true, args: gl ? ['--use-angle=metal', '--ignore-gpu-blocklist'] : ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'] }), tiles = [];
for (const [r, id] of ids.entries()) for (const [l, lod] of ['hi', 'lo'].entries()) {
  const p = await b.newPage({ viewport: { width: W, height: W } }); p.setDefaultTimeout(30000); p.on('pageerror', (e) => console.log(id, String(e).slice(0, 160)));
  await p.goto(`${url}/bench.html?sp=${encodeURIComponent(id)}&src=glb&lod=${lod}&size=${W}${gl ? '&webgl' : ''}`); await p.waitForFunction(() => window.bench?.ready ?? window.bench, null, { polling: 50 }); await p.waitForTimeout(700);
  const shots = l ? [['side', 0, 0, 0.6], ['top', 0.3, 4, 1.6]] : [['side', 0, 0, 0.6], ['top', 0.1, 0, 5], ['top', 0.3, 4, 1.6]];
  for (const [c, [view, t, bend, v]] of shots.entries()) {
    await p.evaluate(async ({ view, t, bend, v }) => { window.bench.setView(view); window.bench.pose('swim', t, { c: bend, v }); await new Promise((r) => setTimeout(r, 180)); }, { view, t, bend, v });
    tiles.push({ input: await p.screenshot(), left: (l * 3 + c) * W, top: r * W });
  }
  await p.close();
}
await b.close();
await sharp({ create: { width: 5 * W, height: ids.length * W, channels: 3, background: '#222' } }).composite(tiles).png().toFile('test-output/fish/poses.png');
