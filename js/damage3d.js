// Visible damage from 2002 onwards: dents where the car was hit, scraped paint, soot, a wing that works loose, and debris.
// It only changes how cars look. How damage slows a car is decided in sim.js.
import * as THREE from 'three';

const MAX = 8, HALF = [1.1, 2.25]; // dents kept per car, and half the car's width and length
const swap = (src, find, put) => { if (!src.includes(find)) throw new Error('ShaderChunkMissing: ' + find); return src.replace(find, put); };
const NOISE = 'float dh(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);} float dn(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(dh(i),dh(i+vec3(1,0,0)),f.x),mix(dh(i+vec3(0,1,0)),dh(i+vec3(1,1,0)),f.x),f.y),mix(mix(dh(i+vec3(0,0,1)),dh(i+vec3(1,0,1)),f.x),mix(dh(i+vec3(0,1,1)),dh(i+vec3(1,1,1)),f.x),f.y),f.z);}';

// Lets a car's materials be dented. All of one car's materials share the same list of dents.
function dentable(mat, U) {
  if (mat.userData.dents) return; mat.userData.dents = true; const before = mat.onBeforeCompile, key = mat.customProgramCacheKey;
  mat.onBeforeCompile = (s, r) => {
    before.call(mat, s, r); Object.assign(s.uniforms, U);
    s.vertexShader = swap(s.vertexShader, '#include <common>', `#include <common>\nuniform vec4 uDentAt[${MAX}], uDentPush[${MAX}]; uniform int uDents; varying float vBruise; varying vec3 vSpot; ${NOISE}`);
    s.vertexShader = swap(s.vertexShader, '#include <project_vertex>', `vBruise = 0.; vSpot = position; for (int i = 0; i < ${MAX}; i++) { if (i >= uDents) break; vec3 q = (position - uDentAt[i].xyz) / uDentAt[i].w; float f = exp(-dot(q, q) * 2.4); if (f > .02) { f *= uDentPush[i].w; vBruise += f; transformed += uDentPush[i].xyz * f + (vec3(dn(position * 9.), dn(position * 9. + 7.), dn(position * 9. + 3.)) - .5) * f * .8; } }\n#include <project_vertex>`);
    s.fragmentShader = swap(s.fragmentShader, '#include <common>', `#include <common>\nuniform float uSoot; varying float vBruise; varying vec3 vSpot; float gBare = 0.; ${NOISE}`);
    s.fragmentShader = swap(s.fragmentShader, '#include <roughnessmap_fragment>', `{ float n = dn(vSpot * vec3(9., 26., 5.)) * .6 + dn(vSpot * 47.) * .4; gBare = smoothstep(.5, .72, vBruise * 4.5 + n * .62 - .12); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.09, .09, .095) * (.5 + n), gBare * .85); diffuseColor.rgb *= 1. - uSoot * smoothstep(.35, .75, dn(vSpot * 2.3) + uSoot * .3) * .8; }
      #include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, .62, max(gBare, uSoot * .5));`);
    s.fragmentShader = swap(s.fragmentShader, '#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      if (vBruise > .004) { vec3 g = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); if (dot(g, normal) < 0.) g = -g; normal = normalize(mix(normal, g, clamp(vBruise * 9., 0., .85))); }`);
  }; mat.customProgramCacheKey = () => key.call(mat) + 'dents';
}

export class Damage {
  constructor(scene, race, cars, tier) {
    Object.assign(this, { scene, race, tier, bits: [], flying: [] }); this.cars = new Map();
    for (const v of cars) { const U = { uDentAt: { value: Array.from({ length: MAX }, () => new THREE.Vector4(0, 0, 0, 1)) }, uDentPush: { value: Array.from({ length: MAX }, () => new THREE.Vector4()) }, uDents: { value: 0 }, uSoot: { value: 0 } }; for (const g of [v.body, v.distant]) g?.traverse(m => { if (m.isMesh && m.material.isMeshStandardMaterial) dentable(m.material, U); }); this.cars.set(v.c, { v, U, n: 0, loose: 0, colour: new THREE.Color(v.c.driver.color) }); }
    const g = new THREE.BoxGeometry(.34, .025, .22), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (p.getZ(i) > 0 ? .55 : 1), p.getY(i) + (p.getX(i) > 0 ? .05 : 0), p.getZ(i)); g.computeVertexNormals();
    const m = this.shards = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ roughness: .5, metalness: .3 }), 60); m.count = 0; m.frustumCulled = false; m.castShadow = tier >= 4; m.setColorAt(0, new THREE.Color()); scene.add(m); this.o = new THREE.Object3D();
  }
  // Turns a point in the world into a place on the car: x to its left, z forwards.
  place(c, x, z) { const dx = x - c.x, dz = z - c.z, s = Math.sin(c.h), k = Math.cos(c.h); return [dx * s - dz * k, dx * k + dz * s]; }
  dent(c, x, z, deep, wide, y = .3 + Math.random() * .5) {
    const d = this.cars.get(c); if (!d) return; let [a, b] = this.place(c, x, z); if (Math.hypot(a, b) < .2) { a = Math.random() - .5; b = Math.random() - .5; } const k = Math.min(HALF[0] / Math.max(.01, Math.abs(a)), HALF[1] / Math.max(.01, Math.abs(b))); a *= k; b *= k;
    const side = Math.abs(a) / HALF[0] > Math.abs(b) / HALF[1], push = new THREE.Vector3(side ? -Math.sign(a) : -a * .25, -.25 - Math.random() * .2, side ? -b * .12 : -Math.sign(b)).normalize(), P = d.U.uDentAt.value, D = d.U.uDentPush.value;
    for (let i = 0; i < Math.min(d.n, MAX); i++) if (Math.hypot(P[i].x - a, P[i].z - b) < wide * .6) { D[i].w = Math.min(.3, D[i].w + deep * .45); P[i].w = Math.min(.95, P[i].w + .04); return; } // hit in the same place: deeper, not another dent
    let i = d.n; if (i >= MAX) { i = 0; for (let q = 1; q < MAX; q++) if (D[q].w < D[i].w) i = q; if (D[i].w > deep) return; } P[i].set(a, y, b, wide); D[i].set(push.x, push.y, push.z, deep); d.n = Math.min(MAX, d.n + 1); d.U.uDents.value = d.n;
  }
  scatter(c, x, y, z, count, force) { const d = this.cars.get(c), r = () => Math.random() - .5; for (let i = 0; i < count; i++) { if (this.bits.length >= 60) this.bits.shift(); this.bits.push({ x, y: y + .3, z, vx: c.vx * .6 + r() * force, vy: 2 + Math.random() * force * .6, vz: c.vz * .6 + r() * force, a: r() * 6, b: r() * 6, sa: r() * 24, sb: r() * 24, s: .4 + Math.random() * 1.1, life: 7, idx: c.idx, colour: Math.random() < .6 ? d.colour : null }); } }
  event(e) {
    if (e.type === 'boom' && e.victim) { this.dent(e.victim, e.x, e.z, .2, .72); this.scatter(e.victim, e.x, e.y, e.z, 9, 11); }
    if (e.type === 'bump' && e.power > .2) for (const [c, o] of [[e.a, e.b], [e.b, e.a]]) { this.dent(c, o.x, o.z, .02 + e.power * .08, .38 + e.power * .2); if (e.power > .55) this.scatter(c, e.x, e.y, e.z, 2, 6); }
    if (e.type === 'scrape' && e.power > .15) this.dent(e.car, e.x, e.z, .02 + e.power * .1, .45 + e.power * .25);
    if (e.type === 'wreck') { const c = e.car, k = Math.cos(c.h), s = Math.sin(c.h); for (const [f, l] of [[2, .5], [-2, -.6], [.3, 1], [-.4, -1]]) this.dent(c, c.x + k * f - s * l, c.z + s * f + k * l, .16, .7); this.scatter(c, c.x, c.y, c.z, 16, 13); this.lose(c); }
    if (e.type === 'pickup' && e.kind === 'repair') { const d = this.cars.get(e.car); for (const q of d.U.uDentPush.value) q.w *= .4; if (e.car.health > 45 && d.gone) { d.gone = false; d.v.wing.visible = true; if (d.v.farWing) d.v.farWing.visible = true; } }
  }
  // The rear wing tears off and tumbles away.
  lose(c) { const d = this.cars.get(c); if (d.gone || !d.v.wing) return; d.gone = true; d.v.wing.updateWorldMatrix(true, false); const w = d.v.wing.clone(); d.v.wing.matrixWorld.decompose(w.position, w.quaternion, w.scale); const mid = new THREE.Box3().setFromObject(w).getCenter(new THREE.Vector3()), pivot = new THREE.Group(); pivot.position.copy(mid); w.position.sub(mid); pivot.add(w); this.scene.add(pivot); d.v.wing.visible = false; if (d.v.farWing) d.v.farWing.visible = false; const r = () => Math.random() - .5; this.flying.push({ g: pivot, vx: c.vx * .5 + r() * 6, vy: 6 + Math.random() * 3, vz: c.vz * .5 + r() * 6, sx: r() * 9, sy: r() * 9, life: 9, idx: c.idx }); }
  update(dt, time) {
    const T = this.race.T, floor = b => { b.idx = T.nearest(b.x ?? b.g.position.x, b.z ?? b.g.position.z, b.idx); return T.heightAt(b.x ?? b.g.position.x, b.z ?? b.g.position.z, b.idx); };
    for (const [c, d] of this.cars) {
      const hurt = c.wreck > 0 ? 1 : Math.max(0, 1 - c.health / 100); d.U.uSoot.value += (Math.max(0, hurt - .35) * 1.1 - d.U.uSoot.value) * Math.min(1, dt * 1.5); const w = d.v.wing; if (!w || d.gone) continue; if (c.health < 22) { this.lose(c); continue; }
      const slack = c.health < 48 ? (48 - c.health) / 26 : 0; w.rotation.z = slack * (.1 + Math.sin(time * 21 + c.id) * .02 * Math.min(1, Math.abs(c.speed) / 25)); w.rotation.x = -slack * .04;
    }
    this.bits = this.bits.filter(b => (b.life -= dt) > 0); this.shards.count = this.bits.length; this.bits.forEach((b, i) => { b.vy -= 18 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.a += b.sa * dt; b.b += b.sb * dt; const y = floor(b) + .03; if (b.y < y) { b.y = y; b.vy = Math.abs(b.vy) > 1.2 ? -b.vy * .35 : 0; b.vx *= .6; b.vz *= .6; b.sa *= .4; b.sb *= .4; if (!b.vy) { b.a *= .8; b.sa = b.sb = 0; } } this.o.position.set(b.x, b.y, b.z); this.o.rotation.set(b.a, b.b, 0); this.o.scale.setScalar(b.s * Math.min(1, b.life)); this.o.updateMatrix(); this.shards.setMatrixAt(i, this.o.matrix); this.shards.setColorAt(i, b.colour || BLACK); });
    if (this.bits.length) { this.shards.instanceMatrix.needsUpdate = true; this.shards.instanceColor.needsUpdate = true; }
    this.flying = this.flying.filter(f => { f.life -= dt; const p = f.g.position; f.vy -= 14 * dt; p.x += f.vx * dt; p.y += f.vy * dt; p.z += f.vz * dt; f.g.rotation.x += f.sx * dt; f.g.rotation.y += f.sy * dt; const y = floor(f) + .22; if (p.y < y) { p.y = y; f.vy = Math.abs(f.vy) > 1.5 ? -f.vy * .3 : 0; f.vx *= .7; f.vz *= .7; f.sx *= .5; f.sy *= .6; if (!f.vy) f.sx = 0; } if (f.life <= 0) this.scene.remove(f.g); return f.life > 0; });
  }
}
const BLACK = new THREE.Color(.03, .03, .032);
