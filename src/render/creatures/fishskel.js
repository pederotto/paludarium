// Draws a fish by its backbone (sim/fishspine.js): the CPU poses the joints of every fish in the tank, one row of a small shared float texture a fish, and
// the vertex shader hangs each slice of the body on the two joints it lies between.
//
//   texture   NODES texels a row: a joint's place (to the +x side, behind the snout; both as shares of the mesh's length) and the way the body points
//             there (sin, cos about the vertical). FISH_ROWS rows shared by every fish mesh, taken by put() and given back by the mesh's next begin(): 224 KB, uploaded
//             once a frame while fish are drawn (the frogs' and lizards' bone texture, skin.js, is five times that)
//   skin      a slice stands square on the backbone; ahead of the first joint is the skull, one stiff piece. The flesh keeps its volume: on the hollow
//             side of a bend it is squeezed along the body and swells sideways, on the other it is stretched and thins, as the muscle there does
//   row       rides in the instance's anim.y; anim.w is half the sweep at the tail tip (cm of the mesh), for the fins that trail the body
import * as THREE from 'three/webgpu';
import { attribute, textureLoad, ivec2, int, vec2, vec3, float, floor, clamp, max, min, mix, select, normalize, atan } from 'three/tsl';
import { spinePlan, poseSpine, NODES } from '../../sim/fishspine.js';

export const FISH_ROWS = 256;
export const spineData = new Float32Array(NODES * 4 * FISH_ROWS);
export const spineTexture = new THREE.DataTexture(spineData, NODES, FISH_ROWS, THREE.RGBAFormat, THREE.FloatType);
spineTexture.minFilter = spineTexture.magFilter = THREE.NearestFilter;
spineTexture.generateMipmaps = false;
spineTexture.needsUpdate = true;

const free = Array.from({ length: FISH_ROWS }, (_, i) => FISH_ROWS - 1 - i);
if (typeof window !== 'undefined') window.__fishRows = { get free() { return free.length; } };      // (for tools/steps/fish-spine.mjs)

// The backbone a mesh is drawn with: finish.spine { id } comes back with the mesh's length and nose (cm), and with where its own tail fin starts when the
// model says so (rig.y 21, a guppy strain's painted tail: `own`).
export function spineFinish(spine, geometry) {
  const P = geometry.attributes.position, R = geometry.attributes.rig;
  if (!P || !R) return null;
  let z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < P.count; i++) { const z = P.getZ(i); if (z < z0) z0 = z; if (z > z1) z1 = z; }
  const len = z1 - z0;
  let tail = spine.tail ?? null;
  if (spine.own && tail == null) {
    let s0 = 1, k = 0;
    for (let i = 0; i < P.count; i++) if (Math.floor(R.getY(i)) === 21 && Math.round(R.getW(i)) === 2 && R.getZ(i) < 0.03 * len) { s0 = Math.min(s0, (z1 - P.getZ(i)) / len); k++; }
    if (k > 6) tail = s0;
  }
  const plan = spinePlan(spine.id, tail);
  return { id: spine.id, tail: plan.tail, len: +len.toFixed(3), z1: +z1.toFixed(3) };
}

// The rows one mesh's fish hold this frame.
export class SpineRows {
  constructor(spine) { this.spine = spine; this.plan = spinePlan(spine.id, spine.tail); this.rows = []; this.last = 0; }
  begin() { while (this.rows.length) free.push(this.rows.pop()); }
  // Poses one fish and returns its row. (With every row taken it swims in step with the one before it.)
  put(phase, amp, bend) {
    if (!free.length) return this.last;
    const row = free.pop();
    this.rows.push(row); this.last = row;
    poseSpine(this.plan, phase, amp / this.spine.len, bend, spineData, row * NODES * 4);
    return row;
  }
  end() { if (this.rows.length) spineTexture.needsUpdate = true; }
}

const BULGE = 0.3;            // the most the flesh swells or thins by, a share of its width (a body folded tighter than its own width has no room to)
// The vertex on its backbone: { pos, ang }: its place, and how far round the body has turned there (for the normal).
export function spineVertex(p, spine) {
  const P = spinePlan(spine.id, spine.tail), L = spine.len, row = int(attribute('iAnim', 'vec4').y.add(0.5));
  const s = float(spine.z1).sub(p.z).div(L).toVar();
  const u = max(min(s, P.tail).sub(P.head), 0).div(P.ds).add(max(s.sub(P.tail), 0).div(P.fds)).toVar();
  const i = clamp(floor(u), 0, P.N - 1).toVar(), f = clamp(u.sub(i), 0, 1).toVar();
  const a = textureLoad(spineTexture, ivec2(int(i.add(0.5)), row)).toVar(), b = textureLoad(spineTexture, ivec2(int(i.add(1.5)), row)).toVar();
  const at = mix(a.xy, b.xy, f), d = normalize(mix(a.zw, b.zw, f)).toVar();
  // (how sharply it bends here, radians a body length: hollow on +x when positive)
  const c = a.z.mul(b.w).sub(a.w.mul(b.z)).div(select(i.lessThan(P.n), float(P.ds), float(P.fds))).mul(select(s.lessThan(P.head), float(0), float(1)));
  const x = p.x.mul(clamp(p.x.mul(c).mul(0.5 / L), -BULGE, BULGE).add(1)), nose = max(float(P.head).sub(s), 0).mul(L);
  return {
    pos: vec3(at.x.mul(L).add(d.x.mul(nose)).add(d.y.mul(x)), p.y, float(spine.z1).sub(at.y.mul(L)).add(d.y.mul(nose)).sub(d.x.mul(x))),
    ang: atan(d.x, d.y),
  };
}
