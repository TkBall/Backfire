// Car bodies: hand-made boxes for 1993 and 1997, the detailed model (at three detail levels) afterwards.
import * as THREE from 'three';
import { GLTFLoader } from './../lib/loaders/GLTFLoader.js';
import { paintScheme, paintMaterial, carbonMaterial, buildWing, buildTrim, buildRim, tyreLettering } from './liveries.js';
import { SHAPES, reshaper, slider, reshape, seatOf, seater } from './shapes.js';

let modelPromise = null;
const loadModel = () => modelPromise ??= import('./../lib/car-model.js').then(m => new GLTFLoader().parseAsync(Uint8Array.from(atob(m.default), c => c.charCodeAt(0)).buffer, '')).then(g => {
  // Move every vertex to its real place on the car, so paint schemes can be projected by position.
  g.scene.updateMatrixWorld(true); g.scene.traverse(m => { if (!m.isMesh) return; const G = m.geometry; for (const n of ['position', 'normal']) { const a = G.attributes[n], f = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) f.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3); G.setAttribute(n, new THREE.BufferAttribute(f, 3)); } G.applyMatrix4(m.matrixWorld); });
  g.scene.traverse(o => { o.position.set(0, 0, 0); o.quaternion.identity(); o.scale.setScalar(1); }); return g.scene;
});
let partsPromise = null;
const loadParts = () => partsPromise ??= import('./../lib/car-parts.js').then(m => new GLTFLoader().parseAsync(Uint8Array.from(atob(m.default), c => c.charCodeAt(0)).buffer, '')).then(g => { const out = {}; g.scene.updateMatrixWorld(true); g.scene.traverse(m => { if (!m.isMesh) return; const G = new THREE.BufferGeometry(); for (const n of ['position', 'normal', 'color']) { const a = m.geometry.attributes[n], k = 3, f = new Float32Array(a.count * k); for (let i = 0; i < a.count; i++) for (let q = 0; q < k; q++) f[i * k + q] = a.getComponent(i, q); G.setAttribute(n, new THREE.BufferAttribute(f, k)); } G.setIndex(m.geometry.index); G.applyMatrix4(m.matrixWorld); G.setAttribute('aCar', G.attributes.position); out[m.name || m.parent.name] = G; }); return out; });
const C = h => new THREE.Color(h);
// Reshaped copies of the model's parts, made once for each body shape.
const bent = new Map();
function bend(geo, name, make = reshaper) { const move = make(name); if (!move) { geo.attributes.aCar || geo.setAttribute('aCar', geo.attributes.position); return geo; } const k = geo.uuid + name; if (!bent.has(k)) bent.set(k, reshape(geo, move)); return bent.get(k); }

