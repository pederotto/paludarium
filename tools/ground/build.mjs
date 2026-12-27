#!/usr/bin/env node
// The pictures of the ground (public/assets/ground/g_*.webp): colour, and in the alpha channel the height (0.25 a gap between grains … 1 the top
// of a stone), which the terrain material uses for relief and to let one ground run between the stones of the next (render/shaders.js).
//   sands    built grain by grain at true size: a 6 cm tile is 512 px, so half a millimetre is four pixels. Grain sizes and minerals per sand below.
//   soils    built crumb by crumb, strand by strand (SOIL below).
//   others   the real photographs the game already has (Poly Haven CC0, SeedThree MIT; CREDITS.md), brought to the wet or dry colour of that ground.
// They replace thirteen pictures cut from the colour maps of generated landscape models: those maps are patchworks, and a tile of one is a quilt of
// rectangles (25 Dec 2026; kept in art-src/ground-retired/).
//   node tools/ground/build.mjs [names…] [--sheet=<png>]
import fs from 'node:fs';
import sharp from 'sharp';

const OUT = 'public/assets/ground', SRC = ['public/assets/ground', 'art-src/ground-retired'], N = 512;
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }, srgb = (c) => { c = Math.min(1, Math.max(0, c)); return 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055); };
const hex = (h) => [lin(h >> 16), lin((h >> 8) & 255), lin(h & 255)], sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s + 1, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
// value noise that repeats after `per` cells
const noise = (x, y, per, s) => { const i = Math.floor(x), j = Math.floor(y), u = sm(0, 1, x - i), v = sm(0, 1, y - j), w = (a) => ((a % per) + per) % per, h = (a, b) => hash(w(a), w(b), s); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v; };

