// Shader uniforms shared by every material (kept in their own module so the
// shader and water modules can both import them without a cycle).

import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { TANK } from '../sim/tank.js';
import { waterOptics } from '../util/wateroptics.js';

export const U = {
  waterLevel: uniform(14),
  daylight: uniform(1),         // 0 night … 1 full light
  caustics: uniform(1),         // strength
  // The water (setWater below; util/wateroptics.js): lost per cm going down, lost per cm toward the eye, its own glow, and a tankful's colour.
  waterDown: uniform(new THREE.Vector3()), waterSee: uniform(new THREE.Vector3()), waterGlow: uniform(new THREE.Vector3()),
  tint: uniform(new THREE.Color(0.55, 0.6, 0.62)),
  mist: uniform(0.3),           // 0 … 1, drives fog and haze
  algaeFilm: uniform(0),        // 0 … 1, film on submerged surfaces and glass
  algaeColor: uniform(new THREE.Color(0.18, 0.3, 0.08)),
  condense: uniform(0),         // 0 … 1, dew on the glass (dew point above the glass temperature)
  mold: uniform(0),             // 0 … 1, white mould on wood and stone in stale, wet air
  damp: uniform(0.7),           // 0 dry … 1 dripping: how wet the air keeps bare rock (its humidity)
  rockMoss: uniform(1),         // 0 bare … 1 mossy: how far moss has grown over the hardscape
  surfaceDetail: uniform(1),    // 0 on the Low preset: rock skips its relief, cracks and grain (engine/gfx.js build; a branch, no new shader)
  backdrop: uniform(0),         // 0 the painted relief … 1 black expanding foam dusted with coir (Env.backdrop)
  focus: uniform(new THREE.Vector4(0, 0, 0, 0)),   // a followed animal: xyz its position, w the radius of the see-through (0 off)
  // Half the tank's inside width and depth (cm), read every frame: where the glass is for the view path through the water
  // (shaders.js wet()) and the tank-wide maps (waterfx.js tankUV). A uniform, not a number baked into a node graph, because the
  // creature materials are built once a session (render/creatures/instanced.js) and must follow whichever tank is showing.
  tankHalf: uniform(new THREE.Vector2(45, 22.5)).onFrameUpdate((frame, self) => { self.value.set(TANK.w / 2, TANK.d / 2); }),
};

// The state of the water (Env: tannin, algae, detritus; silt: what erosion has stirred up, 0 … 1) into the shaders.
export function setWater(E, silt = 0) {
  const o = waterOptics({ tannin: E.tannin ?? 0, algae: E.algae ?? 0, dirt: Math.min(1, (E.detritus ?? 0) / 60), silt });
  U.waterDown.value.fromArray(o.down); U.waterSee.value.fromArray(o.see); U.waterGlow.value.fromArray(o.glow); U.tint.value.fromArray(o.tint);
}
setWater({});

// The ground's chemistry for the soil shader (sim/humus.js writes it): R humus, G leaf litter, B fertility,
// over the whole floor (u = x / width + 0.5, v = z / depth + 0.5).
const SOIL_W = 64, SOIL_H = 32;
const soilData = new Uint8Array(SOIL_W * SOIL_H * 4);
export const SOIL = { tex: new THREE.DataTexture(soilData, SOIL_W, SOIL_H, THREE.RGBAFormat) };
SOIL.tex.minFilter = SOIL.tex.magFilter = THREE.LinearFilter;
SOIL.tex.wrapS = SOIL.tex.wrapT = THREE.ClampToEdgeWrapping;
SOIL.tex.needsUpdate = true;
