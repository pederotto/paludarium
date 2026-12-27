// The lamp over the tank as what it is: a bar of LEDs most of the tank's length, a hand's breadth over the plants (25 Dec 2026). The
// renderer knows it as one directional light; three things about a real one are put back here, on the light itself, so that every lit
// material has them without knowing.
//
//  - It is near: light from a bar falls off with distance, so a leaf under the lid is brighter than the sand (`lampColor`).
//  - It is long: a thing's shadow is sharp where it touches the ground and melts away along the bar's length the higher the thing is
//    (`stripShadow`). One hard shadow map made every fern a paper cut-out on the wall behind it.
//  - It shines through the water's surface: the ripples bunch its light into the moving net of lines on the bed. That net is part of the
//    lamp's light, so there is none in a shadow (it was added as a glow before, and shone under logs).

import * as THREE from 'three/webgpu';
import { Fn, If, abs, clamp, dFdx, dFdy, dot, float, fract, interleavedGradientNoise, max, mix, normalWorld, positionWorld, screenCoordinate, smoothstep, step, texture, uniform, vec2, vec3 } from 'three/tsl';
import { U } from './uniforms.js';
import { causticLight } from './waterfx.js';

export const LAMP = {
  bounce: 0.8,                                       // light thrown back inside a lit tank, against the lamp's 3.2 (read by engine/stage.js; est; 0.2 until 27 Dec 2026: half the tank was black)
  spread: uniform(0.45),                             // how much of the bar lights one point, half of it, as a share of its height: LEDs shine down, not sideways (est, a 60 degree beam)
  light: uniform(new THREE.Vector3(3, 3, 3)),        // the lamp's colour times its strength (engine/stage.js setDaylight)
  bar: uniform(new THREE.Vector4(35, 48, -4, 30)),   // half its length, its height, its z, and the distance at which the strength is the nominal one (cm)
  net: uniform(0.8),                                 // how sharp the net of light on the bed is
  fade: uniform(0.75),                                  // the share of the light that thins out with distance; the rest is held together by lenses (est)
  wide: uniform(2),                                  // half its width (cm)
};

// `bars`: [{ x, len }] along the tank, all at height y and depth z.
export function setLamp({ half, y, z, h, wide }) {
  LAMP.bar.value.set(half, y, z, y - h * 0.4);
  LAMP.wide.value = wide;
}

// The light's own colour at the point being lit. A line of light fades as 1 / distance; lenses and the reflector send more of it down
// than that (`fade`), but photographs of planted tanks (26 Dec 2026) show the leaves under the lid several times brighter than the bed: all of it fades.
export function lampNear(pw = positionWorld) {
  const bar = LAMP.bar;
  const beyond = max(abs(pw.x).sub(bar.x), 0);
  const r = vec3(beyond, bar.y.sub(pw.y), pw.z.sub(bar.z)).length();
  return clamp(bar.w.div(r.mul(LAMP.fade).add(bar.w.mul(LAMP.fade.oneMinus()))), 0.25, 2.4);
}
export function lampColor() {
  const pw = positionWorld, near = lampNear(pw);
  const under = smoothstep(-0.2, 0.4, U.waterLevel.sub(pw.y)).mul(step(-0.3, pw.y)).mul(U.caustics);
  // (peaks can be twenty times the average; a long lamp smears them: a little of the net's contrast, and a ceiling)
  const net = clamp(causticLight(pw), vec3(0), vec3(5)).mul(LAMP.net).add(LAMP.net.oneMinus());
  return LAMP.light.mul(near).mul(mix(vec3(1), net, under));
}

// The shadow of a bar of light (percentage-closer soft shadows, Fernando 2005, with the bar's own shape): first how far above this point
// the things in its light are, then as wide a look along the bar as that height gives. `light`: the directional light, for its map's axes.
const FIND = 4, LOOK = 8, REACH = 5;             // reads to find what is in the way, reads across it, and the widest look (cm)
export function stripShadow(light) {
  const sh = light.shadow;
  // What a centimetre along the tank (x) and across it (z) is on the shadow map, and its depth in cm.
  const axes = uniform(new THREE.Vector4()).onRenderUpdate((_, self) => { const e = sh.matrix.elements; self.value.set(e[0], -e[1], e[8], -e[9]); });
  const toward = uniform(new THREE.Vector3(0, 1, 0)).onRenderUpdate((_, self) => { self.value.copy(light.position).sub(light.target.position).normalize(); });
  const span = uniform(100).onRenderUpdate((_, self) => { self.value = sh.camera.far - sh.camera.near; });
  return ({ depthTexture, shadowCoord }) => {
    // Plain depths, compared here: the distance to what is in the way is needed, not only whether something is.
    depthTexture.compareFunction = null;
    depthTexture.minFilter = depthTexture.magFilter = THREE.NearestFilter;
    return Fn(() => {
      const P = shadowCoord.toVar();
      // The lit surface is a plane, not a level: a look 5 cm along a slope must not find the slope itself.
      const a = dFdx(P).toVar(), b = dFdy(P).toVar(), det = a.x.mul(b.y).sub(a.y.mul(b.x)).toVar();
      const tilt = vec2(b.y.mul(a.z).sub(a.y.mul(b.z)), a.x.mul(b.z).sub(b.x.mul(a.z))).div(det.add(step(abs(det), 1e-12)));
      const grain = interleavedGradientNoise(screenCoordinate.xy).toVar(), other = fract(grain.mul(7.31).add(0.37)).toVar();
      const depthAt = (along, across) => {
        const d = axes.xy.mul(along).add(axes.zw.mul(across));
        const lim = abs(along).add(abs(across)).mul(2.5).div(span);
        return { depth: texture(depthTexture, P.xy.add(d)).r, here: P.z.add(clamp(dot(tilt, d), lim.negate(), lim)) };
      };
      const n = float(0).toVar(), sum = float(0).toVar(), lit = float(1).toVar();
      // (a side turned away from the lamp gets none of its light, shadow or not: half of all leaves and the undersides of everything)
      If(dot(normalWorld, toward).greaterThan(0), () => {
        const look = (along, across, weight) => {
          const { depth, here } = depthAt(along, across), hit = step(depth, here).mul(weight).toVar();
          n.addAssign(hit); sum.addAssign(here.sub(depth).mul(hit));
        };
        for (let i = 0; i < FIND; i++) look(float(i).add(grain).mul(2 / FIND).sub(1).mul(REACH * 0.8), fract(other.add(i * 0.618)).sub(0.5).mul(1.2), 1);
        look(float(0), float(0), 2);
      });
      If(n.greaterThan(0.5), () => {
        const above = sum.div(n).mul(span).toVar();
        const wx = clamp(above.mul(LAMP.bar.x.div(LAMP.bar.y).min(LAMP.spread)), 0.07, REACH).toVar(), wz = clamp(above.mul(LAMP.wide).div(LAMP.bar.y), 0.07, 1.5).toVar();
        const s = float(0).toVar();
        for (let i = 0; i < LOOK; i++) {
          const { depth, here } = depthAt(float(i).add(grain).mul(2 / LOOK).sub(1).mul(wx), fract(other.add(i * 0.618)).mul(2).sub(1).mul(wz));
          s.addAssign(step(here, depth));
        }
        lit.assign(s.div(LOOK));
      });
      return lit;
    })();
  };
}