// One layer of grains over [r, g, b, height]: `cell` px between grains (N must divide by it), `keep` the share of places that hold one, `lift` the
// height it stands at. minerals: [share, colour, how much light passes into it (its shading softens)].
function grains(buf, { cell, keep = 1, lift = 0, minerals, seed, light = [-0.5, -0.62, 0.6] }) {
  const per = N / cell, G = [];
  for (let j = 0; j < per; j++) for (let i = 0; i < per; i++) {
    let q = hash(i, j, seed + 5), m = minerals[0]; for (const o of minerals) { if (q < o[0]) { m = o; break; } q -= o[0]; }
    const t = 0.8 + 0.4 * hash(i, j, seed + 6), a = hash(i, j, seed + 7) * Math.PI;
    G.push({ on: hash(i, j, seed + 1) < keep, x: hash(i, j, seed + 2), y: hash(i, j, seed + 3), r: 0.5 + 0.28 * hash(i, j, seed + 4), c: m[1].map((v) => v * t), glass: m[2], ca: Math.cos(a), sa: Math.sin(a), e: 0.72 + 0.28 * hash(i, j, seed + 8), h: hash(i, j, seed + 9), tx: hash(i, j, seed + 10) - 0.5, ty: hash(i, j, seed + 11) - 0.5 });
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = (x + 0.5) / cell, v = (y + 0.5) / cell, I = Math.floor(u), J = Math.floor(v); let best = null, top = -1, bx = 0, by = 0, bd = 0;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const g = G[((J + b + per) % per) * per + ((I + a + per) % per)]; if (!g.on) continue;
      const dx = u - (I + a + g.x), dy = v - (J + b + g.y), px = dx * g.ca + dy * g.sa, py = (-dx * g.sa + dy * g.ca) / g.e, d = Math.hypot(px, py) * 0.55 + Math.max(Math.abs(px), Math.abs(py)) * 0.45;       // (between round and squared: worn quartz)
      if (d > g.r) continue; const h = Math.sqrt(1 - (d / g.r) ** 2) * 0.6 + g.h * 0.4; if (h > top) { top = h; best = g; bx = dx / g.r; by = dy / g.r; bd = d / g.r; }
    }
    if (!best) continue;
    const nz = Math.sqrt(Math.max(0.05, 1 - bd * bd * 0.8)), l = Math.max(0, (bx + best.tx * 0.5) * light[0] + (by + best.ty * 0.5) * light[1] + nz * light[2]) / 0.9;
    const s = 0.62 + 0.45 * l * (1 - best.glass * 0.5) + best.glass * 0.12 * sm(0.4, 0.9, bx * 0.6 + by * 0.6), rim = 1 - 0.35 * sm(0.75, 1, bd), o = (y * N + x) * 4;
    for (let c = 0; c < 3; c++) buf[o + c] = best.c[c] * s * rim; buf[o + 3] = Math.min(1, lift + (1 - lift) * top);
  }
}
const quartz = (dark, stain) => [[0.46, hex(0xcfc4ae), 0.8], [0.2, hex(0xbcae94), 0.5], [0.12 + stain, hex(0xd0a878), 0.4], [0.1, hex(0xc4a48c), 0.2], [0.06, hex(0xa8a098), 0.3], [dark, hex(0x4a4038), 0], [1, hex(0xd9d0bd), 0.9]];
const SAND = {
  // White quartz sand of rivers and planted tanks: 0.3 to 0.8 mm, a scatter of 1.5 mm grains.
  g_sand_quartz: { gap: hex(0x6e6250), layers: [{ cell: 4, minerals: quartz(0.03, 0.03), seed: 11 }, { cell: 8, keep: 0.2, lift: 0.3, minerals: quartz(0.06, 0.06), seed: 31 }, { cell: 16, keep: 0.03, lift: 0.5, minerals: quartz(0.1, 0.1), seed: 51 }], drift: 0.06 },
  // Brown river sand of streams in the forest: more iron stain, more dark grains, a coarser scatter.
  g_sand_river: { gap: hex(0x4a3c2c), layers: [{ cell: 4, minerals: [[0.34, hex(0xa39478), 0.6], [0.3, hex(0x957650), 0.3], [0.2, hex(0x7c654b), 0.2], [0.12, hex(0x5c5046), 0], [1, hex(0xb5a88e), 0.8]], seed: 17 }, { cell: 8, keep: 0.3, lift: 0.3, minerals: quartz(0.12, 0.16), seed: 37 }, { cell: 16, keep: 0.06, lift: 0.5, minerals: quartz(0.2, 0.16), seed: 57 }], drift: 0.08 },
  // Fine desert sand, every grain with a skin of iron oxide.
  g_sand_desert: { gap: hex(0x7a5230), layers: [{ cell: 4, minerals: [[0.5, hex(0xd8a468), 0.3], [0.3, hex(0xc88c50), 0.2], [0.15, hex(0xe6c490), 0.5], [1, hex(0x7a5038), 0]], seed: 13 }], drift: 0.05 },
};
function sand({ gap, layers, drift }) {
  const buf = new Float32Array(N * N * 4); for (let i = 0; i < N * N; i++) { buf[i * 4] = gap[0]; buf[i * 4 + 1] = gap[1]; buf[i * 4 + 2] = gap[2]; }
  for (const l of layers) grains(buf, l);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const n = noise(x / 128, y / 128, N / 128, 71) * 0.6 + noise(x / 32, y / 32, N / 32, 72) * 0.4, k = 1 + drift * (n - 0.5) * 2; const o = (y * N + x) * 4; for (let c = 0; c < 3; c++) buf[o + c] *= k; }
  return buf;
}

