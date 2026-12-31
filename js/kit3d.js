// Building blocks for scenery. Everything that shares a material is joined into one mesh,
// so a whole street costs the graphics chip about as much as a single house.
import * as THREE from 'three';
import { GLTFLoader } from '../lib/loaders/GLTFLoader.js';
import { billboard, TIME } from './shaders3d.js';
import { seeded } from './scenery.js';
import { canvas } from './sprites.js';
import { DRIVERS } from './drivers.js';

const shade = new Map();
// Colour from 0-255 numbers, remembered so it is only worked out once.
export const rgb = (r, g, b, m = 1) => { const k = r + ',' + g + ',' + b + ',' + m; let c = shade.get(k); if (!c) shade.set(k, c = new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace).multiplyScalar(m)); return c; };
export const WHITE = rgb(255, 255, 255);

export class Kit {
  constructor(world) { this.w = world; this.parts = new Map(); }
  material(key, opts, shadow = true) { this.parts.set(key, { opts, shadow, P: [], N: [], U: [], C: [], I: [] }); }
  // A local set of axes: x runs along the front, y is up, z comes out of the front.
  frame(x, y, z, ry) { return new Frame(this, x, y, z, ry); }
  finish() {
    for (const [, m] of this.parts) {
      if (!m.I.length) continue;
      const g = new THREE.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s));
      A('position', m.P, 3); A('normal', m.N, 3); A('uv', m.U, 2); A('color', m.C, 3); g.setIndex(m.I);
      const mat = m.opts.isMaterial ? m.opts : this.w.mat({ vertexColors: true, ...m.opts }), mesh = this.w.add(g, mat, m.shadow); if (m.opts.transparent) mesh.renderOrder = 3;
    }
  }
}

