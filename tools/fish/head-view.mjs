// A fish's head drawn by the CPU, in any pose, without a browser: to read bones' places off a model and to see a cut, its inside and its movement in a second.
//   node tools/fish/head-view.mjs neon zacco … [--out=test-output/fish/headview.jpg] [--grid] [--flat]     a row a fish: side at rest, breath, bite, gills wide, three-quarter bite, below
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { headPoint } from '../../src/util/fishhead.js';

const CRE = path.resolve(import.meta.dirname, '../../public/assets/creatures');
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
// One mesh of a creature file as plain arrays in cm, with its colour picture.
export async function readFish(file) {
  const doc = await io.read(file), out = { pos: [], nor: [], uv: [], rig: [], idx: [], head: [] }; let pic = null;
  for (const node of doc.getRoot().listNodes()) {
    const m = node.getMesh(); if (!m) continue; const W = node.getWorldMatrix(), q = (v, w) => [0, 1, 2].map((k) => W[k] * v[0] + W[4 + k] * v[1] + W[8 + k] * v[2] + W[12 + k] * w);
    for (const p of m.listPrimitives()) {
      const o = out.pos.length / 3, A = (n) => p.getAttribute(n), P = A('POSITION'), N = A('NORMAL'), T = A('TEXCOORD_0'), R = A('_RIG'), H = A('_HEAD'), mat = p.getMaterial(), name = `${mat?.getName() ?? ''} ${m.getName()} ${node.getName()}`, id = /(^|[^a-z])eye/i.test(name) ? 1 : /fin|gill|wing/i.test(name) ? 2 : 0;
      const t = mat?.getBaseColorTexture()?.getImage(); if (t && !pic) pic = t;
      for (let i = 0; i < P.getCount(); i++) {
        out.pos.push(...q(P.getElement(i, []), 1).map((v) => v * 100)); const n = N ? q(N.getElement(i, []), 0) : [0, 0, 1], l = Math.hypot(...n) || 1; out.nor.push(...n.map((v) => v / l)); out.uv.push(...(T ? T.getElement(i, []) : [0, 0]));
        const r = R ? R.getElement(i, []) : null; out.rig.push(...(r ? [r[0], r[1], r[2], Math.round(r[3] * 8)] : [0, 0, 0, id])); out.head.push(...(H ? H.getElement(i, []) : [0, 0, 0, 0]));
      }
      for (const v of p.getIndices().getArray()) out.idx.push(v + o);
    }
  }
  if (pic) { const { data, info } = await sharp(Buffer.from(pic)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); out.tex = { data, w: info.width, h: info.height }; }
  return out;
}
// Draws the head end of a mesh: view 'side' | 'tq' | 'below' | 'front' | 'top', `pose` as headPose writes it. zoom: cm shown across.
export function drawHead(m, { size = 420, view = 'side', pose = [0, 0, 0, 0], info = null, cm = 1, at = [0, 0], grid = 0, flat = false, lines = [], hinge = null } = {}) {
  const W = size, H = size, col = new Uint8Array(W * H * 3).fill(46), zb = new Float32Array(W * H).fill(-1e9), k = W / cm;
  const cam = { side: [0, 0], tq: [0.75, 0.12], below: [0.35, -0.95], front: [1.35, 0.05], top: [0, 1.2], back: [-0.8, 0.2] }[view], cy = Math.cos(cam[0]), sy = Math.sin(cam[0]), cp = Math.cos(cam[1]), sp = Math.sin(cam[1]);
  // (screen right = the fish's front, the eye on its -x side)
  const to = (p) => { const z = p[2] - at[0], y = p[1] - at[1], x = p[0], a = z * cy + x * sy, b = z * sy - x * cy; return [W * 0.5 + a * k, H * 0.5 - (y * cp - b * sp) * k, b * cp + y * sp]; };
  const n = m.pos.length / 3, S = new Array(n), Q = new Array(n);
  for (let i = 0; i < n; i++) { let p = [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]]; if (info && m.head) p = headPoint(p, [m.head[i * 4], m.head[i * 4 + 1], m.head[i * 4 + 2], m.head[i * 4 + 3]], info, pose); Q[i] = p; S[i] = to(p); }
  for (let t = 0; t < m.idx.length; t += 3) {
    const [a, b, c] = [m.idx[t], m.idx[t + 1], m.idx[t + 2]], A = S[a], B = S[b], C = S[c], ar = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (!(ar < 0) && !(m.rig[a * 4 + 3] === 2)) continue; if (!ar) continue;
    const u = [0, 1, 2].map((q) => Q[b][q] - Q[a][q]), v = [0, 1, 2].map((q) => Q[c][q] - Q[a][q]), N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...N) || 1, vw = [-cy, 0, sy];
    const g = 0.35 + 0.65 * Math.max(0, (N[0] * (vw[0] * 0.55) + N[1] * 0.75 + N[2] * 0.3) / l), x0 = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))), x1 = Math.min(W - 1, Math.ceil(Math.max(A[0], B[0], C[0]))), y0 = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))), y1 = Math.min(H - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const w1 = ((x - A[0]) * (C[1] - A[1]) - (y - A[1]) * (C[0] - A[0])) / ar, w2 = ((B[0] - A[0]) * (y - A[1]) - (B[1] - A[1]) * (x - A[0])) / ar, w0 = 1 - w1 - w2; if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue;
      const z = w0 * A[2] + w1 * B[2] + w2 * C[2], i = y * W + x; if (z <= zb[i]) continue;
      const id = m.rig[a * 4 + 3], tu = w0 * m.uv[a * 2] + w1 * m.uv[b * 2] + w2 * m.uv[c * 2], tv = w0 * m.uv[a * 2 + 1] + w1 * m.uv[b * 2 + 1] + w2 * m.uv[c * 2 + 1]; let rgb = [190, 185, 175];
      if (id === 5) rgb = tv > 0.5 ? [150 - 80 * tu, 24, 30] : [205 - 150 * tu, 120 - 100 * tu, 115 - 95 * tu];
      else if (m.tex && !flat) { const px = Math.min(m.tex.w - 1, Math.max(0, Math.floor((tu - Math.floor(tu)) * m.tex.w))), py = Math.min(m.tex.h - 1, Math.max(0, Math.floor((tv - Math.floor(tv)) * m.tex.h))), o = (py * m.tex.w + px) * 4; if (id === 2 && m.tex.data[o + 3] < 90) continue; rgb = [m.tex.data[o], m.tex.data[o + 1], m.tex.data[o + 2]]; }
      zb[i] = z; const sh = flat ? g : 0.45 + 0.55 * g; for (let q = 0; q < 3; q++) col[i * 3 + q] = Math.min(255, rgb[q] * sh);
    }
  }
  const dot = (x, y, c, r = 1) => { for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { const X = Math.round(x) + i, Y = Math.round(y) + j; if (X >= 0 && Y >= 0 && X < W && Y < H) for (let q = 0; q < 3; q++) col[(Y * W + X) * 3 + q] = c[q]; } };
  if (grid) for (let a = -200; a <= 200; a++) { const v = a * grid, s = to([0, 0, v]), r = to([0, v, 0]), big = a % 5 === 0; for (let q = 0; q < W; q += big ? 2 : 6) { if (s[0] >= 0 && s[0] < W) dot(s[0], q, big ? [255, 80, 80] : [160, 160, 160], 0); if (r[1] >= 0 && r[1] < H) dot(q, r[1], big ? [80, 200, 255] : [160, 160, 160], 0); } }
  for (const [L, c] of lines) for (let i = 0; i + 1 < L.length; i++) for (let q = 0; q <= 40; q++) { const s = to([-cm, L[i][1] + (L[i + 1][1] - L[i][1]) * q / 40, L[i][0] + (L[i + 1][0] - L[i][0]) * q / 40]); dot(s[0], s[1], c, 0); }
  if (hinge) dot(...to([-cm, hinge[1], hinge[0]]).slice(0, 2), [255, 255, 0], 2);
  return { input: Buffer.from(col), raw: { width: W, height: H, channels: 3 } };
}
export async function sheet(tiles, cols, size, out) { fs.mkdirSync(path.dirname(out), { recursive: true }); await sharp({ create: { width: cols * size, height: Math.ceil(tiles.length / cols) * size, channels: 3, background: '#222' } }).composite(tiles.map((t, i) => ({ ...t, left: (i % cols) * size, top: Math.floor(i / cols) * size }))).jpeg({ quality: 90 }).toFile(out); }
export const POSES = [['side', [0.02, 0.02, 0, 0]], ['side', [0.35, 0.18, 0.5, 0.4]], ['side', [0.66, 0.1, 1, 1]], ['tq', [0.66, 0.38, 1, 1]], ['below', [0.02, 0.38, 0.3, 0]], ['front', [0.66, 0.38, 1, 1]], ['back', [0.02, 0.38, 0.3, 0]]];