// A photograph as another ground: its light and dark kept (in the logarithm, times `contrast`), its mean brought to `mean`, its own hues kept by `hue`.
const PHOTO = {
  g_gravel_grey: { from: 'gravel.jpg', hue: 1 },
  g_gravel_river: { from: 'gravel.jpg', mean: 0x8c7f70, contrast: 0.95, hue: 0.9, warm: 0.5 },
  g_scree_lime: { from: 'gravel.jpg', mean: 0x8c8a82, contrast: 0.9, hue: 0.4 },
  g_scree_sandstone: { from: 'gravel.jpg', mean: 0xa8794e, contrast: 0.9, hue: 0.5 },
  g_rock_mossy: { from: 'mossy_rock.jpg', hue: 1 },
  g_rock_lime: { from: 'rock.jpg', mean: 0x7c7a70, contrast: 1.05, hue: 0.8 },
  g_rock_sandstone: { from: 'cliff_side.jpg', mean: 0xa8804e, contrast: 0.8, hue: 0.6 },
  g_stone_lichen: { from: 'lichen_rock.jpg', hue: 1 },
  g_stone_dark: { from: 'rock.jpg', mean: 0x4c4a48, contrast: 1.1, hue: 0.8 },
  g_stone_red: { from: 'cliff_side.jpg', mean: 0x7c4028, contrast: 0.95, hue: 0.6 },
};
async function photo({ from, mean, contrast = 1, hue, warm = 0 }) {
  const f = SRC.map((d) => `${d}/${from}`).find((p) => fs.existsSync(p)), { data } = await sharp(f).removeAlpha().resize(N, N, { kernel: 'cubic' }).raw().toBuffer({ resolveWithObject: true });
  const buf = new Float32Array(N * N * 4), L = new Float32Array(N * N), m = [0, 0, 0]; let ml = 0;
  for (let i = 0; i < N * N; i++) { const r = lin(data[i * 3]), g = lin(data[i * 3 + 1]), b = lin(data[i * 3 + 2]); buf[i * 4] = r; buf[i * 4 + 1] = g; buf[i * 4 + 2] = b; m[0] += r; m[1] += g; m[2] += b; L[i] = Math.log(0.3 * r + 0.59 * g + 0.11 * b + 0.004); ml += L[i]; }
  ml /= N * N; for (let c = 0; c < 3; c++) m[c] /= N * N; const lm = 0.3 * m[0] + 0.59 * m[1] + 0.11 * m[2], to = mean === undefined ? null : hex(mean);
  if (to) for (let i = 0; i < N * N; i++) {
    const k = Math.exp((L[i] - ml) * contrast), l = 0.3 * buf[i * 4] + 0.59 * buf[i * 4 + 1] + 0.11 * buf[i * 4 + 2] + 1e-4, w = warm * (hash(i % N >> 4, i / N >> 4, 9) - 0.5) * 0.1;
    for (let c = 0; c < 3; c++) { const own = (buf[i * 4 + c] / l) / (m[c] / lm); buf[i * 4 + c] = to[c] * k * (1 + (own - 1) * hue) * (1 + w * (1 - c)) * 0.95; }
  }
  // Height: what is lighter than its surroundings stands higher, at the size of a stone and of a pebble.
  const g8 = Buffer.alloc(N * N); let lo = 1e9, hi = -1e9; for (const v of L) { lo = Math.min(lo, v); hi = Math.max(hi, v); } for (let i = 0; i < N * N; i++) g8[i] = 255 * (L[i] - lo) / (hi - lo);
  const bl = async (s) => { const pad = Math.ceil(s * 3), P = N + 2 * pad, w = Buffer.alloc(P * P); for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) w[y * P + x] = g8[((y - pad + N) % N) * N + ((x - pad + N) % N)]; return sharp(w, { raw: { width: P, height: P, channels: 1 } }).blur(s).extract({ left: pad, top: pad, width: N, height: N }).toColourspace('b-w').raw().toBuffer(); };   // (b-w: sharp hands one channel back as three otherwise)
  const a = await bl(2.2), b = await bl(14), d = new Float32Array(N * N); let v2 = 0; for (let i = 0; i < N * N; i++) { d[i] = a[i] - b[i]; v2 += d[i] * d[i]; } const sd = Math.sqrt(v2 / (N * N)) || 1;
  for (let i = 0; i < N * N; i++) buf[i * 4 + 3] = Math.min(1, Math.max(0, 0.5 + 0.22 * d[i] / sd));
  return buf;
}

