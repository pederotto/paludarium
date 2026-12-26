#!/usr/bin/env node
// The skin of a fish whose model wears the owner's reference picture (art-src/meshy/project_texture.py: the picture laid on from the side).
//   relief   The old relief was an edge filter over the picture: every speck of pigment became a dent, and the fish looked cast in rough metal. A scale's
//            relief is a slope of a few degrees at the scale's own size, nothing finer: the picture's light and dark at that size only, held to that slope.
//   surface  silver where the picture is bright and colourless (guanine under the scales), smooth skin; read by the material's fishSkin.
//   fins     their density from the picture: rays and colour stand, the clear membrane between them lets the water through.
//   place    behind the back fin the picture jumped up and down (each slice of the body had been fitted to its own outline): one smooth fit for the
//            whole body, eased in at the edges so that no skin point falls outside the fish's outline in the picture.
//   back     seen from above, the last few rows of a side picture are drawn out over the whole back as ribs across it: there the picture is smoothed
//            along the fish and passes into the back's own colour (est, from the darkest of the back in the picture); the belly's edge is smoothed too.
//   node tools/fish/photo-skin.mjs [zacco] [tanichthys]
import fs from 'node:fs';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { curve, clamp01, sm } from './shape.mjs';

// `scale`: height of one scale in the picture, share of its width; `back`, `belly`: the fish's outline in the picture, [u, v].
const FISH = {
  tanichthys: { scale: 0.016, dorsum: [84, 74, 48], silver: 0.55, iriTo: [1.05, 1.1, 0.8], back: [[0.03, 0.575], [0.08, 0.45], [0.19, 0.335], [0.33, 0.262], [0.48, 0.248], [0.63, 0.31], [0.72, 0.365], [0.8, 0.4], [0.85, 0.4]], belly: [[0.03, 0.615], [0.09, 0.725], [0.19, 0.8], [0.33, 0.845], [0.44, 0.82], [0.55, 0.755], [0.63, 0.685], [0.72, 0.632], [0.8, 0.605], [0.85, 0.6]] },
  zacco: { scale: 0.0185, dorsum: [104, 104, 84], silver: 0.75, iriTo: [0.9, 1.1, 1.1], back: [[0.03, 0.575], [0.07, 0.49], [0.11, 0.42], [0.22, 0.325], [0.33, 0.295], [0.45, 0.292], [0.58, 0.335], [0.67, 0.4], [0.82, 0.445], [0.86, 0.45]], belly: [[0.03, 0.62], [0.09, 0.735], [0.22, 0.812], [0.33, 0.828], [0.45, 0.79], [0.6, 0.735], [0.71, 0.645], [0.82, 0.548], [0.86, 0.55]] },
};
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const gray = async (buf, w, h, sigma) => new Float32Array(await sharp(buf, { raw: { width: w, height: h, channels: 1 } }).blur(sigma).toColourspace('b-w').raw().toBuffer())      // (b-w: sharp hands one channel back as three otherwise);