class Frame {
  constructor(kit, x, y, z, ry) { Object.assign(this, { kit, x, y, z, ry, c: Math.cos(ry), s: Math.sin(ry) }); }
  world(a, b, c) { return [this.x + a * this.c + c * this.s, this.y + b, this.z - a * this.s + c * this.c]; }
  sub(a, b, c, turn = 0) { const p = this.world(a, b, c); return new Frame(this.kit, p[0], p[1], p[2], this.ry + turn); }
  // Four corners, anticlockwise as seen from the front.
  quad(key, a, b, c, d, color = WHITE, uv = [0, 0, 1, 0, 1, 1, 0, 1]) {
    const m = this.kit.parts.get(key); if (!m) throw new Error('UnknownMaterial: ' + key);
    const p = [a, b, c, d].map(v => this.world(...v)), n0 = m.P.length / 3, u = p[1].map((v, i) => v - p[0][i]), v = p[2].map((q, i) => q - p[0][i]);
    let nx = u[1] * v[2] - u[2] * v[1], ny = u[2] * v[0] - u[0] * v[2], nz = u[0] * v[1] - u[1] * v[0]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    for (const q of p) { m.P.push(q[0], q[1], q[2]); m.N.push(nx, ny, nz); m.C.push(color.r, color.g, color.b); } m.U.push(...uv); m.I.push(n0, n0 + 1, n0 + 2, n0, n0 + 2, n0 + 3);
  }
  // A box standing on (x, y, z). uv = [metres per picture across, metres per picture up, offset, offset].
  box(key, x, y, z, w, h, d, color = WHITE, { uv = null, top = key, topColor = color, front = true } = {}) {
    const X = w / 2, Z = d / 2, t = y + h, U = (wide, o) => uv ? [o, uv[3] || 0, o + wide / uv[0], uv[3] || 0, o + wide / uv[0], (uv[3] || 0) + h / uv[1], o, (uv[3] || 0) + h / uv[1]] : [0, 0, 1, 0, 1, 1, 0, 1], o = uv?.[2] || 0;
    if (front) this.quad(key, [x - X, y, z + Z], [x + X, y, z + Z], [x + X, t, z + Z], [x - X, t, z + Z], color, U(w, o));
    this.quad(key, [x + X, y, z + Z], [x + X, y, z - Z], [x + X, t, z - Z], [x + X, t, z + Z], color, U(d, o)); this.quad(key, [x + X, y, z - Z], [x - X, y, z - Z], [x - X, t, z - Z], [x + X, t, z - Z], color, U(w, o)); this.quad(key, [x - X, y, z - Z], [x - X, y, z + Z], [x - X, t, z + Z], [x - X, t, z - Z], color, U(d, o));
    if (top) this.quad(top, [x - X, t, z + Z], [x + X, t, z + Z], [x + X, t, z - Z], [x - X, t, z - Z], topColor, top === key && uv ? [0, 0, .02, 0, .02, .02, 0, .02] : [0, 0, w / 4, 0, w / 4, d / 4, 0, d / 4]);
  }
  // A pitched roof whose ridge runs along x, with the triangle ends filled in.
  gable(key, x, y, z, w, h, d, color, { ends = key, endColor = color, over = .5, tile = 3 } = {}) {
    const X = w / 2 + over, Z = d / 2 + over, slope = Math.hypot(Z, h), dy = -h * over / (d / 2), u = [0, 0, 2 * X / tile, 0, 2 * X / tile, slope / tile, 0, slope / tile];
    this.quad(key, [x - X, y + dy, z + Z], [x + X, y + dy, z + Z], [x + X, y + h, z], [x - X, y + h, z], color, u); this.quad(key, [x + X, y + dy, z - Z], [x - X, y + dy, z - Z], [x - X, y + h, z], [x + X, y + h, z], color, u);
    for (const e of [-1, 1]) { const q = x + e * w / 2, D = d / 2 * e; this.quad(ends, [q, y, z + D], [q, y, z - D], [q, y + h - .05, z], [q, y + h - .05, z], endColor, [0, 0, .03, 0, .03, .03, 0, .03]); }
  }
  // A straight bar between two points: masts, legs, cables, crane arms.
  rod(key, a, b, r, color = WHITE, sides = 4, r2 = r) {
    const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d) || 1, n = d.map(v => v / l), up = Math.abs(n[1]) > .9 ? [1, 0, 0] : [0, 1, 0]; let p = [up[1] * n[2] - up[2] * n[1], up[2] * n[0] - up[0] * n[2], up[0] * n[1] - up[1] * n[0]]; const pl = Math.hypot(...p); p = p.map(v => v / pl); const q = [n[1] * p[2] - n[2] * p[1], n[2] * p[0] - n[0] * p[2], n[0] * p[1] - n[1] * p[0]];
    const at = (o, k, rr) => { const t = k / sides * 6.28318 + .785, c = Math.cos(t) * rr, s = Math.sin(t) * rr; return o.map((v, i) => v + p[i] * c + q[i] * s); };
    for (let k = 0; k < sides; k++) this.quad(key, at(a, k, r), at(a, k + 1, r), at(b, k + 1, r2), at(b, k, r2), color, [k / sides, 0, (k + 1) / sides, 0, (k + 1) / sides, l / 4, k / sides, l / 4]);
  }
  cone(key, x, y, z, r0, r1, h, sides, color, wrap = 1) { const at = (k, r, yy) => { const t = -k / sides * 6.28318; return [x + Math.cos(t) * r, yy, z + Math.sin(t) * r]; }; for (let k = 0; k < sides; k++) this.quad(key, at(k, r0, y), at(k + 1, r0, y), at(k + 1, r1, y + h), at(k, r1, y + h), color, [k / sides * wrap, 0, (k + 1) / sides * wrap, 0, (k + 1) / sides * wrap, h / 4, k / sides * wrap, h / 4]); }
}

// ───────── Lots of the same thing
export function instanced(world, geo, mat, list, { shadow = true, color = null } = {}) {
  if (!list.length) return null; const im = new THREE.InstancedMesh(geo, mat, list.length), o = new THREE.Object3D(); list.forEach((p, i) => { o.position.set(p.x, p.y, p.z); o.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0, 'YXZ'); const s = p.s ?? 1; if (Array.isArray(s)) o.scale.set(...s); else o.scale.setScalar(s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); if (color) im.setColorAt(i, color(p, i)); });
  im.castShadow = shadow && world.tier >= 4; im.receiveShadow = world.tier >= 4; im.computeBoundingSphere(); world.group.add(im); return im;
}

