// Everything around the living tank that depends on its size: glass, frame,
// lid, LED bar, cabinet, the room, and the lights. Rebuilt whenever the tank
// changes (see Game.loadTank).
//
// The glass is more than a transparent box: humid air in a tank that is
// cooler outside than inside fogs up its glass with dew (the dew point rises
// above the glass temperature), and the droplets are drawn here, driven by
// U.condense. Wiping the glass is a real thing keepers do.

import * as THREE from 'three/webgpu';
import {
  Fn, If, float, vec2, vec3, positionWorld, normalWorld, normalView, cameraPosition, normalize, dot, abs, pow, smoothstep, mix, clamp,
  texture, max, attribute, normalLocal, positionLocal,
} from 'three/tsl';
import { TANK } from '../sim/tank.js';
import { U } from '../render/uniforms.js';
import { DEW, dewTextures, bakeDew } from '../render/dew.js';
import { FX } from '../render/waterfx.js';
import { LAMP, setLamp, lampColor, stripShadow } from '../render/lamp.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lightBars, barSection, roomScene } from './fittings.js';
import { disposeLightsLater } from './lightslater.js';
import { Backdrop, floorShadow, veneerTexture } from '../render/backdrop.js';

const COOL = new THREE.Color(0xf4f7ff), WARM = new THREE.Color(0xffd9a8), GLOW = new THREE.Color(1, 0.965, 0.9);
const DEW_MIN = 0.015;   // below this much dew the beads are smaller than a pixel: the glass is simply clear

