// The first visit, as a new player has it: an empty cache and an ordinary line (MBIT megabits a second, RTT ms). For each address, in ABBA order: seconds to the title
// (the loading screen gone), megabytes and requests by then, and in all SETTLE s later; with LIST=1 the biggest files before the title.
//   MBIT=50 RTT=40 RUNS=2 node tools/steps/first-load.mjs old=http://localhost:4174/ new=http://localhost:4173/
import { chromium } from 'playwright';
const sites = process.argv.slice(2).map((a) => a.split(/=(.*)/s)), mbit = +(process.env.MBIT ?? 50), rtt = +(process.env.RTT ?? 40), runs = +(process.env.RUNS ?? 2), settle = +(process.env.SETTLE ?? 0);
const launch = () => chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist'] });
const out = {}, order = []; for (let i = 0; i < runs; i++) order.push(...(i % 2 ? [...sites].reverse() : sites));
for (const [name, url] of order) {
  const browser = await launch();                                           // (its own each time: an empty shader cache too, as on a first visit)
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } }), page = await ctx.newPage(), cdp = await ctx.newCDPSession(page), files = new Map(); let total = 0;
  await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: rtt, downloadThroughput: mbit * 125000, uploadThroughput: 1.25e6 });
  const names = new Map(); cdp.on('Network.requestWillBeSent', (e) => { if (/^http/.test(e.request.url)) names.set(e.requestId, e.request.url.split('/').slice(3).join('/').split('?')[0]); });
  cdp.on('Network.loadingFinished', (e) => { if (!names.has(e.requestId)) return; total += e.encodedDataLength; files.set(names.get(e.requestId), e.encodedDataLength); });
  const t0 = Date.now(); await page.goto(url, { waitUntil: 'commit' });
  await page.waitForFunction(() => document.getElementById('loading')?.classList.contains('gone'), null, { timeout: 90000, polling: 100 }).catch(() => {});
  const r = { s: (Date.now() - t0) / 1000, MB: total / 1e6, n: files.size }, atTitle = new Map(files);
  r.by = {}; for (const [f, b] of atTitle) { const k = f.split('/').slice(0, -1).slice(1, 2)[0] ?? f.split('.').pop(); r.by[k] = (r.by[k] ?? 0) + b / 1e6; }
  // START=<preset or 'sandbox'>: a game begun the moment the title is up, seconds until it can be played
  if (process.env.START) { const t1 = Date.now(); await page.evaluate((k) => (k === 'sandbox' ? window.__ctx.start.sandbox('empty') : window.__ctx.start.preset(k, 1)), process.env.START).catch((e) => { r.err = String(e).slice(0, 80); }); await page.waitForFunction(() => document.getElementById('loading')?.classList.contains('gone'), null, { timeout: 90000, polling: 100 }).catch(() => {}); r.start = (Date.now() - t1) / 1000; }
  // PLAY=<s>: the frames of the first seconds of that game, while the rest of the models still comes in
  if (process.env.PLAY) r.play = await page.evaluate((sec) => new Promise((done) => { const g = [], t0 = performance.now(); let l = t0; const f = (t) => { const n = performance.now(); g.push(n - l); l = n; if (n - t0 < sec * 1000) requestAnimationFrame(f); else { g.sort((a, b) => b - a); done(`frames ${g.length}, over 50 ms: ${g.filter((x) => x > 50).length}, over 100 ms: ${g.filter((x) => x > 100).length}, longest ${g.slice(0, 3).map((x) => x.toFixed(0)).join(' ')} ms`); } }; requestAnimationFrame(f); }), +process.env.PLAY);
  if (settle) { await page.waitForTimeout(settle * 1000); r.later = total / 1e6; r.laterN = files.size; }
  (out[name] ??= []).push(r);
  if (process.env.LIST && out[name].length === 1) console.log(name, [...atTitle].sort((a, b) => b[1] - a[1]).slice(0, +process.env.LIST > 1 ? +process.env.LIST : 25).map(([f, b]) => `${(b / 1e6).toFixed(2)} ${f}`).join('\n   '));
  await browser.close();
}
for (const [k, v] of Object.entries(out)) console.log('FIRSTLOAD', k, v.map((r) => `${r.s.toFixed(1)} s, ${r.MB.toFixed(1)} MB in ${r.n} files${r.start ? `, game after ${r.start.toFixed(1)} s${r.err ?? ''}` : ''}${r.play ? `; ${r.play}` : ''}${r.later ? ` (later ${r.later.toFixed(1)} MB in ${r.laterN})` : ''}`).join(' | '), JSON.stringify(Object.fromEntries(Object.entries(v[0].by).map(([a, b]) => [a, +b.toFixed(1)]))));
