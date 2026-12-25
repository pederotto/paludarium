// Loads the textures and models in assets/ (see CREDITS.md: Poly Haven CC0,
// SeedThree MIT). Everything still renders while they stream in.

import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { SLOTS, GROUND_SETS, groundFile } from '../content/ground.js';
import { getFile, keepGood } from '../util/netfile.js';

const loader = new THREE.TextureLoader();
const base = new URL(`${import.meta.env.BASE_URL}assets/`, location.href);

// A picture that did not come is asked for again, three times in all (the thing it covers is drawn without it meanwhile).
function again(t, path, n) {
  if (n >= 3) { console.warn('texture', path, 'did not load'); return; }
  setTimeout(() => loader.load(new URL(path, base).href, (r) => { t.image = r.image; t.needsUpdate = true; }, undefined, () => again(t, path, n + 1)), 600 * n);
}

function load(path, { srgb = true, repeat = true } = {}) {
  const t = loader.load(new URL(path, base).href, undefined, undefined, () => again(t, path, 1));
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 16;   // the floor is seen at a grazing angle; the renderer clamps to what the GPU allows
  return t;
}

// A texture whose alpha channel is DATA, not transparency (the orchid petal relief): decoded unpremultiplied and flipped at decode, filled in
// when the file arrives like the others.
const bitmapLoader = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
function loadData(path) {
  const t = new THREE.Texture();
  t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.generateMipmaps = true; t.anisotropy = 4;
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  const go = (n) => bitmapLoader.load(new URL(path, base).href, (bmp) => { t.image = bmp; t.needsUpdate = true; }, undefined, (e) => { if (n < 3) setTimeout(() => go(n + 1), 600 * n); else console.warn('texture', path, e); });
  go(1);
  return t;
}

// Ground palettes (content/ground.js): the six terrain slots wear another set of pictures. The slot textures keep their size (512),
// so only the image and the upload change; a picture is fetched once. Returns when every slot has its picture.
const groundImages = new Map();
const groundShown = SLOTS.map((s) => GROUND_SETS.forest[s]);   // the file each slot wears now (what TEX.ground loads below)
const groundWanted = groundShown.slice();                          // the file the latest call asked for: calls overlap (a tank reset asks for the forest set, a preset then for its own), the last one wins
export async function setGroundSet(set) {
  await Promise.all(SLOTS.map(async (slot, k) => {
    const file = groundWanted[k] = groundFile(set, slot);
    if (groundShown[k] === file || !TEX.ground[k]) return;
    const img = await keepGood(groundImages, file, () => loader.loadAsync(new URL('ground/' + file, base).href).then((t) => t.image)).catch(() => null);
    if (!img || groundWanted[k] !== file || groundShown[k] === file) return;
    groundShown[k] = file;
    TEX.ground[k].image = img;
    TEX.ground[k].needsUpdate = true;
  }));
}

export const TEX = {
  // Same order as MATERIALS in config.js.
  ground: [
    load('ground/forest_ground_04.jpg'),
    load('ground/clean_pebbles.jpg'),
    load('ground/gravel.jpg'),
    load('ground/mossy_rock.jpg'),
    load('ground/moss.jpg'),
    load('ground/lichen_rock.jpg'),
  ],
  cliff: load('ground/cliff_side.jpg'),
  cliffNormal: load('ground/cliff_side_normal.jpg', { srgb: false }),
  lichen: load('ground/lichen_rock.jpg'),
  lichenNormal: load('ground/lichen_rock_normal.jpg', { srgb: false }),
  mossyRock: load('ground/mossy_rock.jpg'),
  mossyRockNormal: load('ground/mossy_rock_normal.jpg', { srgb: false }),
  rockNormal: load('ground/rock_normal.jpg', { srgb: false }),
  // Furrowed bark for every wood piece, baked by tools/bake-bark.mjs (the height is in the alpha channel; sim/decor.js barkMaterial).
  bark: load('ground/bark_furrowed.webp'),
  barkNormal: load('ground/bark_furrowed_normal.webp', { srgb: false }),
  // The orchid petal atlas (Blender bake, art-src/orchids/petal_bake.py): R ink, G tone, B glint per tile; render/flowers.js reads it.
  petals: load('orchids/petals.webp', { srgb: false, repeat: false }),
  // and its relief: R,G slopes, B roughness x2, A thickness (petal_relief_bake.py)
  petalsN: loadData('orchids/petals_n.webp'),
  cards: {
    fern: load('cards/fern.png', { repeat: false }),
    cattail: load('cards/cattail.png', { repeat: false }),
    grassTuft: load('cards/grass_tuft.png', { repeat: false }),
    bilberry: load('cards/bilberry.png', { repeat: false }),
  },
};

// A binary file under assets/ as an ArrayBuffer, or null when it cannot be had (the caller draws without it).
export async function loadBinary(path) {
  try { return await getFile(new URL(path, base).href); } catch { return null; }
}

// glTF models (Poly Haven), loaded once and shared.
// Meshes are meshopt-compressed and textures WebP (tools/compress-models.mjs): 3.1 MB instead of 5 MB to download.
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map();
const bytes = new Map();
const fetchModel = (name) => keepGood(bytes, name, () => getFile(new URL(`models/${name}.glb`, base).href));
export const loadModel = (name) => keepGood(cache, name, () => fetchModel(name).then((b) => gltf.parseAsync(b, '')).finally(() => bytes.delete(name)));
// Asks for several models' files at once; loadModel then only has to unpack them, one after the other. (They used to be fetched one after the other as well:
// a round trip to the server for every model of the title tank.)
export function fetchModels(names) { for (const n of names) if (!cache.has(n)) fetchModel(n).catch(() => {}); }

// Every mesh in a model as { name, geometry, material }, with the model's
// node transforms baked in and converted from metres to centimetres.
export async function modelParts(name) {
  const g = await loadModel(name);
  g.scene.updateMatrixWorld(true);
  const parts = [];
  const cm = new THREE.Matrix4().makeScale(100, 100, 100);
  g.scene.traverse((o) => {
    if (!o.isMesh) return;
    const geo = o.geometry.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(cm, o.matrixWorld));
    geo.computeBoundingBox();
    parts.push({ name: o.name, geometry: geo, material: o.material });
  });
  return parts;
}
