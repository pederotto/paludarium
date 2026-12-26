// The side glass. Seen from the front the side panes are met at a slant, and glass met at a slant is a mirror: a clean pane throws back
// 17 % of the light at 60 degrees, 30 % at 70 and 56 % at 80 (Fresnel, both faces, n = 1.52), and the room behind it is dark, so what
// a keeper sees there is the inside of the tank once more: background, ground and plants go on past the corner. Under the water line it is
// a full mirror: the view ray, bent into the water at the front glass, meets the pane so obliquely that it cannot leave (past the
// critical angle, cos 0.66). Under the soil line the substrate lies against the glass and mirrors nothing.
//
// The mirrored ray is followed in STEPS steps to where it meets the background's relief, the ground or the water's surface. High and Ultra
// show that point as it stands on the rendered picture (`allowed`, set by the game: one more copy of the picture a frame); where it is
// off the screen, and on the lower presets, it has the mean colour of the material there (`matt`): a blurred mirror instead of a grey pane.

import * as THREE from 'three/webgpu';
import { Fn, If, Loop, Break, uniform, texture, float, vec2, vec3, vec4, abs, sign, dot, max, min, mix, step, smoothstep, clamp, sqrt, exp, normalize, refract, reflect, positionWorld, normalWorld, cameraPosition, cameraViewMatrix, cameraProjectionMatrix, getScreenPosition, viewportSharedTexture } from 'three/tsl';
import { TANK, MATERIALS, MAT, NMAT } from '../sim/tank.js';
import { U } from './uniforms.js';
import { TEX } from './assets.js';
import { FX, tankUV } from './waterfx.js';
import { GLASS_N } from '../util/glassoptics.js';

const IOR = 1.333, INSET = 0.03, STEPS = 10, FINE = 4;

// The mean colour of each ground slot's picture (linear light), of the palette the tank wears now.
const means = new WeakMap();
function meanOf(img) {
  if (!img?.width || typeof document === 'undefined') return null;
  if (means.has(img)) return means.get(img);
  const c = document.createElement('canvas'), n = c.width = c.height = 32, x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, n, n);
  const d = x.getImageData(0, 0, n, n).data, out = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) out[k] += (d[i + k] / 255) ** 2.2;
  const mean = out.map((v) => v / (n * n)); means.set(img, mean); return mean;
}
export const groundMeans = (images) => MATERIALS.map((m, k) => (meanOf(images[k]) ?? m.color).map((v) => v * (k === MAT.moss ? 0.72 : 0.85)));   // (moss is drawn darker between its domes, the others with a tint: shaders.js GROUND)

// What a field (the floor or the background) looks like from far off: the mean colour of what it is painted with, a block of COARSE cells to a texel.
const COARSE = 4, coarse = (n) => Math.ceil(n / COARSE);
const picture = (w, h, format, bytes) => { const t = new THREE.DataTexture(new Uint8Array(w * h * bytes), w, h, format); t.minFilter = t.magFilter = THREE.LinearFilter; return t; };
export function paintField(f, data, colors) {
  const W = coarse(f.cols), H = coarse(f.rows);
  for (let J = 0; J < H; J++) for (let I = 0; I < W; I++) {
    let r = 0, g = 0, b = 0, c = 0;
    for (let j = J * COARSE; j < Math.min(f.rows, (J + 1) * COARSE); j++) for (let i = I * COARSE; i < Math.min(f.cols, (I + 1) * COARSE); i++) {
      const o = (j * f.cols + i) * NMAT; c++;
      for (let m = 0; m < NMAT; m++) { const w = f.mat[o + m]; if (w) { r += colors[m][0] * w; g += colors[m][1] * w; b += colors[m][2] * w; } }
    }
    const q = (J * W + I) * 4; data[q] = Math.min(255, (r / c) * 255); data[q + 1] = Math.min(255, (g / c) * 255); data[q + 2] = Math.min(255, (b / c) * 255); data[q + 3] = 255;
  }
}

