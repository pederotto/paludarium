// The room's pictures (art-src/room/room.py renders them, four times too dark so that lamps and lit windows keep their strength) made
// into what the game loads: node tools/room/pack.mjs [names]
//   title.webp                  the title screen's view, sharp
//   day.webp dusk.webp glow.webp  the view all round from the tank's place, out of focus as a lens focused on the tank sees it: a round
//                               lens blur in linear light, so a lamp becomes a disc and not a smudge
//   wood.webp                   the stand's veneer
import sharp from 'sharp';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
const src = (n) => path.join(root, 'art-src/room/out', n + '.png'), out = (n) => path.join(root, 'public/assets/room', n + '.webp');
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4), enc = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
// Above 0.8 white rolls off instead of clipping: a lit window keeps its colour.
const roll = (v) => (v < 0.8 ? v : 0.8 + 0.2 * (1 - Math.exp(-(v - 0.8) / 0.9)));

async function read(n, w) {
  const { data, info } = await sharp(src(n)).removeAlpha().resize(w ? { width: w } : undefined).toColourspace('rgb16').raw({ depth: 'ushort' }).toBuffer({ resolveWithObject: true });
  const u = new Uint16Array(data.buffer, data.byteOffset, data.length / 2), f = new Float32Array(u.length);
  for (let i = 0; i < f.length; i++) f[i] = lin(u[i] / 65535) * 4;
  return { f, w: info.width, h: info.height };
}
async function write(n, { f, w, h }, q) {
  const b = Buffer.alloc(f.length);
  // a grain of noise below one step: these are dark, soft pictures, and eight bits would show as bands
  for (let i = 0; i < f.length; i++) b[i] = Math.max(0, Math.min(255, Math.floor(enc(roll(f[i])) * 255 + Math.random())));
  await sharp(b, { raw: { width: w, height: h, channels: 3 } }).webp({ quality: q, effort: 6 }).toFile(out(n));
  console.log(n, w + 'x' + h);
}
// A disc `deg` across, the same angle everywhere: wider in pixels toward the poles of the picture.
function lens({ f, w, h }, deg) {
  const o = new Float32Array(f.length), ry = (deg / 360) * w / 2;
  for (let y = 0; y < h; y++) {
    const lat = ((y + 0.5) / h - 0.5) * Math.PI, sx = Math.min(5, 1 / Math.max(0.15, Math.cos(lat))), tap = [];
    for (let dy = -Math.ceil(ry); dy <= ry; dy++) { const half = Math.sqrt(Math.max(0, ry * ry - dy * dy)) * sx; for (let dx = -Math.floor(half); dx <= half; dx++) tap.push([dx, dy]); }
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0;
      for (const [dx, dy] of tap) { const i = (Math.max(0, Math.min(h - 1, y + dy)) * w + ((x + dx + w) % w)) * 3; r += f[i]; g += f[i + 1]; b += f[i + 2]; }
      const i = (y * w + x) * 3, k = 1 / tap.length; o[i] = r * k; o[i + 1] = g * k; o[i + 2] = b * k;
    }
  }
  return { f: o, w, h };
}
const names = process.argv.slice(2);
for (const n of names.length ? names : ['title', 'day', 'dusk', 'glow', 'wood']) {
  if (n === 'title') {
    // The lit window across the street that stands right behind the game's name is put out (a pale square behind the P).
    const p = await read(n), k = p.w / 1600;
    for (let y = Math.round(382 * k); y < 427 * k; y++) for (let x = Math.round(384 * k); x < 426 * k; x++) for (let c = 0; c < 3; c++) { const i = (y * p.w + x) * 3 + c; p.f[i] = Math.min(p.f[i], 0.0035); }
    await write(n, p, 86);
  }
  else if (n === 'wood') { await sharp(src(n)).removeAlpha().webp({ quality: 84 }).toFile(out(n)); console.log(n); }
  else await write(n, lens(await read(n, 1536), 2.4), 88);
}
