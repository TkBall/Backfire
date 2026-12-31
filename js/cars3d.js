// Car bodies: hand-made boxes for 1993 and 1997, the detailed model (at three detail levels) afterwards.
import * as THREE from 'three';
import { GLTFLoader } from './../lib/loaders/GLTFLoader.js';

let modelPromise = null;
export const loadModel = () => modelPromise ??= import('./../lib/car-model.js').then(m => new GLTFLoader().parseAsync(Uint8Array.from(atob(m.default), c => c.charCodeAt(0)).buffer, '')).then(g => g.scene);
const C = h => new THREE.Color(h);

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

// ── 2002 onwards: the detailed model, repainted per driver
export async function modelCar(driver, tier, isPlayer, night) {
  const src = await loadModel(), fancy = tier >= 5, lod = tier === 3 ? 'lo' : tier === 4 ? (isPlayer ? 'hi' : 'mid') : isPlayer ? 'hi' : 'mid', group = new THREE.Group(), body = new THREE.Group(), made = {}; group.add(body);
  const S = (c, r, m, x = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, ...x });
  const lamp = new THREE.MeshStandardMaterial({ color: 0x300000, emissive: 0xff1a08, emissiveIntensity: .6, roughness: .3 });
  const paint = (c, second) => { const k = C(c); if (tier === 3) return S(k, .16, .35, { envMapIntensity: 1.6 }); if (tier === 4) return S(k, .24, .45, { envMapIntensity: 1.25 }); return isPlayer ? new THREE.MeshPhysicalMaterial({ color: k, roughness: second ? .42 : .38, metalness: .35, clearcoat: 1, clearcoatRoughness: .04 }) : S(k.lerp(new THREE.Color(.12, .12, .13), .22), .22, .5, { envMapIntensity: 1.3 }); };
  const pick = (name, old) => made[name] ??= (
    /^Paint 1/.test(name) ? paint(driver.color) : /^Paint 2/.test(name) ? paint(driver.color2, true) :
    /Glass/.test(name) ? S(0x05080b, .03, .0, tier === 3 ? { envMapIntensity: 1.8 } : { transparent: true, opacity: fancy && isPlayer ? .08 : .72, envMapIntensity: 1.3 }) :
    /Brakelight/.test(name) ? lamp : /Headlight/.test(name) ? S(0xffffff, .2, .1, { emissive: 0xfff2d8, emissiveIntensity: night ? 6 : 1.6 }) : /Signal/.test(name) ? S(0x401800, .3, 0) :
    /Mirror/.test(name) ? S(0xe8eef4, .02, 1) : /Rim2|Disc/.test(name) ? S(0xb8bcc4, .22, 1) : /Rim1/.test(name) ? S(0x121215, .35, .4) : /Hardware/.test(name) ? S(0x8a8c92, .3, 1) :
    /Tire/.test(name) ? Object.assign(S(0x141414, .9, 0), { normalMap: old.normalMap, map: null }) :
    /Interior 3/.test(name) ? S(fancy && isPlayer ? C('#4a4a52') : C(driver.color).multiplyScalar(.55), .7, 0, { normalMap: old.normalMap, envMapIntensity: fancy && isPlayer ? 2.6 : 1 }) : /Interior|Panel|Floormat/.test(name) ? S(fancy && isPlayer ? 0x26262b : 0x17171a, .72, 0, { normalMap: old.normalMap, envMapIntensity: fancy && isPlayer ? 2.6 : 1 }) :
    S(0x101013, .6, .1, { envMapIntensity: fancy && isPlayer ? 2.2 : 1 }));
  const part = name => { const o = src.getObjectByName(name); if (!o) throw new Error('CarPartMissing: ' + name); const c = o.clone(true); c.traverse(m => { if (m.isMesh) { m.material = pick(m.material.name, m.material); m.castShadow = tier >= 4; m.receiveShadow = fancy; m.material.side = THREE.DoubleSide; } }); return c; };
  body.add(part(lod + '_body')); if (tier === 4 || fancy && !isPlayer) body.add(part('mid_inside'));
  const wheels = []; for (const [x, z] of [[.98, 1.49], [-.98, 1.49], [.98, -1.31], [-.98, -1.31]]) { const hub = new THREE.Group(), spin = new THREE.Group(), w = part((lod === 'hi' ? (fancy ? 'mid' : 'hi') : lod) + '_wheel'); w.rotation.y = x > 0 ? 0 : Math.PI; spin.add(w); hub.position.set(x, .38, z); hub.add(spin); group.add(hub); wheels.push({ hub, spin }); }
  let steer = null, inside = null;
  if (fancy && isPlayer) { inside = part('hi_inside'); body.add(inside); steer = new THREE.Group(); steer.add(part('hi_steer')); steer.position.set(0, .64, .93); body.add(steer); }
  return { group, body, wheels, lamp, steer, inside, part };
}
