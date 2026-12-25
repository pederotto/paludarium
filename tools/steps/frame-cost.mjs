// The cost of one frame, one build against another, every frame really drawn (docs/DESIGN.md, Performance notes).
//   npx vite preview --port 4174 --outDir <build a>    npx vite preview --port 4175 --outDir <build b>
//   A=4174 B=4175 SETS=choco,blackwater [CAM=x,y,z,tx,ty,tz] [QUAL=low] [GL=1] [ORDER=a,b,b,a] node tools/steps/frame-cost.mjs
import { chromium } from 'playwright';
const PORT = { a: process.env.A ?? 4174, b: process.env.B ?? 4175 }, sets = (process.env.SETS ?? 'choco').split(','), sum = {};
for (const which of (process.env.ORDER ?? 'a,b,b,a').split(',')) {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit'] });
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 800 } }); await p.goto(`http://127.0.0.1:${PORT[which]}/?quality=${process.env.QUAL ?? 'high'}&fixedres${process.env.GL ? '&webgl' : ''}`);
    await p.waitForFunction(() => document.getElementById('loading')?.classList.contains('gone'), null, { timeout: 60000, polling: 50 });
    for (const id of sets) {
      const r = await p.evaluate(async ([id, cam]) => {
        await window.__ctx.start.preset(id, 5); const g = window.game, G = g.gfx, R = G.renderer; g.world.env.lights = 'on'; if (G.governor) { G.governor.frame = () => null; G.governor.hold = 0; } await g.settle?.(); g.rig?.stopOrbit?.();
        const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1]; if (cam) { g.rig.moved = true; g.controls.setLookAt(...cam, false); } await new Promise((f) => setTimeout(f, 1500));
        const Q = R.backend.device?.queue, T = []; g._raf = window.requestAnimationFrame; const NF = (R._nodes ?? {}).nodeFrame, one = G.render.bind(G), orig = () => { NF.update(); R.info.reset?.(); one(); }; G.render = () => {};   // (the game's own frames draw nothing meanwhile)
        if (Q) for (let i = 0; i < 9; i++) { const t0 = performance.now(); for (let k = 0; k < 16; k++) orig(); await Q.onSubmittedWorkDone(); if (i > 0) T.push((performance.now() - t0) / 16); if (i % 8 === 0) await new Promise((f) => setTimeout(f, 0)); }
        else { let last = 0; for (let i = 0; i < 70; i++) { await new Promise((f) => requestAnimationFrame(f)); const t = performance.now(); if (i > 15) T.push((t - last) / 3); last = t; orig(); orig(); orig(); } }   // (three pictures a frame, so that the graphics card is what is waited for)
        G.render = one;
        const s = R.getDrawingBufferSize(new (g.world.scene.position.constructor)()); return { ms: +med(T).toFixed(2), lo: +[...T].sort((x, y) => x - y)[0].toFixed(2), n: T.length, size: `${s.x}x${s.y}`, q: G.quality, shoots: g.world.mossView?.mesh.count };
      }, [id, process.env.CAM ? process.env.CAM.split(',').map(Number) : null]);
      console.log(which, id, JSON.stringify(r)); (sum[id + ' ' + which] ??= []).push(r.ms);
    }
  } catch (e) { console.log(which, 'FAILED', String(e).slice(0, 200)); }
  await b.close();
}
for (const [k, v] of Object.entries(sum)) console.log(k, 'mean', (v.reduce((a, b) => a + b, 0) / v.length).toFixed(2), 'ms');
