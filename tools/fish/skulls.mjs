// The skull and jaw every fish's mouth is built on (docs/SKELETON.md, the mouth rule): the teleost plan of tools/rig/skull.mjs fitted inside the model the
// game ships, written to art-src/skull/<id>.skull.json, with a picture of the bones over the head.
//   node tools/fish/skulls.mjs [ids] [--write] [--out=test-output/fish/skulls.jpg]
import fs from 'node:fs';
import path from 'node:path';
import { fitTeleost } from '../rig/skull.mjs';
import { readFish, drawHead, sheet } from './head-view.mjs';
import { builtHead, scanHead, SCANNED } from './heads.mjs';
import { buildMesh } from './shape.mjs';
import { SPECIES, LAYOUT } from './species.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..'), CRE = path.join(ROOT, 'public/assets/creatures');
export const FISH = [...new Set([...Object.keys(SPECIES).filter((id) => !id.includes(':')), ...SCANNED])];
export const linesOf = (id) => { const sp = SPECIES[id]; return sp ? builtHead(sp, buildMesh(sp, LAYOUT[sp.layout ?? 'small'], { rings: 26, seg: 18, ray: 7, out: 4, eyeSeg: 10 }).body) : scanHead(id); };
export const rowOf = (man, id) => { const [k, sub] = id.split(':'); return sub ? man[k].guppy[sub] ?? man[k].guppy.strains[sub] : man[k]; };
// The half width of the skin at (z, y): the outermost skin on each side, the narrower of the two. Fins, eyeballs' insides and the linings do not count.
export function skinWidth(m, unit, zFrom) {
  const T = []; for (let t = 0; t < m.idx.length; t += 3) { const q = [0, 1, 2].map((k) => m.idx[t + k]), w = m.rig[q[0] * 4 + 3]; if (w === 2 || w === 5 || q.every((i) => m.pos[i * 3 + 2] < zFrom)) continue; T.push(q.map((i) => [m.pos[i * 3 + 2], m.pos[i * 3 + 1], m.pos[i * 3]])); }
  return (z, y) => {
    let a = 0, b = 0;
    for (const [A, B, C] of T) {
      if ((A[0] < z && B[0] < z && C[0] < z) || (A[0] > z && B[0] > z && C[0] > z) || (A[1] < y && B[1] < y && C[1] < y) || (A[1] > y && B[1] > y && C[1] > y)) continue;
      const d = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (Math.abs(d) < 1e-12) continue;
      const u = ((z - A[0]) * (C[1] - A[1]) - (y - A[1]) * (C[0] - A[0])) / d, v = ((B[0] - A[0]) * (y - A[1]) - (B[1] - A[1]) * (z - A[0])) / d; if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
      const x = A[2] + u * (B[2] - A[2]) + v * (C[2] - A[2]); if (x > a) a = x; if (-x > b) b = -x;
    }
    return Math.min(a, b);
  };
}
export async function skullOf(id, man) {
  const H = linesOf(id), m = await readFish(path.join(CRE, rowOf(man, id).file)), back = Math.min(...H.edge.map((p) => p[0])) - 0.1 * H.unit;
  return { H, m, skull: fitTeleost(H, skinWidth(m, H.unit, back), id) };
}
if (process.argv[1] === import.meta.filename) {
  const args = process.argv.slice(2), ids = args.filter((a) => !a.startsWith('--')), man = JSON.parse(fs.readFileSync(path.join(CRE, 'manifest.json'), 'utf8')), tiles = [], C = { skull: [255, 255, 255], cheek: [190, 190, 255], suspensorium: [255, 200, 60], gillcover: [90, 220, 255], mandible: [255, 90, 90], lip: [255, 150, 200], hyoid: [120, 255, 120] };
  for (const id of ids.length ? ids : FISH) {
    const { H, m, skull } = await skullOf(id, man), E = H.eyes[0].at;
    if (args.includes('--write')) fs.writeFileSync(path.join(ROOT, 'art-src/skull', `fish-${id.replace(':', '-')}.skull.json`), JSON.stringify(skull, null, 1).replace(/\[\s+([^[\]{}]*?)\s+\]/g, (_, s) => `[${s.replace(/\s+/g, ' ')}]`) + '\n');
    console.log(id, JSON.stringify(skull.checks));
    tiles.push(drawHead(m, { size: 420, cm: 0.42 * H.unit, at: [E[0] - 0.05 * H.unit, E[1]], flat: true, hinge: H.hinge, lines: skull.bones.filter((b) => !b.name.endsWith('.L')).map((b) => [b.parts[0].pts.map((p) => [p[2], p[1]]), C[b.group]]) }));
  }
  await sheet(tiles, 5, 420, args.find((a) => a.startsWith('--out='))?.slice(6) ?? path.join(ROOT, 'test-output/fish/skulls.jpg'));
}