export class GlassMirror {
  constructor(parent, world) {
    this.world = world;
    this.allowed = () => true;
    this.deep = Math.max(1, world.wall.field.maxH * 1.2);
    const W = world.wall.field, F = world.terrain.field;
    this.wallDeep = picture(W.cols, W.rows, THREE.RedFormat, 1);
    this.wallDeep.unpackAlignment = 1;
    this.wallPic = picture(coarse(W.cols), coarse(W.rows), THREE.RGBAFormat, 4);
    this.floorPic = picture(coarse(F.cols), coarse(F.rows), THREE.RGBAFormat, 4);
    const { w, d, h } = TANK;
    const g = new THREE.PlaneGeometry(d, h);
    g.translate(0, h / 2, 0);
    // Two materials: with the picture's copy, and without (a copy costs its time whether its colour is used or not).
    this.sharp = this.material(true); this.blurred = this.material(false);
    this.meshes = [-1, 1].map((sx) => {
      const m = new THREE.Mesh(g, this.sharp);
      m.rotation.y = sx < 0 ? Math.PI / 2 : -Math.PI / 2;   // faces into the tank
      m.position.set(sx * (w / 2 - INSET), 0, 0);
      m.renderOrder = 9.5;                                   // after the water and its spray, before the glass (10)
      m.name = 'glass-mirror';
      parent.add(m);
      return m;
    });
  }

  material(sharp) {
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
    const P = positionWorld, n = normalWorld, hw = TANK.w / 2, hd = TANK.d / 2, deep = this.deep;
    const W = this.world.wall.field, wallTex = texture(this.wallPic), floorTex = texture(this.floorPic), deepTex = texture(this.wallDeep);
    // (a field's texels stand on its grid points; the coarse picture spans the same plane, half a block off at the most)
    const wallUV = (q) => vec2(q.x.sub(W.oa).div(W.da).add(0.5).div(W.cols), q.y.sub(W.ob).div(W.db).add(0.5).div(W.rows));
    const wallAt = (q) => deepTex.sample(wallUV(q)).level(0).r.mul(deep).sub(hd);
    const groundAt = (q) => FX.terrainH.sample(tankUV(vec2(clamp(q.x, -hw * 0.985, hw * 0.985), q.z))).level(0).r;
    const dbg = (this.debug ??= uniform(0));                     // 1: magenta by how much the glass mirrors (for checks)
    const V = normalize(P.sub(cameraPosition));
    // Where the mirrored ray ends, on the screen: worked out once, outside the branches (the picture's read may not be made inside one).
    const found = Fn(() => {
      const under = step(P.y, U.waterLevel).mul(step(1, U.waterLevel)).toVar();
      const Vw = refract(V, vec3(0, 0, 1), 1 / IOR);            // into the water through the front glass
      const D = reflect(mix(V, Vw, under), n).toVar();
      const far = float(1e4);
      const exit = min(min(D.z.lessThan(-1e-3).select(P.z.add(hd).div(D.z.negate()), far), D.z.greaterThan(1e-3).select(float(hd).sub(P.z).div(D.z), far)),
        min(abs(D.x).greaterThan(1e-3).select(float(hw).sub(P.x.mul(sign(D.x))).div(abs(D.x)), far), D.y.greaterThan(1e-3).select(float(TANK.h).sub(P.y).div(D.y), D.y.lessThan(-1e-3).select(P.y.div(D.y.negate()), far))));
      const inside = (q) => { // > 0: in front of the background, over the ground (or the water; under it: below its surface)
        const g = groundAt(q), lvl = U.waterLevel;
        return min(q.z.sub(wallAt(q)), mix(q.y.sub(max(g, step(1, lvl).mul(lvl))), min(q.y.sub(g), lvl.sub(q.y)), under));
      };
      const lo = float(0).toVar(), hi = exit.toVar(), hit = float(0).toVar(), h = exit.div(STEPS).toVar();
      Loop(STEPS, ({ i }) => {
        const t = h.mul(float(i).add(1));
        If(inside(P.add(D.mul(t))).lessThan(0), () => { hi.assign(t); hit.assign(1); Break(); });
        lo.assign(t);
      });
      Loop(FINE, () => {
        const t = lo.add(hi).mul(0.5);
        If(inside(P.add(D.mul(t))).lessThan(0), () => { hi.assign(t); }).Else(() => { lo.assign(t); });
      });
      return vec4(P.add(D.mul(mix(exit, hi, hit))), hit);
    })().toVar();
    const Q = found.xyz, hit = found.w;
    // How much it mirrors: above the water line the pane, under it the total reflection, nothing where soil lies on the glass.
    const how = Fn(() => {
      const ground = groundAt(P), wet = smoothstep(0.05, -0.15, P.y.sub(U.waterLevel)).mul(step(1, U.waterLevel));
      const Vw = refract(V, vec3(0, 0, 1), 1 / IOR), tir = smoothstep(0.7, 0.6, abs(dot(Vw, n))).mul(0.85).mul(step(hd, cameraPosition.z));
      return mix(paneNode(abs(dot(V, n))), tir, wet).mul(smoothstep(ground.add(0.1), ground.add(0.6), P.y));
    })();
    const onWall = smoothstep(1, 0.3, Q.z.sub(wallAt(Q)));
    // (lit as the lamp lights them: the floor from above, the background at a graze; and seen through the water where it is under it, shaders.js wet())
    const lit = U.daylight.mul(0.96).add(0.04), sunk = max(U.waterLevel.sub(Q.y), 0).mul(step(1, U.waterLevel));
    const dry = mix(floorTex.sample(tankUV(Q.xz)).level(0).rgb.mul(0.8), wallTex.sample(wallUV(Q)).level(0).rgb.mul(0.5), onWall).mul(lit);
    const path = Q.sub(P).length().add(max(float(hd).sub(P.z), 0)).mul(step(P.y, U.waterLevel)).add(sunk)     /* pane to thing, front glass to pane, and down */, T = exp(U.waterSee.mul(path).negate());
    const matt = mix(dry, dry.mul(exp(U.waterDown.mul(sunk).negate())).mul(T).add(U.waterGlow.mul(lit).mul(T.oneMinus())), step(1e-3, sunk));
    let col = mix(vec3(0.004, 0.005, 0.005), matt, hit);
    if (sharp) {
      const qv = cameraViewMatrix.mul(vec4(Q, 1)).xyz, quv = getScreenPosition(qv, cameraProjectionMatrix);
      // (soft at the picture's edges: where the mirrored point leaves the picture, its mean colour takes over)
      const onScreen = smoothstep(0, 0.05, quv.x).mul(smoothstep(1, 0.95, quv.x)).mul(smoothstep(0, 0.05, quv.y)).mul(smoothstep(1, 0.95, quv.y)).mul(step(qv.z, -1));
      const seen = viewportSharedTexture(clamp(quv, vec2(0.002), vec2(0.998))).rgb;
      col = mix(col, seen, onScreen.mul(hit));
    }
    m.colorNode = dbg.greaterThan(0.5).select(vec3(1, 0, 1), col.mul(vec3(0.94, 0.985, 0.965)));    // (a mirror of green-tinged glass)
    m.opacityNode = how;
    return m;
  }

