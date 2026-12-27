// Pictures side by side in one sheet:  node tools/fish/sheet.mjs out.jpg columns width height a.png b.png …
import sharp from 'sharp';
const [out, cols, w, h, ...files] = process.argv.slice(2), C = +cols, W = +w, H = +h;
const tiles = await Promise.all(files.map(async (f, i) => ({ input: await sharp(f).resize(W, H, { fit: 'cover' }).toBuffer(), left: (i % C) * W, top: Math.floor(i / C) * H })));
await sharp({ create: { width: C * W, height: Math.ceil(files.length / C) * H, channels: 3, background: '#222' } }).composite(tiles).jpeg({ quality: 88 }).toFile(out);
