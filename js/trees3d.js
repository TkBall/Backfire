// Solid trees beside the road (Today, Full detail). Each one is the very tree its flat photo was taken of, so the two can
// trade places at a distance: the photo beyond SWAP metres, the real thing inside it, blended over a few metres.
import * as THREE from 'three';
import { TIME, GLOW, EYE } from './shaders3d.js';
import { loadShapes, spread } from './kit3d.js';

export const SWAP = 46;
const KINDS = ['oak', 'ash', 'pine', 'aspen', 'palm'];
export async function loadTrees(out, cells, fin) {
  const kinds = [...new Set(cells.map(c => c >> 1))], L = new THREE.TextureLoader(); out.treeShapes = {}; out.bark = {}; out.leaf = {};
  await Promise.all(kinds.map(async k => { const n = KINDS[k], jobs = [loadShapes('tree-' + n).then(s => Object.assign(out.treeShapes, s))]; if (k < 4) jobs.push(L.loadAsync(`tex/bark_${n}.jpg`).then(t => { out.bark[k] = fin(t); }), L.loadAsync(`tex/leaf_${n}.webp`).then(t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; out.leaf[k] = t; })); await Promise.all(jobs); }));
}
const swap = (src, find, put) => { if (!src.includes(find)) throw new Error('ShaderChunkMissing: ' + find); return src.replace(find, put); };
// Hides the tree beyond the swap distance, lets it sway, and lights the leaves as one round crown.
function living(mat, leafy, depth = false) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTime: TIME, uEye: EYE, uGlow: GLOW });
    s.vertexShader = swap(s.vertexShader, '#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uEye; varying float vFade;');
    s.vertexShader = swap(s.vertexShader, '#include <begin_vertex>', `#include <begin_vertex>
      { vec3 root = instanceMatrix[3].xyz; float d = distance(root.xz, uEye.xz); vFade = smoothstep(${SWAP - 3}., ${SWAP + 3}., d); float t = uTime * 1.3 + root.x, h = position.y * position.y; transformed.x += sin(t) * .012 * h; transformed.z += cos(t * .8) * .009 * h; ${leafy ? 'transformed += sin(uTime * 3.1 + position * 60. + root.x) * .0022;' : ''} if (d > ${SWAP + 3}.) transformed = vec3(0.); }`);
    s.fragmentShader = swap(s.fragmentShader, '#include <common>', '#include <common>\nvarying float vFade; uniform vec3 uGlow;');
    s.fragmentShader = swap(s.fragmentShader, '#include <map_fragment>', '#include <map_fragment>\nif (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) < vFade) discard;');
    if (leafy && !depth) { s.fragmentShader = swap(s.fragmentShader, '#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); nonPerturbedNormal = normal;'); s.fragmentShader = swap(s.fragmentShader, '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uGlow;'); }
  }; mat.customProgramCacheKey = () => 'living' + leafy + depth; return mat;
}
// list: {x, y, z, k: height in metres, cell, tint, ry}
export function solidTrees(world, list) {
  const { tex } = world, byCell = {}; for (const t of list) (byCell[t.cell] ??= []).push({ ...t, s: t.k });
  for (const [cell, group] of Object.entries(byCell)) {
    const kind = cell >> 1, palm = kind === 4, o = { far: SWAP + 4, size: 36 };
    const wood = living(world.mat({ vertexColors: true, map: tex.bark[kind] || null, rough: .95, color: new THREE.Color(palm ? 0xffffff : [0xb8ab92, 0xb4afa2, 0xa89a8c, 0xe8e6e0][kind]).multiplyScalar(palm ? 1.35 : 2.3) }), false), leaves = living(world.mat({ vertexColors: true, map: tex.leaf[kind] || tex.blank, alphaTest: palm ? 0 : .4, side: THREE.DoubleSide, rough: 1, env: 1.3 }), true);
    spread(world, group, null, tex.treeShapes[`t${cell}_wood`], wood, { ...o, color: () => WHITE }); spread(world, group, null, tex.treeShapes[`t${cell}_leaf`], leaves, { ...o, color: t => t.tint, shadowMat: living(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex.leaf[kind] || tex.blank, alphaTest: palm ? 0 : .4, side: THREE.DoubleSide }), true, true) });
  }
}
const WHITE = new THREE.Color(1, 1, 1);
