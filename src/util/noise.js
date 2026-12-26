// Tileable noise fields, generated on the CPU into typed arrays. No scene, no DOM: Node tests check their statistics.
//
// The glass's dew (engine/stage.js) used to evaluate two 3D Worley fields and a simplex noise in the fragment shader, for every
// fragment of the big panes, and that cost about half of a frame on a retina screen. The pattern never changes (only how much
// of it shows), so it is baked once into textures that tile.

// A well-mixed 32-bit integer hash of three integers (Wang/Jenkins style), as a float in 0..1.
function hash3i(x, y, z, seed) {
  let h = (Math.imul(x, 0x27d4eb2d) ^ Math.imul(y, 0x165667b1) ^ Math.imul(z, 0x9e3779b1) ^ Math.imul(seed, 0x85ebca6b)) | 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

// Distance to the nearest of a set of jittered points, one in every cell of a 3D grid (a Worley/cellular F1 field), on the
// plane z = 0 and periodic in x and y: `cells` cells to a period, `size` x `size` texels. Distances are in cell units.
// Taking the plane out of a 3D field (not a 2D field) gives beads of all sizes, as a 3D noise sliced by a pane did.
// Returns a generator that fills `out` (Float32Array, size*size) a few rows at a time and yields after each batch, so a
// caller can spread the work over frames; run it to completion with `for (const _ of gen);`.
export function* worleyPlane(out, size, cells, seed = 1, rowsPerBatch = 16) {
  // The jittered point of every cell (in x, y, and three z layers: -1, 0, 1).
  const pts = new Float32Array(cells * cells * 3 * 3);
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) for (let k = 0; k < 3; k++) {
    const o = ((j * cells + i) * 3 + k) * 3;
    pts[o] = hash3i(i, j, k - 1, seed); pts[o + 1] = hash3i(i, j, k - 1, seed + 101); pts[o + 2] = hash3i(i, j, k - 1, seed + 211);
  }
  const wrap = (v) => ((v % cells) + cells) % cells;
  for (let y0 = 0; y0 < size; y0 += rowsPerBatch) {
    for (let y = y0; y < Math.min(size, y0 + rowsPerBatch); y++) {
      const v = ((y + 0.5) / size) * cells, cj = Math.floor(v);
      for (let x = 0; x < size; x++) {
        const u = ((x + 0.5) / size) * cells, ci = Math.floor(u);
        let best = 1e9;
        for (let dj = -1; dj <= 1; dj++) {
          const nj = cj + dj, wj = wrap(nj);
          for (let di = -1; di <= 1; di++) {
            const ni = ci + di, base = (wj * cells + wrap(ni)) * 9;
            const dx = ni + pts[base] - u, dy = nj + pts[base + 1] - v;
            const d2xy = dx * dx + dy * dy;
            for (let k = 0; k < 3; k++) {
              const dz = (k - 1) + pts[base + k * 3 + 2];   // layer k - 1, jittered; the plane is z = 0
              const d2 = d2xy + dz * dz;
              if (d2 < best) best = d2;
            }
          }
        }
        out[y * size + x] = Math.sqrt(best);
      }
    }
    yield;
  }
}

// Smooth gradient noise in about -1..1, periodic in x and y: `cells` lattice cells to a period, `size` x `size` texels.
export function* perlinPlane(out, size, cells, seed = 1, rowsPerBatch = 32) {
  const gx = new Float32Array(cells * cells), gy = new Float32Array(cells * cells);
  for (let n = 0; n < cells * cells; n++) { const a = hash3i(n % cells, (n / cells) | 0, 7, seed) * Math.PI * 2; gx[n] = Math.cos(a); gy[n] = Math.sin(a); }
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  for (let y0 = 0; y0 < size; y0 += rowsPerBatch) {
    for (let y = y0; y < Math.min(size, y0 + rowsPerBatch); y++) {
      const v = (y / size) * cells, j0 = Math.floor(v), fy = v - j0, j1 = (j0 + 1) % cells, sv = fade(fy);
      for (let x = 0; x < size; x++) {
        const u = (x / size) * cells, i0 = Math.floor(u), fx = u - i0, i1 = (i0 + 1) % cells, su = fade(fx);
        const g = (i, j, dx, dy) => gx[j * cells + i] * dx + gy[j * cells + i] * dy;
        const a = g(i0, j0, fx, fy), b = g(i1, j0, fx - 1, fy), c = g(i0, j1, fx, fy - 1), d = g(i1, j1, fx - 1, fy - 1);
        out[y * size + x] = (a + (b - a) * su + (c + (d - c) * su - (a + (b - a) * su)) * sv) * 1.41;   // x1.41: gradient noise spans about +-0.7
      }
    }
    yield;
  }
}