// The same, split into patches of ground. A patch out of sight is skipped, a far one uses the simpler shape `lo`,
// and past `far` metres it is not drawn at all. World.focus() makes the choice each frame.
export function spread(world, list, hi, lo, mat, { near = 60, far = 1e9, size = 90, shadow = true, color = null, shadowMat = null } = {}) {
  const cells = new Map(); for (const o of list) { const k = Math.floor(o.x / size) + ',' + Math.floor(o.z / size); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(o); }
  for (const c of cells.values()) { const x = c.reduce((a, o) => a + o.x, 0) / c.length, z = c.reduce((a, o) => a + o.z, 0) / c.length, r = Math.max(...c.map(o => Math.hypot(o.x - x, o.z - z))), make = g => { const m = g && instanced(world, g, mat, c, { shadow, color }); if (m && shadowMat) m.customDepthMaterial = shadowMat; return m; }, b = make(lo), a = hi && hi !== lo ? make(hi) : null; world.patches.push({ x, z, r, a, b, near, far }); }
}

// Spectators, crew and marshals, made in Blender in ten poses. Items: {x, y, z, ry, s, v, shirt, pose}.
// The model says which part of the body each point is, how shaded it is and how freely it moves; clothes, skin and hair are picked here per person.
const SHIRTS = [[214, 52, 44], [238, 236, 228], [44, 92, 176], [240, 190, 50], [40, 44, 54], [70, 140, 88], [126, 146, 176], [196, 116, 60], [150, 60, 110], [104, 180, 210]];
// How each pose moves: jump, arm swing, clapping.
const MOVES = { cheer: [.07, .13, 0], sitcheer: [.02, .15, 0], clap: [.01, 0, .06], flag: [0, .22, 0], photo: [0, .012, 0] }, CREW = { crew: 1, gun: 1, tyre: 1, flag: 2 };
export function people(world, list, fine) {
  const poses = {}; for (const p of list) (poses[p.pose] ??= []).push(p);
  for (const [pose, group] of Object.entries(poses)) {
    const mat = world.mat({ rough: .9, side: pose === 'flag' ? THREE.DoubleSide : THREE.FrontSide }), move = new THREE.Vector3(...(MOVES[pose] || [0, .01, 0])), kind = CREW[pose] || 0;
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uTime: TIME, uMove: { value: move }, uKind: { value: kind } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aBody; uniform float uTime, uKind; uniform vec3 uMove;').replace('#include <color_vertex>', `#include <color_vertex>
        { float h = fract(sin(float(gl_InstanceID) * 12.9898) * 43758.5453), k = fract(h * 17.3), part = floor(aBody.r * 8. + .5); vec3 shirt = vColor.rgb;
          if (part > 5.5) vColor.rgb = vec3(.85, .62, .02); else if (part > 4.5) vColor.rgb = vec3(.42); else if (part > 3.5) vColor.rgb = vec3(.022);
          else if (part > 2.5) vColor.rgb = uKind == 1. ? vec3(.62) : h < .3 ? vec3(.02, .015, .01) : h < .6 ? vec3(.09, .045, .02) : h < .75 ? vec3(.4, .27, .1) : h < .85 ? vec3(.5) : shirt;
          else if (part > 1.5) vColor.rgb = uKind > 0. ? shirt : k < .5 ? vec3(.03, .045, .09) : k < .75 ? vec3(.2, .16, .1) : vec3(.03);
          else if (part > .5) vColor.rgb = mix(vec3(.62, .36, .23), vec3(.16, .08, .045), k * k); vColor.rgb *= aBody.g; }`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        { float h = fract(sin(float(gl_InstanceID) * 78.233) * 43758.5453), t = uTime * (4.5 + 3.5 * h) + h * 40., w = aBody.b, go = smoothstep(-.35, .3, sin(uTime * .55 + h * 6.28)); // everyone rests now and then
          transformed.y += max(0., sin(t)) * uMove.x * go; transformed.x += sin(t * .8) * uMove.y * w * mix(.25, 1., go); transformed.z += cos(t * .6) * uMove.y * w * .5 * go;
          transformed.x -= sign(position.x) * uMove.z * w * (.5 + .5 * sin(t * 2.2)) * go; transformed.x += sin(uTime * .8 + h * 20.) * .012 * position.y; }`);
    };
    const shape = l => { const g = world.tex.peopleShapes[pose + '_' + l + '_']; if (g.attributes.color) { g.setAttribute('aBody', g.attributes.color); g.deleteAttribute('color'); } return g; };
    spread(world, group, fine ? shape('hi') : null, shape('lo'), mat, { near: 9, far: 480, size: 34, shadow: false, color: p => p.shirt || rgb(...SHIRTS[p.v * 9.99 | 0]) });
  }
}

