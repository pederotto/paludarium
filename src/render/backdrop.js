// The room the tank stands in. It is a real room, path-traced once (art-src/room/room.py, tools/room/pack.mjs) and laid on the inside of
// a box of the room's own size: each point of the walls, the floor and the ceiling shows what was seen in its direction from the place
// the picture was taken. On those planes that is exact from anywhere, so the room turns and shifts rightly as the camera moves; things
// that stand off a wall (the armchair, the plant) drift by a hair. It costs one box and one or two texture reads.
//
//   title  one sharp picture from where the title screen's camera stands, in the evening
//   play   a picture all round from the tank's own place, out of focus as it is for a lens focused on the tank: by day, at dusk, and
//          what the tank's own lamp puts into the room; the tank's clock mixes the three
//
// Centimetres, the floor at y = 0, the tank over the origin (the engine puts the box's floor under the stand). The same numbers as room.py.
import * as THREE from 'three/webgpu';
import { Fn, acos, atan, dot, float, mix, normalize, positionLocal, smoothstep, texture, uniform, uv, vec2, vec3 } from 'three/tsl';
import { loadTexture } from './assets.js';

export const ROOM = { x0: -280, x1: 260, z0: -190, z1: 340, h: 255 };
const EYE = new THREE.Vector3(0, 100, 0);
const TITLE = { eye: new THREE.Vector3(-106, 118, 286), look: new THREE.Vector3(0, 86, -10), fov: 96, aspect: 1.6 };

const pics = {};
const pic = (n) => (pics[n] ??= (() => { const t = loadTexture(`room/${n}.webp`, { repeat: false }); t.anisotropy = 1; if (n !== 'title') { t.wrapS = THREE.RepeatWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; } return t; })());
let veneer = null;
export const veneerTexture = () => (veneer ??= (() => { const t = loadTexture('room/wood.webp'); t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.anisotropy = 4; return t; })());

export class Backdrop {
  constructor(floorY) {
    this.day = uniform(0); this.eve = uniform(1); this.glow = uniform(1); this.dim = uniform(1);
    const R = ROOM, geo = new THREE.BoxGeometry(R.x1 - R.x0, R.h, R.z1 - R.z0);
    geo.translate((R.x0 + R.x1) / 2, R.h / 2, (R.z0 + R.z1) / 2);
    const make = (color) => { const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false, depthWrite: false }); m.colorNode = color; return m; };
    // The title's picture: through the lens it was taken with.
    const f = TITLE.look.clone().sub(TITLE.eye).normalize(), r = new THREE.Vector3().crossVectors(f, new THREE.Vector3(0, 1, 0)).normalize(), u = new THREE.Vector3().crossVectors(r, f);
    const half = Math.tan(THREE.MathUtils.degToRad(TITLE.fov / 2)), v3 = (v) => vec3(v.x, v.y, v.z);
    this.title = make(Fn(() => {
      const d = positionLocal.sub(v3(TITLE.eye)).toVar(), z = dot(d, v3(f)).max(1);
      const p = vec2(dot(d, v3(r)).div(z).div(half), dot(d, v3(u)).div(z).div(half).mul(TITLE.aspect)).toVar();
      const edge = smoothstep(1, 0.9, p.x.abs()).mul(smoothstep(1, 0.9, p.y.abs()));
      return texture(pic('title'), p.mul(0.5).add(0.5)).level(0).rgb.mul(edge).mul(this.dim);
    })());
    this.play = make(Fn(() => {
      const d = normalize(positionLocal.sub(v3(EYE))).toVar();
      const at = vec2(atan(d.x, d.z.negate()).div(Math.PI * 2).add(0.5), float(1).sub(acos(d.y.clamp(-1, 1)).div(Math.PI))).toVar();
      const see = (n) => texture(pic(n), at).level(0).rgb;
      return mix(see('dusk').mul(mix(vec3(0.05, 0.12, 0.3), vec3(1), this.eve)), see('day'), this.day).add(see('glow').mul(this.glow)).mul(this.dim);
    })());
    this.mesh = new THREE.Mesh(geo, this.title);
    // Last of the solid things and without depth: only the pixels nothing else covers are shaded, and ambient occlusion, which works from depth,
    // passes the room by (it cost 3.6 ms a frame on an M1 with depth, 0.3 without; 27 Dec 2026).
    this.mesh.name = 'room'; this.mesh.renderOrder = 50; this.mesh.matrixAutoUpdate = true;
    this.mesh.position.y = floorY;
  }

  // `title`: the title screen's sharp picture; otherwise the soft one of play.
  show(title) { this.mesh.material = title ? this.title : this.play; this.dim.value = title ? 1 : 0.45; }

  // `light`: how much light the tank's lamp gives (0 … 1); `day`: daylight outside (0 … 1), by the clock.
  set(light, day) { this.glow.value = 0.9 * Math.min(1, light); this.day.value = day * 0.6; this.eve.value = Math.min(1, light * 1.5 + day); }     // (late, with the tank's lamp out, the sky outside goes dark blue)
}

// The soft shadow of the stand on the floor: `w` x `d` cm of furniture, darkest under it, gone a hand's breadth or two away.
export function floorShadow(w, d) {
  const out = 34, W = w + out * 2, D = d + out * 2, geo = new THREE.PlaneGeometry(W, D);
  geo.rotateX(-Math.PI / 2);
  const m = new THREE.MeshBasicNodeMaterial({ color: 0x000000, transparent: true, depthWrite: false, fog: false });
  const p = uv().sub(0.5).abs().mul(vec2(W, D)), over = vec2(p.x.sub(w / 2).max(0), p.y.sub(d / 2).max(0)).length();
  m.opacityNode = smoothstep(out, 0, over).pow(1.8).mul(0.8);
  const mesh = new THREE.Mesh(geo, m);
  mesh.renderOrder = -9;
  return mesh;
}