  update() {
    const W = this.world, cam = W.animals?.camera, on = !!cam && cam.position.y < TANK.h * 4;
    const wall = W.wall.geo.attributes.position.version, floor = W.terrain.geo.attributes.position.version, set = TEX.ground.map((t) => t.image);
    if (!this.wait && (wall !== this.seen?.wall || floor !== this.seen.floor || set.some((im, k) => im !== this.seen.set[k]))) {
      this.seen = { wall, floor, set }; this.wait = 20;          // (a brush or erosion moves the ground every frame: a few times a second is enough for a mirror)
      const f = W.wall.field, D = this.wallDeep.image.data, colors = groundMeans(set);
      for (let n = 0; n < D.length; n++) D[n] = Math.min(255, Math.max(0, (f.h[n] / this.deep) * 255));
      paintField(f, this.wallPic.image.data, colors); paintField(W.terrain.field, this.floorPic.image.data, colors);
      this.wallDeep.needsUpdate = this.wallPic.needsUpdate = this.floorPic.needsUpdate = true;
    }
    if (this.wait) this.wait--;
    const mat = this.allowed() ? this.sharp : this.blurred;
    this.meshes.forEach((m, k) => { m.visible = on && (k ? cam.position.x < TANK.w / 2 : cam.position.x > -TANK.w / 2); m.material = mat; });
  }

  dispose() {
    for (const m of this.meshes) m.removeFromParent();
    this.meshes[0].geometry.dispose();
    this.sharp.dispose(); this.blurred.dispose(); this.wallDeep.dispose(); this.wallPic.dispose(); this.floorPic.dispose();
  }
}

// util/glassoptics.js paneReflectance, in the shader.
export const paneNode = (cosI) => {
  const c = clamp(cosI, 0.001, 1), ct = sqrt(float(1).sub(float(1).sub(c.mul(c)).div(GLASS_N * GLASS_N)));
  const s = c.sub(ct.mul(GLASS_N)).div(c.add(ct.mul(GLASS_N))), p = ct.sub(c.mul(GLASS_N)).div(ct.add(c.mul(GLASS_N)));
  const both = (r) => r.mul(2).div(r.add(1));
  return both(s.mul(s)).add(both(p.mul(p))).mul(0.5);
};