// Photographs of plants that turn to face the camera. Items: {x, y, z, w, h, cell, tint, flip}
export function plantCards(world, list, map) {
  if (!list.length) return; const n = list.length, q = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), g = new THREE.InstancedBufferGeometry(); g.index = q.index; for (const a of ['position', 'uv', 'normal']) g.attributes[a] = q.attributes[a]; g.instanceCount = n;
  const I = new Float32Array(n * 4), S = new Float32Array(n * 3), T = new Float32Array(n * 3), C = new Float32Array(n); list.forEach((p, i) => { I.set([p.x, p.y, p.z, 0], i * 4); S.set([p.w, p.h, p.flip ? -1 : 1], i * 3); T.set(p.tint || [1, 1, 1], i * 3); C[i] = p.cell; });
  for (const [k, a, s] of [['aInst', I, 4], ['aSize', S, 3], ['aTint', T, 3], ['aCell', C, 1]]) g.setAttribute(k, new THREE.InstancedBufferAttribute(a, s));
  const hi = world.tier >= 4, base = { map, alphaTest: .4, side: THREE.DoubleSide }, m = hi ? billboard(new THREE.MeshStandardMaterial({ ...base, roughness: 1, envMapIntensity: 1.3 }), true) : billboard(new THREE.MeshLambertMaterial(base), false), mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; world.group.add(mesh);
  if (hi) { mesh.castShadow = true; mesh.customDepthMaterial = billboard(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: .4, side: THREE.DoubleSide }), false); }
}

// 3D models, kept so each is only read once: scanned rocks, and the grandstand made in Blender.
const shapes = {};
export const loadShapes = file => shapes[file] ??= import('../lib/' + file + '.js').then(m => new GLTFLoader().parseAsync(Uint8Array.from(atob(m.default), c => c.charCodeAt(0)).buffer, '')).then(g => {
  const out = {}; g.scene.updateMatrixWorld(true); g.scene.traverse(m => { if (!m.isMesh) return; const G = m.geometry, f = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'uv', 'color']) { const a = G.attributes[n]; if (!a) continue; const b = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) b[i * a.itemSize + k] = a.getComponent(i, k); f.setAttribute(n, new THREE.BufferAttribute(b, a.itemSize)); } f.setIndex(G.index); f.applyMatrix4(m.matrixWorld); f.normalizeNormals(); out[m.name || m.parent.name] = f; }); return out;
});