// Two cheap stand-ins for a detailed car. `distant` is the whole car joined into three pieces, for cars far away.
// `shadow` is one plain shape that is never seen: it only casts the car's shadow, instead of every part casting its own.
function simplify({ group, body, wheels, close, far, lamp, paint, carbon, wing, extras, form, own, src }) {
  const swap = far.length > 0; if (swap) { for (const o of close) o.visible = false; for (const o of far) o.visible = true; } group.updateMatrixWorld(true);
  const sets = { paint: [], lamp: [], rest: [] }, shown = o => { for (let q = o; q && q !== group; q = q.parent) if (!q.visible) return false; return true; }, solid = [];
  group.traverse(m => { if (!m.isMesh || !shown(m) || m.parent === wing) return; const g = m.geometry, M = m.matrixWorld, mat = m.material, pos = g.attributes.position.clone().applyMatrix4(M), nor = g.attributes.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(M)), col = g.attributes.color, idx = g.index; solid.push({ car: g.attributes.aCar || pos, pos, nor, col, idx, mat, uv: g.attributes.uv }); });
  const join = (list, tint) => { const P = [], N = [], C = [], U = [], I = [], A = []; for (const { car, pos, nor, col, idx, mat, uv } of list) { const base = P.length / 3, k = mat === carbon ? { r: .012, g: .012, b: .013 } : mat.color; for (let i = 0; i < pos.count; i++) { P.push(pos.getX(i), pos.getY(i), pos.getZ(i)); const q = car || pos; A.push(q.getX(i), q.getY(i), q.getZ(i)); N.push(nor.getX(i), nor.getY(i), nor.getZ(i)); U.push(uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0); const c = col && mat.vertexColors; C.push((c ? col.getX(i) : 1) * (tint ? k.r : 1), (c ? col.getY(i) : 1) * (tint ? k.g : 1), (c ? col.getZ(i) : 1) * (tint ? k.b : 1)); } for (let i = 0; i < (idx ? idx.count : pos.count); i++) I.push(base + (idx ? idx.getX(i) : i)); } const g = new THREE.BufferGeometry(); for (const [n, a, s] of [['position', P, 3], ['normal', N, 3], ['color', C, 3], ['uv', U, 2], ['aCar', A, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); g.setIndex(I); return g; };
  let distant = null, farWing = null; if (!own) { distant = new THREE.Group(); for (const s of solid) sets[s.mat === paint ? 'paint' : s.mat === lamp ? 'lamp' : 'rest'].push(s); for (const [k, list] of Object.entries(sets)) if (list.length) { const m = new THREE.Mesh(join(list, k === 'rest'), k === 'paint' ? paint : k === 'lamp' ? lamp : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .25, side: THREE.DoubleSide })); m.receiveShadow = true; distant.add(m); } const w = farWing = wing.clone(); distant.add(w); distant.visible = false; group.add(distant); }
  const plain = o => { const l = []; src.getObjectByName(o).traverse(m => m.isMesh && !/Glass/.test(m.material.name) && l.push(m)); return l; };
  const raw = (m, M = null, geo = m.geometry) => ({ pos: M ? geo.attributes.position.clone().applyMatrix4(M) : geo.attributes.position, nor: geo.attributes.normal, idx: geo.index, mat: { color: m.material.color } }), bits = [...plain('lo_body').map(m => raw(m, null, bend(m.geometry, form))), ...wheels.flatMap(w => plain('lo_tyre').map(m => raw(m, new THREE.Matrix4().makeTranslation(w.hub.position))))]; for (const o of [wing, extras]) o.traverse(m => { if (m.isMesh) bits.push(raw(m, m.matrixWorld)); });
  const g = join(bits, false), all = g.index.count, shadow = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide })); shadow.castShadow = true; g.setDrawRange(0, 0); shadow.frustumCulled = true; shadow.onBeforeShadow = () => g.setDrawRange(0, all); shadow.onAfterShadow = () => g.setDrawRange(0, 0);
  group.traverse(m => { if (m.isMesh) m.castShadow = false; }); shadow.castShadow = true; group.add(shadow);
  if (swap) { for (const o of close) o.visible = true; for (const o of far) o.visible = false; }
  let isFar = false; return { distant, farWing, setDistant: distant && (on => { if (on === isFar) return; isFar = on; distant.visible = on; for (const w of wheels) w.hub.visible = !on; }), away: () => isFar };
}

// ── 1993 / 1997: a wedge built from a handful of quads
export function boxCar(driver, tier, makeMat) {
  const group = new THREE.Group(), pos = [], col = [], a = C(driver.color), b = C(driver.color2), glass = C('#1b2a44'), dark = C('#17171c');
  const quad = (p, c, shade = 1) => { const k = c.clone().multiplyScalar(shade); for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]); col.push(k.r, k.g, k.b); } };
  const loft = (st, top, side, cap = true) => { // st: stations [z, yLow, yHigh, halfLow, halfHigh]
    for (let i = 0; i < st.length - 1; i++) { const [z, l, h, w, v] = st[i], [Z, L, H, W, V] = st[i + 1], tc = top(i), sc = side(i);
      quad([[v, h, z], [-v, h, z], [-V, H, Z], [V, H, Z]].reverse(), tc); quad([[w, l, z], [v, h, z], [V, H, Z], [W, L, Z]].reverse(), sc); quad([[-w, l, z], [-v, h, z], [-V, H, Z], [-W, L, Z]], sc); }
    if (cap) { const f = st[0], r = st.at(-1); quad([[f[3], f[1], f[0]], [f[4], f[2], f[0]], [-f[4], f[2], f[0]], [-f[3], f[1], f[0]]], side(0)); quad([[r[3], r[1], r[0]], [r[4], r[2], r[0]], [-r[4], r[2], r[0]], [-r[3], r[1], r[0]]].reverse(), side(9)); }
  };
  loft([[2.36, .16, .4, .86, .8], [1.9, .14, .58, 1, .9], [.95, .14, .74, 1.02, .94], [-.6, .14, .82, 1.02, .95], [-1.55, .14, .86, 1.06, .98], [-2.12, .3, .82, .98, .92]], () => a, i => i === 9 ? dark : a);
  loft([[1.02, .74, .75, .82, .8], [.12, .76, 1.16, .84, .62], [-.55, .8, 1.17, .84, .62], [-1.5, .84, .88, .8, .74]], i => i === 1 ? b : glass, () => glass, false);
  quad([[.26, .755, .96], [-.26, .755, .96], [-.24, .6, 1.89], [.24, .6, 1.89]].reverse().map(p => [p[0], p[1] + .012, p[2]]).reverse(), b); // bonnet stripe
  for (const s of [1, -1]) {
    quad([[s * .82, .46, 2.32], [s * .4, .44, 2.36], [s * .4, .54, 2.12], [s * .82, .56, 2.08]].map(p => [p[0], p[1] + .02, p[2] + .02])[s > 0 ? 'slice' : 'reverse'](), C('#fff6d0'));
    quad([[s * .88, .66, -2.13], [s * .4, .66, -2.13], [s * .4, .78, -2.13], [s * .88, .78, -2.13]][s > 0 ? 'slice' : 'reverse'](), C('#ff2a1c'));
    quad([[s * .7, .85, -1.7], [s * .62, .85, -1.7], [s * .62, 1.14, -1.95], [s * .7, 1.14, -1.95]], dark); quad([[s * .7, .85, -1.7], [s * .62, .85, -1.7], [s * .62, 1.14, -1.95], [s * .7, 1.14, -1.95]].reverse(), dark);
  }
  const wing = [[1, 1.14, -1.72], [-1, 1.14, -1.72], [-1, 1.2, -2.16], [1, 1.2, -2.16]]; quad(wing, b); quad([...wing].reverse(), b, .6);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
  const mat = makeMat({ vertexColors: true, side: THREE.DoubleSide }); const body = new THREE.Mesh(g, mat); group.add(body);
  const wheels = [], wg = new THREE.CylinderGeometry(.37, .37, .3, tier === 1 ? 7 : 10); wg.rotateZ(Math.PI / 2); const wc = [], n = wg.attributes.position.count, nr = wg.attributes.normal; for (let i = 0; i < n; i++) { const cap = Math.abs(nr.getX(i)) > .8, r = Math.hypot(wg.attributes.position.getY(i), wg.attributes.position.getZ(i)); const c = cap && r < .1 ? .42 : .05; wc.push(c, c, c); } wg.setAttribute('color', new THREE.Float32BufferAttribute(wc, 3));
  for (const [x, z] of [[.9, 1.45], [-.9, 1.45], [.92, -1.35], [-.92, -1.35]]) { const h = new THREE.Group(), w = new THREE.Mesh(wg, mat); h.position.set(x, .37, z); h.add(w); group.add(h); wheels.push({ hub: h, spin: w }); }
  return { group, body, wheels };
}