export class Stage {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    this.root.name = 'stage';
    scene.add(this.root);
    this.lights = {};
    this.parts = {};
    this.build();
  }

  // Glass with fresnel edges and dew droplets.
  glassMaterial() {
    const m = new THREE.MeshStandardNodeMaterial({ color: 0xcfe8e4, transparent: true, side: THREE.DoubleSide, depthWrite: false, roughness: 0.04, metalness: 0 });
    const view = normalize(cameraPosition.sub(positionWorld));
    const fres = pow(float(1).sub(clamp(abs(dot(view, normalWorld)), 0, 1)), 4);
    // The dew: sparse beads that grow and merge as U.condense rises, each a
    // clear centre with a bright rim (a lens catching the light), and a thin
    // haze of fog on the glass at the top of the range.
    // Evaluating the noise for every fragment (two Worley fields and a simplex, over the big panes, drawn for both faces)
    // cost about half of a frame on a retina screen. The pattern never changes, only how much of it shows, so it is baked
    // into tileable textures (render/dew.js) and the shader takes two samples; and most tanks start with no dew at all, so
    // the lot sits behind a branch on the uniform: clear glass pays for none of it.
    const c = U.condense, tex = dewTextures();
    const dew = Fn(() => {
      const out = vec3(0).toVar();   // x: the beads, y: their rims, z: the haze
      If(c.greaterThan(DEW_MIN), () => {
        const pp = vec2(positionWorld.x.add(positionWorld.z), positionWorld.y.mul(0.85));
        const ta = texture(tex.a, pp.div(DEW.periodA)).level(0), tb = texture(tex.b, pp.div(DEW.periodB)).level(0);
        const w = ta.x, w2 = tb.x;
        const R = c.mul(0.36), r2 = c.mul(0.3);
        const bodyV = max(smoothstep(R, R.mul(0.6), w), smoothstep(r2, r2.mul(0.6), w2).mul(0.8));
        const rimA = smoothstep(R.mul(0.62), R.mul(0.92), w).mul(smoothstep(R.mul(1.08), R.mul(0.9), w));
        const rimB = smoothstep(r2.mul(0.62), r2.mul(0.92), w2).mul(smoothstep(r2.mul(1.08), r2.mul(0.9), w2));
        const rimV = max(rimA, rimB.mul(0.8)).mul(smoothstep(0.03, 0.15, c));
        const hazeV = smoothstep(0.4, 1, c).mul(ta.y.mul(0.25).add(0.7)).mul(0.22);
        out.assign(vec3(bodyV, rimV, hazeV));
      });
      return out;
    })().toVar();
    const body = dew.x, rim = dew.y, haze = dew.z;
    // Clean glass scatters nothing: it takes a little light away, more along a slant. Only dew is lit by the lamp. (Lit as a pale film, the panes
    // stood round every tank as a flat grey veil. What the side panes mirror is render/glassmirror.js.)
    m.opacityNode = float(0.03).add(fres.mul(0.1)).add(body.mul(0.09)).add(rim.mul(0.4)).add(haze);
    m.roughnessNode = mix(float(0.04), float(0.3), clamp(body.add(haze), 0, 1));
    m.colorNode = mix(vec3(0.012, 0.022, 0.019), vec3(0.96, 0.99, 1), clamp(body.mul(0.5).add(rim).add(haze.mul(4)), 0, 1));
    return m;
  }

  build() {
    const { w, d, h, closed } = TANK;
    this.closed = closed;
    const root = this.root;
    const { g, trim: t, outW, outD, furn: f } = roomScene(TANK);
    const glass = this.glassMaterial();
    const panes = [
      [w + g * 2, h, g, 0, h / 2, d / 2 + g / 2],       // front
      [g, h, d, -w / 2 - g / 2, h / 2, 0],              // left
      [g, h, d, w / 2 + g / 2, h / 2, 0],               // right
    ];
    for (const [sx, sy, sz, x, y, z] of panes) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), glass);
      m.position.set(x, y, z);
      m.renderOrder = 10;
      root.add(m);
    }
    const black = new THREE.MeshStandardNodeMaterial({ color: 0x14161a, roughness: 0.45, metalness: 0.35 });
    const frame = (sx, sy, sz, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), black);
      m.position.set(x, y, z);
      m.castShadow = true;
      root.add(m);
    };
    // A sealed jar is one piece of glass: no trim on its edges.
    if (!closed) {
      for (const y of [-t / 2, h + t / 2]) {
        frame(w + t * 2 + g * 2, t, t, 0, y, d / 2 + g);
        frame(w + t * 2 + g * 2, t, t, 0, y, -d / 2 - t / 2);
        frame(t, t, d + t * 2, -w / 2 - t / 2 - g, y, 0);
        frame(t, t, d + t * 2, w / 2 + t / 2 + g, y, 0);
      }
      // The upright corners are glass on glass: no post, the front pane's cut edges (green: they are looked into along the pane) and a bead of
      // black silicone inside each corner, about as wide as the glass is thick (est).
      const edge = new THREE.MeshStandardNodeMaterial({ color: 0x163a2f, roughness: 0.25, metalness: 0 });
      for (const sx of [-1, 1]) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.02, h, g), edge); m.position.set(sx * (w / 2 + g + 0.01), h / 2, d / 2 + g / 2); root.add(m); }
      root.add(new THREE.Mesh(siliconeBeads(w, d, h, g), new THREE.MeshStandardNodeMaterial({ color: 0x0b0c0d, roughness: 0.38, metalness: 0 })));
    }
    frame(w + g * 2, 0.8, d + 1, 0, -0.4, 0);
    frame(w + g * 2, h, 0.5, 0, h / 2, -d / 2 - 0.4);

    // Everything in the room is boxes and cylinders painted with vertex colours: one material for the lot.
    const paint = this.paint = new THREE.MeshStandardNodeMaterial({ vertexColors: true, roughness: 0.8 });

    // Lid (glass). The jar's is a board of pale wood with a knob, so that one sees it is shut.
    const lid = new THREE.Mesh(new THREE.BoxGeometry(w, closed ? 0.6 : 0.3, d), glass);
    lid.position.set(0, h + (closed ? 0.35 : 0.2), 0);
    lid.name = 'lid';
    if (closed) {
      const knob = new Kit();
      knob.box(w + g * 2 + 0.5, 1.1, d + g * 2 + 0.5, 0, 0.5, 0, 0xb08d62); knob.cyl(1.5, 1.2, 1.4, 0, 1.75, 0, 0x7d5c3a);
      lid.add(knob.mesh(paint));
    }
    root.add(lid);
    this.parts.lid = lid;

    // The lamp: stock-length LED bars side by side over an open tank (engine/fittings.js), a desk lamp over the jar.
    const metal = new THREE.MeshStandardNodeMaterial({ color: 0x1b1d20, roughness: 0.4, metalness: 0.6 });
    const glowMat = this.glowMat = new THREE.MeshBasicNodeMaterial({ color: 0xfff6e5 });
    const housing = [], lit = [];
    const piece = (list, geo, x, y, z) => { geo.translate(x, y, z); list.push(geo); };
    if (closed) {
      // A desk lamp behind the jar: a weighted foot, a bent brass neck, an enamel shade with the bulb's light in it.
      const hx = w * 0.06, hz = -d * 0.08, hy = h + 7, px = w / 2 + 4.5, pz = -d / 2 - 3, foot = -g - 0.2;
      const shade = new THREE.LatheGeometry([[0, 3.7], [1, 3.6], [1.2, 2.7], [2.4, 2.35], [4.1, 1.2], [5.5, -0.9], [5.75, -1.5], [5.55, -1.5], [3.9, 0.9], [0, 2]].map(([a, b]) => new THREE.Vector2(a, b)).reverse(), 40);
      piece(housing, shade, hx, hy, hz);
      piece(lit, new THREE.SphereGeometry(1.7, 24, 14), hx, hy - 0.1, hz);
      const V = (x, y, z) => new THREE.Vector3(x, y, z), neck = new THREE.CatmullRomCurve3([V(px, foot, pz), V(px + 0.4, h * 0.5, pz - 0.3), V(px, h + 6, pz), V(px - 3, h + 13, pz + 2), V(hx + 2, h + 14.5, hz - 0.5), V(hx, hy + 3.4, hz)], false, 'centripetal');
      piece(housing, new THREE.TubeGeometry(neck, 60, 0.42, 12), 0, 0, 0);
      piece(housing, new THREE.CylinderGeometry(4.4, 4.7, 1.1, 40), px, foot + 0.4, pz);
    } else {
      for (const b of lightBars(w)) {
        const s = barSection(b.len);
        piece(housing, new THREE.BoxGeometry(b.len, s.h, s.d), b.x, h + 3.5, -d * 0.09);
        piece(lit, new THREE.BoxGeometry(b.len * 0.975, 0.2, s.d * 0.8), b.x, h + 3.45 - s.h / 2, -d * 0.09);
      }
    }
    const bar = new THREE.Mesh(merge(housing), closed ? new THREE.MeshStandardNodeMaterial({ color: 0x1d3a2c, roughness: 0.35, metalness: 0.1, side: THREE.DoubleSide }) : metal);
    root.add(bar);
    this.parts.bar = bar;
    const glow = new THREE.Mesh(merge(lit), glowMat);
    glow.name = 'ledGlow';
    root.add(glow);
    this.parts.glow = glow;

    // What the tank stands on, at its real size, and the room round it (render/backdrop.js).
    this.furn = f;
    const { wood, things } = furnitureKit(f, outW);
    const cab = new THREE.Mesh(wood.mergeTo(), this.standMaterial());
    const extra = things.mesh(paint);
    extra.receiveShadow = true;
    cab.add(extra);
    cab.receiveShadow = true;
    root.add(cab);
    this.parts.cab = cab;
    const room = this.backdrop = new Backdrop(0);
    root.add(room.mesh);
    this.parts.floor = room.mesh;
    const under = floorShadow(f.w, f.d);
    under.position.y = 0.4;
    room.mesh.add(under);
    this.fitScreen(this.aspect ?? 1.6);

    // Lights: an LED bar over the tank, room fill, and night moonlight.
    const L = this.lights;
    L.led = new THREE.DirectionalLight(0xf4f7ff, 3.2);
    L.led.position.set(w * 0.09, h * 2, d * 0.5);
    L.led.target.position.set(0, 0, 0);
    L.led.castShadow = true;
    L.led.shadow.mapSize.set(2048, 2048);
    const sc = L.led.shadow.camera;
    sc.left = -(w / 2 + 10); sc.right = w / 2 + 10; sc.top = d / 2 + 18; sc.bottom = -(d / 2 + 18);
    sc.near = h * 0.6; sc.far = h * 3.2;
    sc.updateProjectionMatrix();
    L.led.shadow.bias = -0.0005;
    L.led.shadow.normalBias = 0.05;
    L.led.colorNode = lampColor();                     // near, long and seen through the water (render/lamp.js)
    L.led.shadow.filterNode = stripShadow(L.led);
    const bars = closed ? [] : lightBars(w);
    if (closed) setLamp({ half: 5, y: h + 8, z: -d * 0.08, h, wide: 5 });
    else setLamp({ half: Math.max(...bars.map((b) => Math.abs(b.x) + b.len / 2)), y: h + 3, z: -d * 0.09, h, wide: barSection(bars[0].len).d * 0.4 });
    // What the tank throws back at itself: the lamp's light off the walls, the glass and the leaves from above, off the ground from below.
    L.hemi = new THREE.HemisphereLight(0xf3efe6, 0x6e604a, 0.9);
    L.moon = new THREE.DirectionalLight(0x7d98f5, 0);
    L.moon.position.set(-w / 3, h * 1.5, d);
    root.add(L.led, L.led.target, L.hemi, L.moon);
    this.lightDir = L.led.position.clone().negate().normalize();
  }

  // On a portrait screen the tall dark cabinet wastes the view: it shrinks to a thin plinth (and the floor rises to meet it).
  fitScreen(aspect) {
    this.aspect = aspect;
    const { cab, floor } = this.parts;
    if (!cab) return;
    const k = aspect < 0.8 ? 0.1 : 1;
    cab.scale.y = k;
    cab.position.y = -0.8;
    if (floor) floor.position.y = -0.8 - this.furn.h * k - (k < 1 ? 0.3 : 0.05);
  }

  setLid(on) { this.lidOn = on; if (this.parts.lid) this.parts.lid.visible = on && !this.overhead; }

  // The title screen shows the room sharp; in play it is the soft background of a lens focused on the tank.
  setRoom(on) { this.backdrop?.show(on); }

  // The camera under the tank's floor (the bottom layer, seen from below) looks up through where the stand is: no stand then.
  seenFrom(y) { const { cab } = this.parts; if (cab) cab.visible = y > -2; }

  // Oak veneer by place, not by unwrapping: a centimetre of board is a centimetre of picture on every face. The vertex colour is the
  // paint or the shade of the part.
  standMaterial() {
    const m = new THREE.MeshStandardNodeMaterial({ roughness: 0.5 });
    const n = normalLocal.abs(), p = positionLocal.div(100);
    const at = n.y.greaterThan(0.5).select(p.xz, n.x.greaterThan(0.5).select(p.zy, p.xy.add(vec2(0, 0.31))));
    const c = attribute('color', 'vec3'), grain = texture(veneerTexture(), at);
    m.colorNode = c.mul(grain.rgb).mul(1.6);
    m.roughnessNode = float(0.62).sub(grain.r.mul(0.5));
    return m;
  }

  // Seen from above in play: no lid, no lamp housing in the way (the lid's state lives in the world; setLid shows it again).
  setOverhead(on) {
    if (this.overhead === on) return;
    this.overhead = on;
    const { bar, glow, lid } = this.parts;
    if (bar) bar.visible = !on;
    if (glow) glow.visible = !on;
    if (lid) lid.visible = !on && this.lidOn !== false;
    FX.lamp.value = on ? 0 : 1;          // (nor its mirror image in the water: render/waterfx.js)
  }

  // Day and night: `light` is the schedule (0 … 1) times the lamp's power;
  // `warmth` (0 cool white … 1 warm) tints the LED; `moon` allows night light.
  setDaylight(light, warmth = 0.35, moon = true) {
    if (U.condense.value > 0.004) bakeDew();   // the first dew starts baking the pattern it needs (once)
    const L = this.lights;
    const lvl = Math.min(1.5, light);
    L.led.color.copy(COOL).lerp(WARM, warmth);
    L.led.intensity = (this.closed ? 5.4 : 3.2) * lvl;      // (the jar's desk lamp stands close over it)
    LAMP.light.value.set(L.led.color.r, L.led.color.g, L.led.color.b).multiplyScalar(L.led.intensity);
    L.hemi.intensity = (moon ? 0.12 : 0.06) + LAMP.bounce * Math.min(1, lvl);
    L.moon.intensity = moon ? (1 - Math.min(1, lvl)) * 2.3 : 0;   // (blue night LEDs: enough to follow a frog by, 27 Dec 2026; at 0.35 the tank was black)
    this.glowMat.color.copy(GLOW).multiplyScalar(0.06 + 0.94 * Math.min(1, lvl)).lerp(WARM, warmth * 0.4);
    this.scene.environmentIntensity = 0.03 + 0.07 * Math.min(1, lvl);
  }

  dispose() {
    const lights = [];
    this.root.traverse((o) => {
      // A light with a shadow holds its shadow map (the LED's is 2048 x 2048, about 34 MB) until it is disposed.
      if (o.isLight) { lights.push(o); return; }
      o.geometry?.dispose?.();
      const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
      for (const m of mats) m.dispose?.();
    });
    this.root.removeFromParent();
    disposeLightsLater(lights);
  }
}