if (process.argv[1] === import.meta.filename) {
  const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}`)); return a ? (a.includes('=') ? a.split('=')[1] : true) : d; }, ids = process.argv.slice(2).filter((a) => !a.startsWith('--')), man = JSON.parse(fs.readFileSync(path.join(CRE, 'manifest.json'))), tiles = [], S = +arg('size', 300);
  for (const id of ids) {
    const row = id.includes(':') ? ((g, k) => g[k] ?? g.strains[k])(man.guppy.guppy, id.split(':')[1]) : man[id], m = await readFish(id.endsWith('.glb') ? path.resolve(id) : path.join(CRE, row.file)); let z1 = -1e9, z0 = 1e9, y = 0; for (let i = 2; i < m.pos.length; i += 3) { if (m.pos[i] > z1) { z1 = m.pos[i]; y = m.pos[i - 1]; } z0 = Math.min(z0, m.pos[i]); }
    const cm = (z1 - z0) * +arg('part', 0.3), at = [z1 - cm * 0.42, y - cm * 0.03], info = row?.finish?.head ?? row?.head;
    if (arg('grid')) { console.log(id, 'nose z', z1.toFixed(3), 'y', y.toFixed(3), 'across', cm.toFixed(2)); tiles.push(drawHead(m, { size: S, cm, at, grid: +arg('grid') === 1 || arg('grid') === true ? cm / 20 : +arg('grid') })); }
    else for (const [view, pose] of POSES) tiles.push(drawHead(m, { size: S, view, pose, info, cm, at, flat: !!arg('flat') }));
  }
  await sheet(tiles, arg('grid') ? Math.min(+arg('cols', 3), ids.length) : POSES.length, S, arg('out', 'test-output/fish/headview.jpg'));
}
