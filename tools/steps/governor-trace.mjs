// What the frame governor decides in the first SECS seconds of a game and what it saw when it did: the frame interval, the main thread's share and the level (preset, render scale, cap).
//   SECS=30 [WEBGL=1] [PRESET=cascade] node tools/steps/governor-trace.mjs [http://localhost:4173/] [old=http://localhost:4174/]
import { chromium } from 'playwright';
const sites = process.argv.slice(2).map((a) => (a.includes('=') ? a.split(/=(.*)/s) : ['new', a])); if (!sites.length) sites.push(['new', 'http://localhost:4173/']);
const secs = +(process.env.SECS ?? 30), preset = process.env.PRESET;
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--enable-features=Vulkan,WebGPU', '--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'] });
for (const [name, url] of sites) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  await page.goto(url + (process.env.WEBGL ? '?webgl' : '')); await page.waitForFunction(() => document.getElementById('loading')?.classList.contains('gone'), null, { timeout: 60000, polling: 50 });
  const r = await page.evaluate(async ({ secs, preset }) => {
    const g = window.game, G = g.gfx, gov = G.governor ?? G.gov ?? Object.values(G).find((v) => v && typeof v === 'object' && 'capMax' in v), out = [], t0 = performance.now();
    if (!gov) return { keys: Object.keys(G) };
    const seen = () => ({ ...gov.level, why: gov.why }); let was = JSON.stringify(gov.level); out.push(`0.0 s title ${was}`);
    if (preset) await window.__ctx.start.preset(preset, 7); else await window.__ctx.start.sandbox('starter');
    const ts = performance.now(); out.push(`${((ts - t0) / 1000).toFixed(1)} s game up ${JSON.stringify(gov.level)}`);
    const sec = []; let gaps = [], busy = 0, last = performance.now(), mark = last; const f0 = g.frame?.bind(g);
    await new Promise((res) => { const t = () => { const n = performance.now(); gaps.push(n - last); last = n; const l = JSON.stringify(gov.level); if (l !== was) { out.push(`${((n - ts) / 1000).toFixed(1)} s ${was} -> ${l} why ${gov.why}`); was = l; }
      if (n - mark > 2000) { gaps.sort((a, b) => a - b); sec.push(`${((n - ts) / 1000).toFixed(0)}s:${gaps[gaps.length >> 1].toFixed(0)}/${gaps[Math.floor(gaps.length * 0.95)].toFixed(0)}`); gaps = []; mark = n; } if (n - ts < secs * 1000) requestAnimationFrame(t); else res(); }; requestAnimationFrame(t); });
    return { out, 'frame ms, median/95 %': sec.join(' '), backend: g.renderer.backend?.isWebGPUBackend ? 'WebGPU' : 'WebGL 2' };
  }, { secs, preset });
  console.log(`GOVERNOR ${name}`, r.backend ?? '', '\n  ' + (r.out ?? r.keys).join('\n  '), '\n ', r['frame ms, median/95 %']); await page.close();
}
await browser.close();