// ───────── Pictures: scanned photos plus a few signs painted here. Only what this circuit needs is fetched.
const NEEDS = {
  city: { fronts: ['brick', 'grey', 'rust', 'stone', 'glass'], photos: ['paving'], rocks: 0 }, docks: { fronts: ['panel'], photos: ['container', 'corrugated'], rocks: 0 },
  desert: { photos: ['cliff'], rocks: 1 }, alpine: { photos: ['cliff'], rocks: 1 }, quarry: { photos: ['quarry', 'corrugated'], rocks: 1 }, salt: { photos: ['cliff', 'corrugated'], rocks: 1 }, tropic: { photos: ['cliff'], rocks: 1 },
  park: { photos: [] }, fen: { photos: [] }, autumn: { photos: [], rocks: 1 },
};
export async function loadPlaces(out, tier, name, low, { fin, shrink, painted }) {
  const need = NEEDS[name], L = new THREE.ImageLoader(), hi = tier >= 4, fine = tier === 5 && !low, jobs = [];
  const photo = (key, file, srgb = true) => jobs.push(L.loadAsync(`tex/${file}.jpg`).then(im => { const t = hi && !low ? new THREE.Texture(im) : new THREE.CanvasTexture(shrink(im, tier === 3 ? 256 : 512)); t.needsUpdate = true; out[key] = fin(t, srgb); }));
  for (const f of need.fronts || []) { photo('front_' + f, 'front_' + f); if (hi) photo('front_' + f + '_r', 'front_' + f + '_r', false); } if (name === 'docks') photo('front_panel_lit', 'front_panel_lit');
  for (const p of need.photos) if (p === 'container') { photo('container', 'container'); if (fine) photo('container_n', 'container_n', false); } else if (p === 'paving' || p === 'cliff' || p === 'quarry') photo(p, p);
  jobs.push(new THREE.TextureLoader().loadAsync('tex/plants.webp').then(t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; out.plants = t; }));
  if (hi && name === 'city') jobs.push(new THREE.TextureLoader().loadAsync('tex/light_city.webp').then(t => { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; out.baked = t; }));
  if (need.rocks) { jobs.push(loadShapes('rocks').then(r => { out.rockShapes = r; })); for (const k of ['boulder1', 'boulder2', 'cliff1', 'cliff2', 'face']) photo('rock_' + k, 'rock_' + k); }
  jobs.push(loadShapes('grandstand').then(r => { out.standShapes = r; }), loadShapes('pits').then(r => { out.pitShapes = r; }), loadShapes('people').then(r => { out.peopleShapes = r; }));
  const q = tier === 3 ? .5 : 1, R = seeded('paint' + name), font = (px, w = 900) => `${w} ${px}px "Saira Extra Condensed","Arial Narrow",Arial,sans-serif`;
  const sign = (g, x, y, w, h, text, bg, fg, italic = false) => { g.fillStyle = bg; g.fillRect(x, y, w, h); g.fillStyle = fg; g.font = (italic ? 'italic ' : '') + font(h * .74); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x + w / 2, y + h * .56, w * .9); };
  // Trackside advertising: eight boards on one sheet, two across and four down.
  out.boards = painted(1024 * q, 512 * q, (g, w, h) => ADS.forEach(([t, a, b], i) => sign(g, i % 2 * w / 2, (i >> 1) * h / 4, w / 2, h / 4, t, a, b, true))); out.boards.wrapS = out.boards.wrapT = THREE.ClampToEdgeWrapping;
  out.teams = painted(1024 * q, 512 * q, (g, w, h) => DRIVERS.forEach((d, i) => sign(g, i % 2 * w / 2, (i >> 1) * h / 4, w / 2, h / 4, `${d.look.number}  ${d.name.toUpperCase()}`, d.color, d.color2)));
  out.numbers = painted(512 * q, 256 * q, (g, w, h) => ['150', '100', '50', 'P'].forEach((t, i) => { sign(g, i * w / 4, 0, w / 4, h, t, i === 3 ? '#1b4fae' : '#f4f4f0', i === 3 ? '#fff' : '#111'); if (i < 3) { g.fillStyle = '#d2261f'; for (let k = 0; k <= 2 - i; k++) g.fillRect(i * w / 4 + 8 * q, h - (k + 1) * 30 * q, w / 4 - 16 * q, 16 * q); } }));
  out.mesh = painted(64, 64, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(150,156,162,1)'; g.lineWidth = 3; g.strokeRect(0, 0, w, h); });
  out.shops = painted(2048 * q, 256 * q, (g, w, h) => { const u = w / 8; SHOPS.forEach(([t, a, b, cloth], i) => { const x = i * u; g.fillStyle = '#d8d0c2'; g.fillRect(x, 0, u, h); g.fillStyle = a; g.fillRect(x + u * .05, h * .04, u * .9, h * .96); sign(g, x + u * .08, h * .07, u * .84, h * .17, t, a, b); const glass = (X, Y, W, H) => { const G = g.createLinearGradient(X, Y, X + W * .4, Y + H); G.addColorStop(0, '#3d4a54'); G.addColorStop(.5, '#1d2429'); G.addColorStop(1, '#2c3236'); g.fillStyle = G; g.fillRect(X, Y, W, H); g.fillStyle = 'rgba(255,214,150,.22)'; g.fillRect(X, Y + H * .08, W, H * .16); for (let k = 0; k < 7; k++) { g.fillStyle = `hsla(${R() * 360 | 0},45%,${35 + R() * 30 | 0}%,.75)`; const s = H * (.08 + R() * .16); g.fillRect(X + W * (.04 + R() * .84), Y + H - s - H * .06, W * .09, s); } g.strokeStyle = b; g.lineWidth = 3 * q; g.strokeRect(X, Y, W, H); }; glass(x + u * .1, h * .32, u * .5, h * .5); g.fillStyle = b; g.fillRect(x + u * .65, h * .3, u * .26, h * .7); glass(x + u * .68, h * .33, u * .2, h * .46); }); });
  // Plaster wall with shuttered windows, tinted per house.
  out.stucco = painted(512 * q, 512 * q, (g, w, h) => { g.fillStyle = '#f1ece2'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(${R() < .5 ? '90,80,70' : '255,255,255'},${R() * .05})`; g.fillRect(R() * w, R() * h, 4 + R() * 40 * q, 3 + R() * 24 * q); } const u = w / 4, v = h / 3; for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) { const X = x * u + u * .33, Y = y * v + v * .24, W = u * .34, H = v * .54, shut = R() < .14; g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(X - W * .5, Y + H, W * 2.04, v * .035); g.fillStyle = '#d9d2c4'; g.fillRect(X - 5 * q, Y - 6 * q, W + 10 * q, H + 12 * q); if (shut) g.fillStyle = '#5c7a72'; else { const G = g.createLinearGradient(X, Y, X + W, Y + H); G.addColorStop(0, '#53636e'); G.addColorStop(.45, '#20282e'); G.addColorStop(1, '#38434a'); g.fillStyle = G; } g.fillRect(X, Y, W, H); if (!shut) { g.fillStyle = '#ece6da'; g.fillRect(X + W / 2 - 2 * q, Y, 4 * q, H); g.fillRect(X, Y + H * .4, W, 3 * q); } for (const s of [-1, 1]) { const sx = s < 0 ? X - W * .5 - 4 * q : X + W + 4 * q; g.fillStyle = '#56736b'; g.fillRect(sx, Y, W * .5, H); g.fillStyle = 'rgba(0,0,0,.22)'; for (let k = 0; k < H; k += 6 * q) g.fillRect(sx + 3 * q, Y + k, W * .5 - 6 * q, 2 * q); } } });
  out.tiles = painted(256 * q, 256 * q, (g, w, h) => { const n = 10; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const l = 62 + R() * 26; g.fillStyle = `hsl(0 0% ${l}%)`; const X = (x + (y & 1) * .5) * w / n; g.fillRect(X, y * h / n, w / n, h / n); if (X + w / n > w) g.fillRect(X - w, y * h / n, w / n, h / n); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(0, (y + 1) * h / n - 4 * q, w, 4 * q); } });
  out.wood = painted(256 * q, 256 * q, (g, w, h) => { const n = 12; for (let y = 0; y < n; y++) { g.fillStyle = `hsl(0 0% ${66 + R() * 22}%)`; g.fillRect(0, y * h / n, w, h / n); for (let k = 0; k < 14; k++) { g.fillStyle = `rgba(0,0,0,${R() * .1})`; g.fillRect(R() * w, (y + R()) * h / n, 20 + R() * 90, 1); } g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(0, (y + 1) * h / n - 3 * q, w, 3 * q); } });
  out.thatch = painted(256 * q, 256 * q, (g, w, h) => { g.fillStyle = '#a08a5c'; g.fillRect(0, 0, w, h); for (let k = 0; k < 2600; k++) { g.fillStyle = `hsla(${36 + R() * 12},${28 + R() * 20}%,${30 + R() * 40}%,.6)`; g.fillRect(R() * w, R() * h, 2 * q, 10 + R() * 40 * q); } });
  if (hi && name === 'docks') out.pool = (() => { const c = canvas(128, 128), g = c.getContext('2d'), a = g.createRadialGradient(64, 64, 0, 64, 64, 64); a.addColorStop(0, 'rgba(255,190,120,1)'); a.addColorStop(.3, 'rgba(255,170,96,.5)'); a.addColorStop(1, 'rgba(255,150,80,0)'); g.fillStyle = a; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
  await Promise.all(jobs);
}
const ADS = [['HALDEN TYRES', '#ffcc00', '#141414'], ['BACKFIRE', '#e5261f', '#fff'], ['OKTANE 98', '#1b4fae', '#fff'], ['TORQUE AND SONS', '#f2f2ee', '#16161a'], ['NITRA', '#0c0c10', '#37d3ff'], ['PIT LANE COFFEE', '#4a2c1c', '#f4e4c8'], ['VELOCE WATCHES', '#103c30', '#e8d9a0'], ['KESTREL OIL', '#f4f4f0', '#c8241c']];
const SHOPS = [['CAFE DEL PUERTO', '#1f4a44', '#f2e6c8'], ['LIBRERIA', '#7a2a24', '#f6ead0'], ['GELATO', '#e8d6c0', '#b03a4a'], ['FARMACIA', '#e9ece8', '#1f7a4a'], ['BAR MARINA', '#1c3558', '#f4f0e0'], ['FLORES', '#4a5a34', '#f4ecd2'], ['PANADERIA', '#8a5a2c', '#fff1d4'], ['MERCADO', '#2a2a2e', '#ffd24a']];
