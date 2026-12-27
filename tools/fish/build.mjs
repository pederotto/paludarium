#!/usr/bin/env node
// Builds the small fish the game makes itself (tools/fish/species.mjs) as models with painted skins: <id>.glb with its pictures, <id>.lo.glb (shape
// only, it borrows the pictures) and the manifest key.
//   node tools/fish/build.mjs [ids…] [--size=1024] [--png] [--dry]      --png: the three pictures to test-output/fish/; --dry: write nothing the game reads
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { Document, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { buildMesh } from './shape.mjs';
import { paintAtlas } from './paint.mjs';
import { cutHead } from './headcut.mjs';
import { builtHead } from './heads.mjs';
import { SPECIES, LAYOUT } from './species.mjs';

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}`)); return a ? (a.includes('=') ? a.split('=')[1] : true) : d; };
const ids = process.argv.slice(2).filter((a) => !a.startsWith('--')), SIZE = +arg('size', 1024), OUT = path.resolve(import.meta.dirname, '../../public/assets/creatures'), PNG = path.resolve(import.meta.dirname, '../../test-output/fish');
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

async function write(file, m, pics) {
  const doc = new Document(), buf = doc.createBuffer(), acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buf);
  const mat = doc.createMaterial('skin').setRoughnessFactor(1).setMetallicFactor(1);
  if (pics) {
    doc.createExtension(EXTTextureWebP).setRequired(true);
    const tex = (name, data) => doc.createTexture(name).setMimeType('image/webp').setImage(data);
    mat.setBaseColorTexture(tex('colour', pics.col)).setNormalTexture(tex('normal', pics.nrm)).setMetallicRoughnessTexture(tex('surface', pics.srf));
  }
  const prim = doc.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR', m.pos.length / 3 < 65535 ? new Uint16Array(m.idx) : m.idx))
    .setAttribute('POSITION', acc('VEC3', m.pos.map((v) => v / 100))).setAttribute('NORMAL', acc('VEC3', m.nor)).setAttribute('TEXCOORD_0', acc('VEC2', m.uv))
    .setAttribute('_RIG', acc('VEC4', m.rig.map((v, i) => (i % 4 === 1 ? v / 32 : i % 4 === 3 ? v / 8 : v))));                       // (render/creatures/glb.js bakedRig: leg id / rigLeg, material id / 8)
  if (m.head) prim.setAttribute('_HEAD', acc('VEC4', m.head));
  doc.createScene().addChild(doc.createNode('fish').setMesh(doc.createMesh('fish').addPrimitive(prim)));
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14, quantizeGeneric: 16, pattern: /^(POSITION|NORMAL|TEXCOORD)(_\d+)?$/ }));
  await io.write(file, doc);
  return fs.statSync(file).size;
}

// Several fish at once, each in its own process (a third of the time); this one alone writes the manifest.
const list = ids.length ? ids : Object.keys(SPECIES), child = arg('child');
if (list.length > 1 && !child) {
  const { spawn } = await import('node:child_process'), flags = process.argv.slice(2).filter((a) => a.startsWith('--')), got = {}; let next = 0;
  const one = async () => { while (next < list.length) { const id = list[next++]; await new Promise((done) => { let out = ''; const c = spawn(process.execPath, [import.meta.filename, id, ...flags, '--child'], { stdio: ['ignore', 'pipe', 'pipe'] }); c.stdout.on('data', (d) => (out += d)); c.stderr.on('data', (d) => (out += d)); c.on('close', (code) => { const m = out.match(/^@@(.*)$/m); if (m) got[id] = JSON.parse(m[1]); if (code) { process.exitCode = 1; console.log(out); } else console.log(out.split('\n').filter((l) => l.startsWith(id)).join('\n')); done(); }); }); } };
  await Promise.all([one(), one(), one(), one()]);
  if (!arg('dry')) save(got);
  process.exit();
}
function save(entries) {
  const file = path.join(OUT, 'manifest.json'), man = { ...JSON.parse(fs.readFileSync(file, 'utf8')), ...entries }, SK = [];
  if (entries.betta) man['betta:red'] = { ...entries.betta };                                                             // (the plain betta is the red one: same files)
  fs.writeFileSync(file, JSON.stringify(man, (k, v) => (k === 'skeleton' && v && typeof v === 'object' ? `@@skeleton${SK.push(v) - 1}@@` : v), 1).replace(/"@@skeleton(\d+)@@"/g, (_, i) => JSON.stringify(SK[+i])));
}
const manifest = {};
for (const id of list) {
  const sp = SPECIES[id]; if (!sp) { console.error(`no species ${id}`); process.exitCode = 1; continue; }
  const t0 = Date.now(), rects = LAYOUT[sp.layout ?? 'small'], long = sp.layout === 'long';
  const whole = buildMesh(sp, rects, { rings: 64, seg: 40, ray: 16, out: long ? 16 : 9 }), hi = cutHead(whole, builtHead(sp, whole.body)), lo = buildMesh(sp, rects, { rings: 26, seg: 18, ray: 7, out: long ? 8 : 4, eyeSeg: 10 });
  const A = paintAtlas(sp, hi, rects, SIZE), raw = (d, channels) => sharp(Buffer.from(d.buffer), { raw: { width: SIZE, height: SIZE, channels } });
  const name = id.replace(':', '-');
  if (arg('png')) { fs.mkdirSync(PNG, { recursive: true }); await raw(A.col, 4).png().toFile(path.join(PNG, `${name}-colour.png`)); await raw(A.nrm, 3).png().toFile(path.join(PNG, `${name}-normal.png`)); await raw(A.srf, 3).png().toFile(path.join(PNG, `${name}-surface.png`)); }
  const pics = { col: await raw(A.col, 4).webp({ quality: 88, alphaQuality: 92, smartSubsample: true }).toBuffer(), nrm: await raw(A.nrm, 3).webp({ quality: 86, smartSubsample: true }).toBuffer(), srf: await raw(A.srf, 3).resize(SIZE / 2).webp({ quality: 84, smartSubsample: true }).toBuffer() };
  const eyes = hi.eyes.map((e) => ({ ...e, c: e.c.map((v) => +v.toFixed(4)), r: +e.r.toFixed(4) }));
  let b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let i = 0; i < hi.pos.length; i++) { b[i % 3] = Math.min(b[i % 3], hi.pos[i]); b[3 + (i % 3)] = Math.max(b[3 + (i % 3)], hi.pos[i]); }
  if (arg('dry')) { console.log(id, 'hi', hi.pos.length / 3, 'lo', lo.pos.length / 3, `${Date.now() - t0} ms`); continue; }
  const s1 = await write(path.join(OUT, `${name}.glb`), hi, pics), s2 = await write(path.join(OUT, `${name}.lo.glb`), lo, null);
  manifest[id] = { file: `${name}.glb`, lo: `${name}.lo.glb`, rig: 'baked', rigLeg: 32, built: 'tools/fish/build.mjs', tris: { hi: hi.idx.length / 3, lo: lo.idx.length / 3 }, sizeCm: [0, 1, 2].map((k) => +(b[3 + k] - b[k]).toFixed(2)), finish: { fishSkin: 1, finAlpha: 1, finOpacity: 1, grainAmt: 0, tone: 0, ...sp.finish, eyes, head: hi.headInfo } };
  console.log(`${id}: hi ${hi.pos.length / 3} verts ${(s1 / 1024).toFixed(0)} KB, lo ${lo.pos.length / 3} verts ${(s2 / 1024).toFixed(0)} KB, pictures ${Object.values(pics).map((p) => (p.length / 1024).toFixed(0)).join('+')} KB, ${Date.now() - t0} ms`);
}
if (child) console.log('@@' + JSON.stringify(manifest[list[0]])); else if (!arg('dry')) save(manifest);