const ids = process.argv.slice(2).filter((a) => !a.startsWith('--')), man = JSON.parse(fs.readFileSync('public/assets/creatures/manifest.json', 'utf8'));
for (const id of ids.length ? ids : Object.keys(FISH)) {
  const F = FISH[id], top = curve(F.back), bot = curve(F.belly);
  // the picture at its own size (the game's copy had been shrunk to 1024 and pressed to 40 KB)
  const raw = await io.read(`art-src/raw/meshy_${id}_textured_by_projection.glb`), img = raw.getRoot().listTextures().find((t) => t.getName() === id).getImage();
  const { data, info } = await sharp(img).removeAlpha().raw().toBuffer({ resolveWithObject: true }), W = info.width, H = info.height, N = W * H, px = F.scale * W;
  const L = Buffer.alloc(N); for (let i = 0; i < N; i++) L[i] = Math.round(data[i * 3] * 0.3 + data[i * 3 + 1] * 0.59 + data[i * 3 + 2] * 0.11);
  const fine = await gray(L, W, H, Math.max(0.5, px * 0.2)), wide = await gray(L, W, H, px * 0.9), h = new Float32Array(N);
  for (let i = 0; i < N; i++) h[i] = fine[i] - wide[i];
  // (a mean along the fish, over 5 % of its length each way)
  const soft = new Float32Array(N * 3), half = Math.round(W * 0.05);
  for (let y = 0; y < H; y++) for (let c = 0; c < 3; c++) { let t = 0; const at = (x) => data[(y * W + Math.max(0, Math.min(W - 1, x))) * 3 + c]; for (let x = -half; x <= half; x++) t += at(x); for (let x = 0; x < W; x++) { soft[(y * W + x) * 3 + c] = t / (2 * half + 1); t += at(x + half + 1) - at(x - half); } }
  const nrm = Buffer.alloc(N * 3), col = Buffer.alloc(N * 4), srf = Buffer.alloc(N * 3);
  let sum = 0, n = 0; const gx = new Float32Array(N), gy = new Float32Array(N);
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; gx[i] = (h[i + 1] - h[i - 1]) / 2; gy[i] = (h[i + W] - h[i - W]) / 2; const u = x / W, v = y / H; if (u > 0.25 && u < 0.8 && v > top(u) && v < bot(u)) { sum += gx[i] ** 2 + gy[i] ** 2; n++; } }
  const k = 0.085 / Math.sqrt(sum / n), cap = (s) => 0.2 * Math.tanh(s * k / 0.2);                                  // (mean slope 0.085, five degrees; none over 0.2)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, u = (x + 0.5) / W, v = (y + 0.5) / H, R = data[i * 3] / 255, G = data[i * 3 + 1] / 255, B = data[i * 3 + 2] / 255, mx = Math.max(R, G, B), mn = Math.min(R, G, B), sat = mx > 0.02 ? (mx - mn) / mx : 0, lum = L[i] / 255;
    const inBody = sm(-0.01, 0.015, v - top(u)) * sm(-0.01, 0.015, bot(u) - v) * (1 - sm(0.8, 0.84, u)), t = (v - (top(u) + bot(u)) / 2) / ((bot(u) - top(u)) / 2), trunk = sm(0.19, 0.25, u) * (1 - sm(0.78, 0.83, u)), up = sm(0.02, 0.05, u) * (1 - sm(0.78, 0.83, u)) * sm(0.62, 0.86, -t) * (1 - sm(1.03, 1.12, -t)), down = trunk * sm(0.7, 0.9, t) * (1 - sm(1.03, 1.12, t)), flat = 1 - 0.85 * Math.max(up, down), a = cap(gx[i]) * flat, b = cap(gy[i]) * flat, l = Math.hypot(a, b, 1);
    nrm[i * 3] = Math.round((-a / l * 0.5 + 0.5) * 255); nrm[i * 3 + 1] = Math.round((b / l * 0.5 + 0.5) * 255); nrm[i * 3 + 2] = Math.round((1 / l * 0.5 + 0.5) * 255);
    const ray = sm(2, 13, Math.abs(L[i] - wide[i])), tint = sm(0.3, 0.62, sat);
    for (let c = 0; c < 3; c++) { const q = data[i * 3 + c] + (soft[i * 3 + c] - data[i * 3 + c]) * Math.max(up, down); col[i * 4 + c] = Math.round(q + (F.dorsum[c] - q) * up * 0.7); }
    const out = clamp01(Math.max(top(u) - v, v - bot(u), u - 0.815) / 0.05);                                                        // (0 at the body, where the fin's base is skin … 1 out on the fin)
    col[i * 4 + 3] = Math.round(255 * Math.min(0.95, Math.max(0.9 * (1 - out), 0.2 + 0.4 * ray + 0.45 * tint)));
    srf[i * 3] = Math.round(255 * inBody * 0.25 * sm(0.3, 0.6, sat) * sm(0.45, 0.8, lum)); srf[i * 3 + 1] = Math.round(255 * (0.36 + 0.1 * (1 - inBody))); srf[i * 3 + 2] = Math.round(255 * inBody * (1 - 0.8 * up) * sm(0.28, 0.75, lum) * (1 - sm(0.25, 0.6, sat)));
  }
  const pic = (d, channels, q, w = W) => sharp(d, { raw: { width: W, height: H, channels } }).resize(w).webp({ quality: q, alphaQuality: 90, smartSubsample: true }).toBuffer();
  const pics = { col: await pic(col, 4, 90), nrm: await pic(nrm, 3, 88), srf: await pic(srf, 3, 84, Math.round(W / 2)) };

  for (const lo of ['', '.lo']) {
    const doc = await io.read(`art-src/creatures-sets/${id}-projected${lo}.glb`), root = doc.getRoot(), e = [], g = [], pts = [];
    const prims = root.listMeshes().flatMap((m) => m.listPrimitives()), node = root.listNodes().find((q) => q.getMesh()), S = node.getWorldMatrix();
    for (const p of prims) { const P = p.getAttribute('POSITION'), T = p.getAttribute('TEXCOORD_0'); if (p.getMaterial().getName() !== 'skin') continue; for (let i = 0; i < P.getCount(); i++) { P.getElement(i, e); T.getElement(i, g); pts.push([g[0], S[1] * e[0] + S[5] * e[1] + S[9] * e[2] + S[13], g[1]]); } }
    // v = k y + (a cubic in u), fitted three times, each time without the points that sit far off (the jumps)
    let keep = pts, fit = null; const row = (u, y) => [y, 1, u, u * u, u * u * u];
    for (let it = 0; it < 4; it++) {
      const A = Array.from({ length: 5 }, () => new Float64Array(6)); for (const [u, y, v] of keep) { const r = row(u, y); for (let i = 0; i < 5; i++) { for (let j = 0; j < 5; j++) A[i][j] += r[i] * r[j]; A[i][5] += r[i] * v; } }
      for (let i = 0; i < 5; i++) { let m = i; for (let j = i + 1; j < 5; j++) if (Math.abs(A[j][i]) > Math.abs(A[m][i])) m = j; [A[i], A[m]] = [A[m], A[i]]; for (let j = 0; j < 5; j++) if (j !== i) { const f = A[j][i] / A[i][i]; for (let c = i; c < 6; c++) A[j][c] -= f * A[i][c]; } }
      fit = A.map((r, i) => r[5] / r[i]); const err = (q) => Math.abs(row(q[0], q[1]).reduce((s, r, i) => s + r * fit[i], 0) - q[2]), lim = [0.03, 0.02, 0.015, 0.015][it]; if (it < 3) keep = pts.filter((q) => err(q) < lim);
    }
    let moved = 0;
    for (const p of prims) {
      const P = p.getAttribute('POSITION'), T = p.getAttribute('TEXCOORD_0'), out = new Float32Array(P.getCount() * 2), skin = p.getMaterial().getName() === 'skin';
      for (let i = 0; i < P.getCount(); i++) { P.getElement(i, e); T.getElement(i, g); let v = g[1]; if (skin && g[0] < 0.86) { const y = S[1] * e[0] + S[5] * e[1] + S[9] * e[2] + S[13], w = row(g[0], y).reduce((s, r, j) => s + r * fit[j], 0), c = (top(g[0]) + bot(g[0])) / 2, hh = (bot(g[0]) - top(g[0])) / 2, t = (w - c) / hh, q = Math.abs(t) < 0.55 ? t : Math.sign(t) * (0.55 + 0.4 * Math.tanh((Math.abs(t) - 0.55) / 0.4)), z = sm(0.74, 0.85, g[0]); v = (c + hh * q) * (1 - z) + g[1] * z; moved = Math.max(moved, Math.abs(v - g[1])); } out[i * 2] = g[0]; out[i * 2 + 1] = v; }
      T.setArray(out).setNormalized(false);
    }
    for (const t of root.listTextures()) t.dispose();
    for (const m of root.listMaterials()) if (!lo) { m.setRoughnessFactor(1).setMetallicFactor(1); }
    if (!lo) { doc.createExtension(EXTTextureWebP).setRequired(true); const tx = (name, d) => doc.createTexture(name).setMimeType('image/webp').setImage(d), c = tx(id, pics.col), nn = tx(`${id}-normal`, pics.nrm), s = tx(`${id}-surface`, pics.srf); for (const m of root.listMaterials()) m.setBaseColorTexture(c).setNormalTexture(nn).setMetallicRoughnessTexture(s); }
    const file = `public/assets/creatures/${id}${lo}.glb`; await io.write(file, doc);
    console.log(`${file}: ${(fs.statSync(file).size / 1024).toFixed(0)} KB, ${pts.length} skin points, the picture moved by up to ${(moved * 100).toFixed(1)} % of its height`);
  }
  man[id].finish = { fishSkin: 1, finAlpha: 1, finOpacity: 1, grainAmt: 0, tone: 0, silver: F.silver, iriTo: F.iriTo, rough: 0.4 };
}
const SK = []; fs.writeFileSync('public/assets/creatures/manifest.json', JSON.stringify(man, (k, v) => (k === 'skeleton' && v && typeof v === 'object' ? `@@skeleton${SK.push(v) - 1}@@` : v), 1).replace(/"@@skeleton(\d+)@@"/g, (_, i) => JSON.stringify(SK[+i])));
