// Gives the scanned (and generated) fish models a mouth and gill covers that open: node tools/fish/cut-scans.mjs [ids] (heads.mjs SCANS says where).
// It always cuts the untouched model, kept in art-src/fish-heads/<id>.glb. When the importer or photo-skin.mjs has written a new model (one without a cut head) that
// one is the new original: run this again after either. Only the near mesh is cut; the far one stays as it is.
import fs from 'node:fs';
import path from 'node:path';
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTTextureWebP } from '@gltf-transform/extensions';
import { meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import { readFish } from './head-view.mjs';
import { cutHead } from './headcut.mjs';
import { scanHead, SCANNED } from './heads.mjs';
import { bendAt } from '../../src/util/fishhead.js';

const CRE = path.resolve(import.meta.dirname, '../../public/assets/creatures'), KEEP = path.resolve(import.meta.dirname, '../../art-src/fish-heads'), MAN = path.join(CRE, 'manifest.json');
await MeshoptEncoder.ready; await MeshoptDecoder.ready; fs.mkdirSync(KEEP, { recursive: true });
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }), heads = {};
for (const id of process.argv.slice(2).length ? process.argv.slice(2) : SCANNED) {
  // (a guppy's models have their rows inside the guppy's: guppy:male, guppy:female, guppy:<strain>)
  const [key, sub] = id.split(':'), row = (man) => (!sub ? man[key] : man[key].guppy[sub] ?? man[key].guppy.strains[sub]);
  const meta = row(JSON.parse(fs.readFileSync(MAN))), file = path.join(CRE, meta.file), orig = path.join(KEEP, `${id.replace(':', '-')}.glb`), cut = async (f) => (await io.read(f)).getRoot().listMeshes().some((m) => m.listPrimitives().some((p) => p.getAttribute('_HEAD')));
  if (!(await cut(file))) fs.copyFileSync(file, orig); else if (!fs.existsSync(orig)) throw new Error(`${id}: its uncut original is missing (${orig})`);
  if (meta.rotY || (meta.scale ?? 1) !== 1) throw new Error(`${id}: turned or scaled at load, not handled`);
  const src = await io.read(orig), baked = src.getRoot().listMeshes().some((m) => m.listPrimitives().some((p) => p.getAttribute('_RIG'))), m = await readFish(orig), legDiv = baked || sub ? meta.rigLeg ?? 8 : 32;
  let z0 = Infinity, z1 = -Infinity; for (let i = 2; i < m.pos.length; i += 3) { z0 = Math.min(z0, m.pos[i]); z1 = Math.max(z1, m.pos[i]); }
  if (!baked) for (let i = 0; i < m.pos.length / 3; i++) m.rig[i * 4] = (z1 - m.pos[i * 3 + 2]) / (z1 - z0);
  // (some of the guppies stand a little bent, the snout a twentieth of the length off the midline: the head is brought back onto it, or the cut would land in a cheek)
  const H = scanHead(id), bend = []; if (sub) {
    const mid = (z, w) => { let a = Infinity, b = -Infinity; for (let i = 0; i < m.pos.length / 3; i++) if (m.rig[i * 4 + 3] !== 2 && Math.abs(m.pos[i * 3 + 2] - z) < w) { a = Math.min(a, m.pos[i * 3]); b = Math.max(b, m.pos[i * 3]); } return b > a ? (a + b) / 2 : null; };
    const raw = [0.01, 0.03, 0.05, 0.07, 0.1, 0.13, 0.16, 0.2].map((s) => [z1 - s * H.unit, mid(z1 - s * H.unit, 0.014 * H.unit)]).filter((p) => p[1] != null), even = raw.map((p, i) => [p[0], (raw[Math.max(0, i - 1)][1] + p[1] + raw[Math.min(raw.length - 1, i + 1)][1]) / 3]);
    if (Math.max(...even.map((p) => Math.abs(p[1]))) > 0.012 * H.unit) { bend.push(...even, [z1 - 0.45 * H.unit, 0]); for (let i = 0; i < m.pos.length / 3; i++) m.pos[i * 3] -= bendAt(bend, m.pos[i * 3 + 2]); }
  }
  const c = cutHead(m, H); heads[id] = c.headInfo;
  const body = src.getRoot().listMaterials().find((t) => t.getBaseColorTexture() && !/(^|[^a-z])eye|fin|gill|wing/i.test(t.getName())) ?? src.getRoot().listMaterials().find((t) => t.getBaseColorTexture());
  const doc = new Document(), buf = doc.createBuffer(), acc = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buf), mat = doc.createMaterial('skin').setRoughnessFactor(body.getRoughnessFactor()).setMetallicFactor(body.getMetallicFactor());
  const tex = (name, t) => t && doc.createTexture(name).setMimeType(t.getMimeType()).setImage(t.getImage());
  if (body.getBaseColorTexture().getMimeType() === 'image/webp') doc.createExtension(EXTTextureWebP).setRequired(true);
  mat.setBaseColorTexture(tex('colour', body.getBaseColorTexture())).setNormalTexture(tex('normal', body.getNormalTexture())).setMetallicRoughnessTexture(tex('surface', body.getMetallicRoughnessTexture()));
  const prim = doc.createPrimitive().setMaterial(mat).setIndices(acc('SCALAR', c.pos.length / 3 < 65535 ? new Uint16Array(c.idx) : c.idx)).setAttribute('POSITION', acc('VEC3', c.pos.map((v) => v / 100))).setAttribute('NORMAL', acc('VEC3', c.nor)).setAttribute('TEXCOORD_0', acc('VEC2', c.uv))
    .setAttribute('_RIG', acc('VEC4', c.rig.map((v, i) => (i % 4 === 1 ? (baked ? v : v / legDiv) : i % 4 === 3 ? v / 8 : v)))).setAttribute('_HEAD', acc('VEC4', c.head));
  doc.createScene().addChild(doc.createNode('fish').setMesh(doc.createMesh('fish').addPrimitive(prim)));
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 14, quantizeGeneric: 16, pattern: /^(POSITION|NORMAL|TEXCOORD)(_\d+)?$/ }));
  await io.write(file, doc);
  console.log(`${id}: ${m.pos.length / 3} points -> ${c.pos.length / 3}, ${(fs.statSync(orig).size / 1024).toFixed(0)} -> ${(fs.statSync(file).size / 1024).toFixed(0)} KB, mouth ${c.cut.mouth.length}, gill ${c.cut.gill.length}`);
  const SK = [], man = JSON.parse(fs.readFileSync(MAN, 'utf8')), r = row(man); if (sub) { r.head = c.headInfo; delete r.bend; if (bend.length) r.bend = bend.map((p) => p.map((v) => +v.toFixed(4))); } else Object.assign(r, { tris: { ...r.tris, hi: c.idx.length / 3 }, ...(baked ? {} : { rigLeg: legDiv }), finish: { ...r.finish, head: c.headInfo } });
  fs.writeFileSync(MAN, JSON.stringify(man, (k, v) => (k === 'skeleton' && v && typeof v === 'object' ? `@@skeleton${SK.push(v) - 1}@@` : v), 1).replace(/"@@skeleton(\d+)@@"/g, (_, i) => JSON.stringify(SK[+i])));
}