// Cushion moss (Leucobryum and its like: the kind on the scanned rocks and in keepers' tanks), leaf by leaf, seen from above: a 5 cm tile of upright
// shoots packed side by side, each a star of narrow leaves 2 to 3 mm long (field guides: 2 to 4 mm in the small species), its young heart pale, the
// gaps between shoots dark. About 20 shoots a cm2 (an estimate). A first try as a feather moss, flat fronds with leaves in two rows, read as fennel.
const MOSS = { g_moss_cushion: { cell: 21, leaf: [19, 28], low: hex(0x1f2b10), mid: hex(0x55692a), top: hex(0xa3ab5a), old: hex(0x6e6a34), seed: 91 } };
function moss({ cell, leaf, low, mid, top, old, seed }) {
  const buf = new Float32Array(N * N * 4), mix = (a, b, t) => a.map((v, q) => v + (b[q] - v) * t); for (let i = 0; i < N * N; i++) { for (let c = 0; c < 3; c++) buf[i * 4 + c] = low[c] * 0.45; buf[i * 4 + 3] = 0; }
  const put = (x, y, h, c) => { const o = ((((y % N) + N) % N) * N + (((x % N) + N) % N)) * 4; if (h <= buf[o + 3]) return; buf[o] = c[0]; buf[o + 1] = c[1]; buf[o + 2] = c[2]; buf[o + 3] = h; };
  // a leaf from the shoot's heart outward: widest a third of the way, hollow like a gutter (one edge lit, the other shaded), falling away toward its tip
  const blade = (x, y, a, len, wide, z, fall, col, bright) => {
    const ca = Math.cos(a), sa = Math.sin(a), R = Math.ceil(len + 2);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) {
      const u = (i * ca + j * sa) / len, v = -i * sa + j * ca; if (u < 0 || u > 1) continue;
      const w = wide * (u < 0.35 ? 0.7 + 0.3 * u / 0.35 : ((1 - u) / 0.65) ** 0.75) + 0.2; if (Math.abs(v) > w) continue;
      const side = v / w * (sa * 0.6 - ca * 0.75), k = bright * (1 + 0.26 * side) * (0.82 + 0.3 * sm(0, 0.5, Math.abs(v) / w)) * (1.08 - 0.34 * u);
      put(Math.round(x + i), Math.round(y + j), z - fall * u * u, col.map((q) => q * k));
    }
  };
  const per = Math.round(N / cell), step = N / per, list = []; for (let j = 0; j < per; j++) for (let i = 0; i < per; i++) list.push([i, j]);
  for (const [i, j] of list) {
    const r = (k) => hash(i, j, seed + k), x = (i + (j % 2) * 0.5 + 0.7 * r(1)) * step, y = (j + 0.7 * r(2)) * step, z = 0.45 + 0.4 * r(3), L = leaf[0] + (leaf[1] - leaf[0]) * r(4), turn = r(5) * 6.283, tone = 0.72 + 0.5 * r(6), aged = r(7) < 0.025, lx = (r(8) - 0.5) * 0.5, ly = (r(9) - 0.5) * 0.5;
    // three whorls: the lowest spread wide and dark, the heart short, upright and pale
    for (const [n, len, lift, fall, t, from] of [[9, 1, 0, 0.3, 0.25, 0], [8, 0.74, 0.07, 0.2, 0.62, 0.4], [6, 0.42, 0.13, 0.1, 1, 0.2]]) for (let k = 0; k < n; k++) {
      const a = turn + from + (k + 0.35 * hash(i * 64 + k, j, seed + 11)) * 6.283 / n, l = L * len * (0.85 + 0.3 * hash(i * 64 + k, j, seed + 12)) * (1 + lx * Math.cos(a) + ly * Math.sin(a)), c = aged ? old : t < 0.5 ? mix(low, mid, 0.35 + t * 1.3) : mix(mid, top, (t - 0.5) * 1.2);
      blade(x, y, a, l, L * 0.105, z + lift, fall, c, tone * (0.5 + 0.55 * t));
    }
  }
  return buf;
}