// Improved Perlin gradient noise in 3D, periodic with `cells` lattice cells in each direction, sampled on a `size`^3 grid
// (x fastest). It is the noise MaterialX's mx_noise_float evaluates per fragment (same gradient set, quintic fade, the
// same 0.982 scale, so the same range and spread), with its own hash: render/noise3.js samples this volume instead of
// evaluating the noise in the shader. A generator like the others: it yields after each z slice.
export function* perlinVolume(out, size, cells, seed = 1) {
  const n3 = cells * cells * cells, hs = new Uint8Array(n3);
  for (let k = 0; k < cells; k++) for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) hs[(k * cells + j) * cells + i] = (hash3i(i, j, k, seed) * 4294967296) & 15;
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  // MaterialX's gradient: the 12 cube edges plus 4 repeats, picked by the low four bits of the hash.
  const grad = (h, x, y, z) => { const u = h < 8 ? x : y, v = h < 4 ? y : h === 12 || h === 14 ? x : z; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };
  const step = cells / size;
  for (let z = 0; z < size; z++) {
    const w = z * step, k0 = Math.floor(w), fz = w - k0, k1 = (k0 + 1) % cells, sw = fade(fz);
    for (let y = 0; y < size; y++) {
      const v = y * step, j0 = Math.floor(v), fy = v - j0, j1 = (j0 + 1) % cells, sv = fade(fy);
      for (let x = 0; x < size; x++) {
        const u = x * step, i0 = Math.floor(u), fx = u - i0, i1 = (i0 + 1) % cells, su = fade(fx);
        const h = (i, j, k) => hs[(k * cells + j) * cells + i];
        const lerp = (a, b, t) => a + (b - a) * t;
        const x00 = lerp(grad(h(i0, j0, k0), fx, fy, fz), grad(h(i1, j0, k0), fx - 1, fy, fz), su);
        const x10 = lerp(grad(h(i0, j1, k0), fx, fy - 1, fz), grad(h(i1, j1, k0), fx - 1, fy - 1, fz), su);
        const x01 = lerp(grad(h(i0, j0, k1), fx, fy, fz - 1), grad(h(i1, j0, k1), fx - 1, fy, fz - 1), su);
        const x11 = lerp(grad(h(i0, j1, k1), fx, fy - 1, fz - 1), grad(h(i1, j1, k1), fx - 1, fy - 1, fz - 1), su);
        out[(z * size + y) * size + x] = 0.982 * lerp(lerp(x00, x10, sv), lerp(x01, x11, sv), sw);
      }
    }
    yield;
  }
}

// The noise the materials read (render/noise3.js: 64^3, 8 lattice cells, seed 7), for code that has to know what a shader shows at a point.
export const NOISE_SIZE = 64, NOISE_CELLS = 8;
let field = null;
export function noiseField() {
  if (!field) { field = new Float32Array(NOISE_SIZE ** 3); for (const _ of perlinVolume(field, NOISE_SIZE, NOISE_CELLS, 7)) { /* all at once: about 30 ms */ } }
  return field;
}
export function noiseAt(x, y, z) {
  const f = noiseField(), n = NOISE_SIZE, m = n - 1, k = n / NOISE_CELLS, u = x * k - 0.5, v = y * k - 0.5, w = z * k - 0.5;       // (texel centres, as the texture unit reads them)
  const i = Math.floor(u), j = Math.floor(v), l = Math.floor(w), a = u - i, b = v - j, c = w - l, at = (p, q, r) => f[(((l + r) & m) * n + ((j + q) & m)) * n + ((i + p) & m)];
  const row = (q, r) => at(0, q, r) * (1 - a) + at(1, q, r) * a, slab = (r) => row(0, r) * (1 - b) + row(1, r) * b;
  return slab(0) * (1 - c) + slab(1) * c;
}

// float -> IEEE half float bits (for textures: WebGPU can filter 16-bit floats everywhere).
const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer);
export function toHalf(v) {
  f32[0] = v;
  const x = u32[0], sign = (x >>> 16) & 0x8000, e = ((x >>> 23) & 0xff) - 127 + 15, m = x & 0x7fffff;
  if (e <= 0) return e < -10 ? sign : sign | ((m | 0x800000) >> (14 - e));
  if (e >= 31) return sign | 0x7c00;
  return sign | (e << 10) | (m >> 13);
}