// Freed a second later, not now (N20c): disposing a light frees its shadow resources, and a frame already encoded with the
// old tank's light can still be submitted after the swap: "Buffer used in submit while destroyed" on WebGPU (bisected to
// this dispose, 0 errors in 4 journeys with it off, 2-3 in every run with it on). Same delay as gfx.js disposePasses.
// The beads in the two upright corners at the back: a hollow fillet, `r` cm along each pane. (In front the silicone is clear: a black bead there is seen edge-on
// and stood as a row of dashes on the side glass.)
function siliconeBeads(w, d, h, r, seg = 5) {
  const pos = [], nor = [], idx = [];
  for (const sx of [-1, 1]) for (const sz of [-1]) {
    const base = pos.length / 3, cx = sx * (w / 2 - r), cz = sz * (d / 2 - r);
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * Math.PI / 2, x = cx + sx * r * Math.cos(a), z = cz + sz * r * Math.sin(a);
      pos.push(x, 0, z, x, h, z); for (let e = 0; e < 2; e++) nor.push(-sx * Math.cos(a), 0, -sz * Math.sin(a));
    }
    for (let k = 0; k < seg; k++) { const i = base + k * 2; if (sx * sz > 0) idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); else idx.push(i, i + 1, i + 2, i + 1, i + 3, i + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setIndex(idx);
  return geo;
}


const merge = (list) => { const geo = mergeGeometries(list); for (const p of list) p.dispose(); return geo; };

// Boxes and cylinders, each painted one colour (a vertex colour), merged into one geometry: one draw call for a room.
class Kit {
  constructor() { this.list = []; }
  add(geo, color, x = 0, y = 0, z = 0) {
    geo.translate(x, y, z);
    const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.list.push(geo);
    return geo;
  }
  box(sx, sy, sz, x, y, z, color, ry = 0) { const geo = new THREE.BoxGeometry(sx, sy, sz); if (ry) geo.rotateY(ry); return this.add(geo, color, x, y, z); }
  cyl(rt, rb, hh, x, y, z, color, seg = 18) { return this.add(new THREE.CylinderGeometry(rt, rb, hh, seg), color, x, y, z); }
  mergeTo() { return merge(this.list); }
  mesh(mat) { return new THREE.Mesh(this.mergeTo(), mat); }
}

// (shades laid over the veneer: Stage.standMaterial)
const WOOD = 0xe6ded4, TOP = 0xd2c8bc, CARCASS = 0x4a4440, PLINTH = 0x2a2725, HANDLE = 0xa88a56;

// The cabinet or side table under the tank (engine/fittings.js), its top at y = 0 (Stage.fitScreen puts it under the tank).
function furnitureKit(f, outW) {
  const k = new Kit(), q = new Kit(), H = f.h;
  if (f.kind === 'table') {
    k.box(f.w, 3, f.d, 0, -1.5, 0, TOP);
    k.box(f.w - 7, 7, f.d - 7, 0, -6.5, 0, WOOD);                    // the apron under the top
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(3.5, H - 3, 3.5, sx * (f.w / 2 - 4), -3 - (H - 3) / 2, sz * (f.d / 2 - 4), WOOD);
    k.box(f.w - 9, 2, f.d - 9, 0, -H + 15, 0, TOP);            // a shelf low down
    // Beside the tank on the top: two books and a mug (about 8 cm across and 9.5 cm tall: everyone knows that size).
    const bx = (outW / 2 + f.w / 2) / 2 + 1, bz = 2;
    // A book: two boards a little larger than the block of pages between them, a rounded back, a title band on it.
    const book = (w, h, dd, x, y, z, cloth, ry) => {
      const put = (geo, color, px, py, pz) => { geo.translate(px, py, pz); geo.rotateY(ry); q.add(geo, color, x, y, z); };
      for (const sy of [-1, 1]) put(new THREE.BoxGeometry(w, 0.26, dd), cloth, 0, sy * (h / 2 - 0.13), 0);
      put(new THREE.BoxGeometry(w - 0.7, h - 0.5, dd - 0.8), 0xc9bda2, 0.1, 0, 0);
      const back = new THREE.CylinderGeometry(h / 2, h / 2, dd, 14, 1, false, Math.PI, Math.PI); back.rotateX(Math.PI / 2); back.scale(0.45, 1, 1); put(back, cloth, -w / 2 + 0.05, 0, 0);
    };
    book(13, 2.4, 19, bx, 1.2, bz, 0x5a2622, Math.PI / 2 + 0.12);
    book(12, 3, 17.5, bx - 0.4, 3.9, bz - 0.5, 0x22344a, Math.PI / 2 - 0.1);
    // The mug: turned on a wheel, its wall as thick as a real one's.
    const my = 5.4, clay = 0xb9b0a0, mug = [[0, 0.35], [3.2, 0.35], [3.35, 0], [3.7, 0.15], [4.0, 1.2], [4.05, 5], [4.1, 9.2], [4.0, 9.45], [3.8, 9.4], [3.72, 9], [3.7, 7.9]];
    q.add(new THREE.LatheGeometry(mug.map(([x, y]) => new THREE.Vector2(x, y)), 40), clay, bx, my, bz);
    q.cyl(3.72, 3.72, 0.1, bx, my + 7.9, bz, 0x1c100a, 32);
    const ear = new THREE.TorusGeometry(2.5, 0.5, 10, 28, Math.PI * 1.1); ear.scale(0.9, 1.15, 1); ear.rotateZ(-Math.PI * 0.55);
    q.add(ear, clay, bx + 3.9, my + 4.9, bz);
    return { wood: k, things: q };
  }
  const top = 2.5, plinth = 8, body = H - top - plinth;
  k.box(f.w + 1.6, top, f.d + 1.6, 0, -top / 2, 0, WOOD);
  k.box(f.w, body, f.d, 0, -top - body / 2, 0, CARCASS);
  k.box(f.w - 6, plinth, f.d - 6, 0, -H + plinth / 2, 0, PLINTH);
  // Doors about half a metre wide, a dark gap between them, a handle on each by the gap (the single door's on its right).
  const n = f.doors, gap = 0.5, edge = 1.2, dw = (f.w - edge * 2 - gap * (n - 1)) / n, dh = body - edge * 2, z = f.d / 2 + 0.6;
  for (let i = 0; i < n; i++) {
    const x = -f.w / 2 + edge + dw / 2 + i * (dw + gap);
    k.box(dw, dh, 1.2, x, -top - edge - dh / 2, z, WOOD);
    const side = n === 1 ? 1 : x < 0 ? 1 : -1;
    q.box(0.9, 12, 1.4, x + side * (dw / 2 - 4), -top - edge - 13, z + 1, HANDLE);
  }
  return { wood: k, things: q };
}