// Terrarium soil, bit by bit (27 Dec 2026; before, a photograph of a gravel road tinted olive, red and brown: every bank read as a building site).
// What keepers mix and what lies under a rainforest's litter is alike from above: near-black crumbs of humus, strands of tree fern and coir, chips
// of bark, some charcoal, a few shreds of dead leaf. A 12 cm tile, so 43 pixels are a centimetre. n: how many of each on the tile.
const SOIL = {
  g_soil_forest: { crumb: [0x33271c, 0x241b14, 0x453526], fibre: [0x6a4a30, 0x4e3724], bark: [0x5a4230, 0x3c2c20, 0x745840], leaf: [0x8a6a42, 0x6a4c2e], n: [5200, 620, 170, 26, 40], seed: 201 },
  g_soil_red: { crumb: [0x422a1c, 0x2c1d14, 0x5a3a26], fibre: [0x7a4c2e, 0x54341f], bark: [0x64402a, 0x40291c, 0x7c573c], leaf: [0x966a3c, 0x70452a], n: [5200, 560, 130, 34, 24], seed: 211 },
  g_soil_mud: { crumb: [0x2a221b, 0x1e1814, 0x3a2f25], fibre: [0x4a3828, 0x3a2b1f], bark: [0x46362a, 0x30251c], leaf: [0x5e4a32, 0x48361f], n: [6200, 240, 60, 26, 10], seed: 221 },
  g_soil_dry: { crumb: [0x6e5840, 0x584530, 0x86704f], fibre: [0x8e7450, 0x6e563a], bark: [0x7a6248, 0x5c4834], leaf: [0xa08558, 0x806440], n: [6000, 260, 70, 22, 8], seed: 231 },
};
function soil({ crumb, fibre, bark, leaf, n, seed }) {
  const buf = new Float32Array(N * N * 4), base = hex(crumb[1]); for (let i = 0; i < N * N; i++) for (let c = 0; c < 3; c++) buf[i * 4 + c] = base[c] * 0.3;
  let k = 0; const r = () => hash(k++, seed, seed + 7), pick = (a) => hex(a[Math.min(a.length - 1, (r() * a.length) | 0)]);
  const put = (x, y, h, c, l) => { const o = ((((y % N) + N) % N) * N + (((x % N) + N) % N)) * 4; if (h <= buf[o + 3]) return; for (let q = 0; q < 3; q++) buf[o + q] = c[q] * l; buf[o + 3] = Math.min(1, h); };
  // a crumb: a lump with a rough outline and a grainy face, small ones by far the most
  for (let i = 0; i < n[0]; i++) {
    const x = r() * N, y = r() * N, R = 2 + 9 * r() ** 3.2, z = 0.08 + 0.42 * r() + R * 0.012, c = pick(crumb), t = 0.7 + 0.6 * r(), p = r() * 6.3, w = Math.ceil(R * 1.3), e = 0.75 + 0.25 * r();
    for (let j = -w; j <= w; j++) for (let q = -w; q <= w; q++) {
      const a = Math.atan2(j, q), d = Math.hypot(q, j / e) / (R * (1 + 0.16 * Math.sin(a * 3 + p) + 0.1 * Math.sin(a * 5 + p * 2))); if (d > 1) continue;
      const g = hash((x + q) | 0, (y + j) | 0, seed + 3), nz = Math.sqrt(1 - d * d * 0.85);
      put(Math.round(x + q), Math.round(y + j), z + 0.02 * R * nz, c, t * (0.5 + 0.55 * nz - 0.24 * (q + j) / R) * (0.75 + 0.5 * g));
    }
  }
  // a flat piece: bark (split along its length, ends broken), charcoal (black, blocky) and shreds of leaf (thin, paler)
  const chip = (cols, L0, L1, ratio, z0, streak, lum) => {
    const x = r() * N, y = r() * N, L = L0 + (L1 - L0) * r() ** 1.6, W = L * ratio * (0.7 + 0.6 * r()), a = r() * 6.283, ca = Math.cos(a), sa = Math.sin(a), z = z0 + 0.25 * r(), c = pick(cols), t = lum * (0.75 + 0.5 * r()), tilt = (r() - 0.5) * 0.16, id = (r() * 1e6) | 0, w = Math.ceil(L + W);
    for (let j = -w; j <= w; j++) for (let q = -w; q <= w; q++) {
      const u = (q * ca + j * sa) / L, v = (-q * sa + j * ca) / W, end = 1 - 0.22 * hash(Math.floor(v * 5), id, 5), side = 1 - 0.2 * hash(Math.floor(u * 7), id, 6); if (Math.abs(u) > end || Math.abs(v) > side) continue;
      const line = hash(Math.floor((v + 1) * W * 0.8 + 0.6 * Math.sin(u * 4 + id)), id, 8), edge = Math.max(Math.abs(u) / end, Math.abs(v) / side);
      put(Math.round(x + q), Math.round(y + j), z + tilt * u, c, t * (1 - streak * 0.5 + streak * line) * (1 + 0.18 * (-v * ca + u * sa)) * (edge > 0.86 ? 0.72 : 1));
    }
  };
  for (let i = 0; i < n[2]; i++) chip(bark, 7, 24, 0.42, 0.45, 0.6, 1);
  for (let i = 0; i < n[4]; i++) chip([0x15130f, 0x201c18], 5, 13, 0.75, 0.42, 0.25, 1);
  for (let i = 0; i < n[3]; i++) chip(leaf, 8, 20, 0.6, 0.5, 0.22, 0.95);
  // strands, one or two pixels wide, each a slow curve lying over the rest
  for (let i = 0; i < n[1]; i++) {
    let x = r() * N, y = r() * N, a = r() * 6.283; const L = 14 + 90 * r() ** 2, bend = (r() - 0.5) * 0.06, z = 0.4 + 0.4 * r(), c = pick(fibre), t = 0.6 + 0.7 * r(), wide = r() < 0.25 ? 1 : 0;
    for (let q = 0; q < L; q++) { x += Math.cos(a); y += Math.sin(a); a += bend + (hash(q, i, seed + 9) - 0.5) * 0.14; const h = z - 0.12 * Math.abs(q / L - 0.5); put(Math.round(x), Math.round(y), h, c, t); if (wide) put(Math.round(x - Math.sin(a)), Math.round(y + Math.cos(a)), h - 0.01, c, t * 0.65); }
  }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const o = (y * N + x) * 4, m = 0.8 + 0.4 * noise(x / 64, y / 64, 8, seed + 1); for (let c = 0; c < 3; c++) buf[o + c] *= m; }
  return buf;
}