// ── 2002 onwards: the detailed model, with its own paint scheme, wheels and wing for every driver
export async function modelCar(driver, tier, isPlayer, night, { low = false } = {}) {
  const src = await loadModel(), fancy = tier === 5, own = isPlayer, look = driver.look, form = look.shape, lod = tier === 3 ? 'lo' : own ? (low ? 'mid' : 'hi') : low ? 'lo' : 'mid', group = new THREE.Group(), body = new THREE.Group(), made = {}; group.add(body);
  const S = (c, r, m, x = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, vertexColors: true, ...x });
  const lamp = S(0x300000, .3, 0, { emissive: 0xff1a08, emissiveIntensity: .6 }), disc = S(0x8f9298, .35, 1, { emissive: 0xff3a08, emissiveIntensity: 0 }), detail = { tier, own, low };
  const carbon = carbonMaterial(detail), paint = paintMaterial(paintScheme(driver, tier === 3 || low ? 512 : 1024), detail), rimPaint = S(C(look.rimColor), .24, .85), cabin = fancy && own;
  const pick = (name, old) => made[name] ??= (
    /^Paint 1/.test(name) ? paint : /^Paint 2/.test(name) ? carbon :
    /Glass/.test(name) ? S(own && fancy ? 0x05080b : 0x0a1014, .02, 0, { vertexColors: false, transparent: tier > 3, opacity: cabin ? .1 : .62, envMapIntensity: tier === 3 ? 1.8 : 1.6, depthWrite: tier === 3 }) :
    /Brakelight/.test(name) ? lamp : /Headlight/.test(name) ? S(0xffffff, .2, .1, { emissive: 0xfff2d8, emissiveIntensity: night ? 7 : 2.2 }) : /Signal/.test(name) ? S(0x5a2400, .25, 0) :
    /Mirror/.test(name) ? S(0xe8eef4, .02, 1) : /Rim2/.test(name) ? rimPaint : /Rim1/.test(name) ? S(0x141416, .32, .5) : /Disc/.test(name) ? disc : /^Brake$/.test(name) ? S(C(driver.color2).lerp(C('#c01810'), .35), .35, .3) : /Hardware/.test(name) ? S(0x8a8c92, .3, 1) :
    /Tiretread/.test(name) ? S(0x131314, .96, 0) : /Tireside/.test(name) ? S(0x18181a, .78, 0) :
    /Interior 3/.test(name) ? S(cabin ? C('#5a5a62') : C(driver.color).multiplyScalar(.5), .7, 0, { normalMap: old.normalMap, envMapIntensity: cabin ? 2.6 : 1 }) : /Interior|Panel|Floormat/.test(name) ? S(cabin ? 0x2c2c32 : 0x17171a, .72, 0, { normalMap: old.normalMap, envMapIntensity: cabin ? 2.6 : 1 }) :
    S(0x111114, .6, .1, { envMapIntensity: cabin ? 2.2 : 1 }));
  const dress = o => { o.traverse(m => { if (m.isMesh) { m.castShadow = tier >= 4 && !m.material.transparent; m.receiveShadow = tier >= 4; } }); return o; };
  const part = (name, way = reshaper) => { const o = src.getObjectByName(name); if (!o) throw new Error('CarPartMissing: ' + name); const c = o.clone(true); c.traverse(m => { if (m.isMesh) { if (/_(body|inside)/.test(name)) m.geometry = bend(m.geometry, form, way); m.material = pick(m.material.name, m.material); m.material.side = THREE.DoubleSide; } }); return dress(c); };
  // Rivals carry a light version too: only the one that suits their distance is shown.
  const close = [], far = [], sort = (list, parent, o) => { list.push(o); parent.add(o); return o; }, swaps = !own && lod === 'mid';
  sort(close, body, part(lod + '_body')); if (tier >= 4 && !cabin && lod !== 'lo') sort(close, body, part('mid_inside')); if (swaps) sort(far, body, part('lo_body'));
  const wing = dress(buildWing(look.wing, carbon, paint)), trim = dress(buildTrim(carbon, S(0x9a9da2, .18, 1, { vertexColors: false }), tier)), at = SHAPES[form]?.wing; for (const o of [wing, trim]) o.traverse(m => { if (m.isMesh) m.geometry = o === trim ? bend(m.geometry, form, slider) : (m.geometry.setAttribute('aCar', m.geometry.attributes.position), m.geometry); });
  if (at) wing.position.set(0, at[0], at[1]); body.add(wing, trim);
  // Extra bodywork made in Blender for this shape: scoops, fins, arches, lamps.
  const bits = await loadParts(), stuff = { paint, carbon, metal: S(0x9a9da2, .22, 1), lamp: S(0xffffff, .15, .1, { emissive: 0xfff2d8, emissiveIntensity: night ? 7 : 1.2 }) }, extras = new THREE.Group(); for (const [k, g] of Object.entries(bits)) if (k.startsWith(form + '_')) { const mat = stuff[k.split('_')[1]]; mat.side = THREE.DoubleSide; extras.add(new THREE.Mesh(g, mat)); } body.add(dress(extras));
  const wheels = [], fine = lod === 'hi' && !cabin ? 'hi' : lod === 'lo' ? 'lo' : 'mid', lettering = tier > 3 ? tyreLettering() : null;
  for (const [x, z] of [[.98, 1.49], [-.98, 1.49], [.98, -1.31], [-.98, -1.31]]) {
    const hub = new THREE.Group(), side = new THREE.Group(), spin = new THREE.Group(), turn = new THREE.Group(); hub.position.set(x, .38, z); side.rotation.y = x > 0 ? 0 : Math.PI; hub.add(side); side.add(turn); turn.add(spin); sort(close, spin, part(fine + '_tyre'));
    sort(close, spin, look.rims === 'star' ? part(fine + '_rim') : dress(buildRim(look.rims, rimPaint, pick('Rim1'), tier))); if (lettering && lod !== 'lo') sort(close, spin, lettering.clone()); if (fine !== 'lo') sort(close, side, part(fine + '_caliper')); if (swaps) { sort(far, spin, part('lo_tyre')); sort(far, spin, part('lo_rim')); }
    // Left and right wheels face opposite ways, so they must turn opposite ways too.
    group.add(hub); wheels.push({ hub, spin, way: x > 0 ? 1 : -1 });
  }
  let near = true; const setNear = on => { if (on === near) return; near = on; for (const o of close) o.visible = on; for (const o of far) o.visible = !on; }; for (const o of far) o.visible = false;
  let steer = null, inside = null; if (cabin) { const { up, ahead, dial } = seatOf(form); inside = part('hi_inside', seater); body.add(inside); steer = new THREE.Group(); steer.add(part('hi_steer')); steer.children[0].position.set(0, 0, 0); steer.position.set(0, .64 + up + dial, .93 + ahead); body.add(steer); }
  const extra = tier >= 4 ? simplify({ group, body, wheels, close, far, lamp, paint, carbon, wing, extras, form, own, src }) : {};
  return { group, body, wheels, lamp, disc, steer, inside, wing, setNear: swaps ? setNear : null, ...extra };
}
