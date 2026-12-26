// The side glass and the corners (26 Dec 2026): how much a pane mirrors, the ends of the background, and the bed that lies only where it can rest.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { paneReflectance, GLASS_N } from '../src/util/glassoptics.js';
import { REPOSE } from '../src/sim/support.js';
import { MAT } from '../src/sim/tank.js';

const at = (deg) => paneReflectance(Math.cos((deg * Math.PI) / 180));
const near = (a, b, e, m) => assert.ok(Math.abs(a - b) < e, `${m}: ${a.toFixed(3)} against ${b}`);

test('a clean pane mirrors as Fresnel says: 8 % head on, more at every slant, nearly all at a graze', () => {
  near(at(0), 0.082, 0.004, 'head on');            // 2R / (1 + R), R = ((n - 1) / (n + 1))^2 = 0.0426
  near(at(60), 0.153, 0.03, '60 degrees'); near(at(70), 0.28, 0.04, '70 degrees'); near(at(80), 0.54, 0.05, '80 degrees');
  let last = 0; for (let d = 0; d < 90; d += 2) { const r = at(d); assert.ok(r >= last - 1e-3 && r <= 1, `${d} degrees: ${r}`); last = r; }
  assert.ok(at(89.9) > 0.95);
});

test('the shader has the same sum, and a mirrored ray is followed to the opposite pane, not to its own', () => {
  const src = fs.readFileSync(new URL('../src/render/glassmirror.js', import.meta.url), 'utf8');
  assert.match(src, /import \{ GLASS_N \} from '..\/util\/glassoptics.js'/);
  assert.match(src, /float\(hw\)\.sub\(P\.x\.mul\(sign\(D\.x\)\)\)/);      // (with a plus, every ray ended where it began and the panes mirrored nothing)
  assert.equal(GLASS_N, 1.52);
});

test('the background ends on the glass: closed from the back pane to its face, with a bead on both, at either end', async () => {
  const src = fs.readFileSync(new URL('../src/render/walledge.js', import.meta.url), 'utf8');
  const body = src.slice(src.indexOf('export function edgeStrips'), src.indexOf('export class WallEdge')).replace('export ', '');
  const edgeStrips = new Function('BEAD', `${body}; return edgeStrips;`)(0.5);
  const w = 90, d = 45, rows = 9, z = (x, y) => -d / 2 + 2 + Math.sin(y) * 0.8 + x * 0.001, { pos, idx } = edgeStrips(w, d, rows, (j) => j * 5, z);
  assert.equal(pos.length, 2 * rows * 9); assert.equal(idx.length, 2 * (rows - 1) * 12); assert.ok(Math.max(...idx) < pos.length / 3); assert.ok(pos.every(Number.isFinite));
  for (let v = 0; v < pos.length; v += 9) {
    assert.equal(pos[v + 2], -d / 2, 'starts on the back glass');
    assert.ok(Math.abs(Math.abs(pos[v + 3]) - w / 2) < 0.03, 'its rim is on the pane');
    assert.ok(pos[v + 5] > z(pos[v + 3], pos[v + 4]), 'the rim stands in front of the relief');
    assert.ok(Math.abs(pos[v + 6]) < w / 2 - 0.4 && Math.abs(pos[v + 8] - z(pos[v + 6], pos[v + 7])) < 0.05, 'and the bead ends on the relief');
  }
});

test('the bed of a premade set is painted only where it can rest', () => {
  const src = fs.readFileSync(new URL('../src/sim/generator.js', import.meta.url), 'utf8');
  const body = src.slice(src.indexOf('function groundPaint'), src.indexOf('// A mound: 1 at the centre')), clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const groundPaint = new Function('MAT', 'NMAT', 'REPOSE', 'smooth', `${body}; return groundPaint;`)(MAT, 6, REPOSE, smooth);
  for (const bed of [MAT.sand, MAT.gravel, MAT.soil]) {
    let paint; groundPaint({ n: () => 0, paint: (f) => { paint = f; } }, 20, { bed });
    const share = (deg) => { const m = [0, 0, 0, 0, 0, 0]; paint(0, 0, 5, Math.cos((deg * Math.PI) / 180), m, 0); assert.ok(Math.abs(m.reduce((a, b) => a + b) - 1) < 1e-9); return m[bed]; };
    const rest = (Math.atan(REPOSE[bed][0]) * 180) / Math.PI;
    assert.equal(share(0), 1); assert.equal(share(rest - 1), 1, `it lies at ${rest.toFixed(0)} degrees`); assert.ok(share(rest + 18) < 0.01, `none at ${(rest + 18).toFixed(0)}`);
  }
});