const want = process.argv.slice(2).filter((a) => !a.startsWith('--')), sheet = process.argv.find((a) => a.startsWith('--sheet='))?.slice(8), tiles = [];
const jobs = [...Object.entries(SOIL).map(([n, s]) => [n, () => soil(s)]), ...Object.entries(SAND).map(([n, s]) => [n, () => sand(s)]), ...Object.entries(PHOTO).map(([n, p]) => [n, () => photo(p)]), ...Object.entries(MOSS).map(([n, m]) => [n, () => moss(m)])].filter(([n]) => !want.length || want.includes(n));
for (const [name, make] of jobs) {
  const buf = await make(), out = Buffer.alloc(N * N * 4), mean = [0, 0, 0];
  for (let i = 0; i < N * N; i++) { for (let c = 0; c < 3; c++) { mean[c] += buf[i * 4 + c]; out[i * 4 + c] = Math.round(srgb(buf[i * 4 + c])); } out[i * 4 + 3] = Math.round(255 * (0.25 + 0.75 * buf[i * 4 + 3])); }
  const f = `${OUT}/${name}.webp`; await sharp(out, { raw: { width: N, height: N, channels: 4 } }).webp({ quality: 76, alphaQuality: 88, smartSubsample: true, effort: 5 }).toFile(f);
  console.log(name.padEnd(20), `${(fs.statSync(f).size / 1024).toFixed(0)} KB`, 'mean reflectance', mean.map((v) => (v / N / N).toFixed(2)).join(' '));
  if (sheet) tiles.push(await sharp(out, { raw: { width: N, height: N, channels: 4 } }).removeAlpha().extract({ left: 0, top: 0, width: 512, height: 512 }).png().toBuffer());
}
if (sheet) await sharp({ create: { width: 4 * 518, height: Math.ceil(tiles.length / 4) * 518, channels: 3, background: '#333' } }).composite(tiles.map((input, i) => ({ input, left: (i % 4) * 518, top: Math.floor(i / 4) * 518 }))).png().toFile(sheet);
