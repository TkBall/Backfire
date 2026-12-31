// Builds the 3D circuit: road, kerbs, barriers, land, trees, buildings. `tier` 1-5 = eras 6-10.
import * as THREE from 'three';
import { BOARD } from './tracks.js';
import { THEMES, noise, fbm, seeded, makeLand, placeScenery } from './scenery.js';
import { roadSurface, landSurface, billboard, wobble, grassField } from './shaders3d.js';
import { canvas } from './sprites.js';
import { loadPlaces, spread } from './kit3d.js';
import { loadTrees, solidTrees, SWAP } from './trees3d.js';
import { furnish, reshape } from './places3d.js';

export const col = (c, m = 1) => new THREE.Color().setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace).multiplyScalar(m);
const GAIN = [.5, .5, .55, .72, .66]; // brightness of solid leaves, matched to the photos: oak, ash, pine, aspen, palm
const mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

export class World {
  constructor(T, theme, tier, tex, probe, sky) { Object.assign(this, { T, theme, tier, tex, probe, sky, patches: [], group: new THREE.Group(), rnd: seeded('w' + T.def.id) }); }

  // One material recipe per era.
  mat(o = {}) {
    const { rough = .85, metal = 0, env = 1, ...rest } = o;
    if (this.tier === 1) { const { map, emissiveMap, normalMap, roughnessMap, metalnessMap, ...r } = rest; return new THREE.MeshLambertMaterial({ flatShading: true, ...r }); }
    if (this.tier === 2) { const { normalMap, roughnessMap, metalnessMap, ...r } = rest; return wobble(new THREE.MeshLambertMaterial(r)); }
    if (this.tier === 3) { const { normalMap, roughnessMap, metalnessMap, ...r } = rest; return new THREE.MeshLambertMaterial(r); }
    return new THREE.MeshStandardMaterial({ roughness: rough, metalness: metal, envMapIntensity: env, ...rest });
  }
  add(geo, mat, shadow = false) { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow && this.tier >= 4; m.receiveShadow = this.tier >= 4; this.group.add(m); return m; }

  // Chooses what to draw from here: detailed nearby, simple further off, nothing when too small to see.
  focus(at) { for (const p of this.patches) { const d = Math.hypot(p.x - at.x, p.z - at.z) - p.r, fine = p.a && d < p.near; if (p.a) p.a.visible = !!fine; if (p.b) p.b.visible = !fine && d < p.far; } }

  build() {
    const { T, theme, tier } = this; this.land = makeLand(T, theme, this.probe); if (tier >= 3) this.land = reshape(this.land, T, this.probe);
    this.terrain(); this.road(); this.kerbs(); this.barriers(); this.start(); this.scenery(); if (theme.sea) this.water(); if (tier === 5 && /grass|meadow|leaves/.test(theme.tex)) this.grass(); return this;
  }

  // A long strip that follows the road. cols = [{lat, dy}] numbers or functions of the sample index.
  ribbon(cols, { from = 0, to = this.T.N, step = 1, uv = null } = {}) {
    const T = this.T, v = (a, i) => typeof a === 'function' ? a(i) : a, P = [], U = [], L = [], La = [], R = [], O = [], I = [], M = cols.length; let rows = 0;
    for (let i = from; i <= to; i = i === to ? to + 1 : Math.min(to, i + step)) {
      const j = i % T.N; for (const c of cols) { const lat = v(c.lat, j), [x, z] = T.point(j, lat), run = i * T.ds; P.push(x, T.y[j] + v(c.dy ?? 0, j), z); U.push(...(uv ? uv(lat, run, c) : [lat * .25, run * .25])); La.push(lat); L.push(lat - T.line.off[j]); R.push(run); O.push(Math.max(0, Math.abs(lat) - T.W)); } rows++;
    }
    for (let r = 0; r < rows - 1; r++) for (let c = 0; c < M - 1; c++) { const a = r * M + c, b = a + 1, d = a + M, e = d + 1; I.push(a, b, d, b, e, d); }
    const g = new THREE.BufferGeometry(), A = (n, a, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, s)); A('position', P, 3); A('uv', U, 2); A('aLat', La, 1); A('aLine', L, 1); A('aRun', R, 1); A('aOut', O, 1); g.setIndex(I); g.computeVertexNormals();
    if (g.attributes.normal.getY(0) < -.2) { for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t; } g.setIndex(I); g.computeVertexNormals(); }
    g.userData.cols = M; return g;
  }
  // Gives every quad of a strip its own flat colour.
  facet(g, pick) { const q = (g.index ? g.toNonIndexed() : g), n = q.attributes.position.count, c = new Float32Array(n * 3), M = g.userData.cols - 1; for (let i = 0; i < n; i++) { const quad = Math.floor(i / 6), k = pick(Math.floor(quad / M), quad % M); c[i * 3] = k.r; c[i * 3 + 1] = k.g; c[i * 3 + 2] = k.b; } q.setAttribute('color', new THREE.BufferAttribute(c, 3)); if (this.tier === 1) q.computeVertexNormals(); return q; }

  terrain() {
    const { T, theme, tier } = this, m = 350, cell = [0, 22, 15, 10, 8, 5][tier], stride = tier === 5 ? 2 : 1, w = BOARD.w * T.k + 2 * m, h = BOARD.h * T.k + 2 * m, nx = Math.ceil(w / cell / stride) * stride + 1, nz = Math.ceil(h / cell / stride) * stride + 1;
    const F = new Float32Array(nx * nz * 2); this.field = { F, nx, nz, cell, o: -m };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = -m + i * cell, z = -m + j * cell, p = this.probe(x, z); F[(j * nx + i) * 2] = this.land(x, z); F[(j * nx + i) * 2 + 1] = p.d - T.W; }
    const gx = (nx - 1) / stride + 1, gz = (nz - 1) / stride + 1, P = [], O = [], C = [], U = [], I = [], a = col(theme.ground), b = col(theme.ground2), rockc = col(mixc(theme.ground2, [128, 122, 118], .6)), c = new THREE.Color(), snow = new THREE.Color(.86, .9, .96);
    for (let j = 0; j < gz; j++) for (let i = 0; i < gx; i++) { const q = (j * stride * nx + i * stride) * 2, x = -m + i * stride * cell, z = -m + j * stride * cell, d = F[q + 1] - T.wall + T.W; P.push(x, F[q] - (d < 5 ? 1.6 : 0), z); O.push(Math.max(20, F[q + 1])); const n = fbm(x / 40, z / 40); c.copy(a).lerp(b, tier === 1 ? (n > .5 ? 1 : 0) : THREE.MathUtils.smoothstep(n, .4, .6)).lerp(rockc, THREE.MathUtils.smoothstep(F[q], 45, 85)); if (tier === 3 && T.def.theme === 'alpine') c.lerp(snow, THREE.MathUtils.smoothstep(F[q] + n * 30, 62, 84)); c.multiplyScalar(.9 + .25 * noise(x / 13, z / 13)); C.push(c.r, c.g, c.b); U.push(x * .09, z * .09); }
    for (let j = 0; j < gz - 1; j++) for (let i = 0; i < gx - 1; i++) { const q = j * gx + i; I.push(q, q + gx, q + 1, q + 1, q + gx, q + gx + 1); }
    const g = new THREE.BufferGeometry(), A = (n, v, s) => g.setAttribute(n, new THREE.Float32BufferAttribute(v, s)); A('position', P, 3); A('aOut', O, 1); A('color', C, 3); A('uv', U, 2); g.setIndex(I); g.computeVertexNormals();
    this.landMat = this.landMaterial();
    if (tier < 3) this.add(g, this.landMat); else for (let ty = 0; ty < 4; ty++) for (let tx = 0; tx < 6; tx++) { // tiles, so the land behind you is skipped
      const part = new THREE.BufferGeometry(), J = [], x0 = Math.floor(tx * (gx - 1) / 6), x1 = Math.floor((tx + 1) * (gx - 1) / 6), z0 = Math.floor(ty * (gz - 1) / 4), z1 = Math.floor((ty + 1) * (gz - 1) / 4); for (let j = z0; j < z1; j++) for (let i = x0; i < x1; i++) { const q = j * gx + i; J.push(q, q + gx, q + 1, q + 1, q + gx, q + gx + 1); }
      for (const n in g.attributes) part.setAttribute(n, g.attributes[n]); part.setIndex(J); const b = new THREE.Box3(), v = new THREE.Vector3(); for (const q of J) b.expandByPoint(v.fromArray(P, q * 3)); part.boundingSphere = b.getBoundingSphere(new THREE.Sphere()); this.add(part, this.landMat); }
    const W = T.W, wall = T.wall, at = off => s => i => { const [x, z] = T.point(i, s * (wall + off)); return this.land(x, z) - T.y[i]; };
    for (const s of [-1, 1]) {
      const v = this.ribbon([{ lat: s * (W - .3), dy: -.03 }, { lat: s * (W + 1.4), dy: -.02 }, { lat: s * (W + 4) }, { lat: s * wall }, { lat: s * (wall + 1.5), dy: .05 }, { lat: s * (wall + 6), dy: i => at(6)(s)(i) + .06 }, { lat: s * (wall + 13), dy: i => at(13)(s)(i) - .5 }], { step: tier === 1 ? 4 : 2, uv: (l, r) => [l * .09, r * .09] });
      const n = v.attributes.position.count, cc = new Float32Array(n * 3), vg = col(theme.verge); for (let i = 0; i < n; i++) { const x = v.attributes.position.getX(i), z = v.attributes.position.getZ(i), nn = fbm(x / 40, z / 40), o = v.attributes.aOut.getX(i); c.copy(a).lerp(b, tier === 1 ? (nn > .5 ? 1 : 0) : THREE.MathUtils.smoothstep(nn, .4, .6)).lerp(vg, o < 5 ? .7 : 0); cc.set([c.r, c.g, c.b], i * 3); } v.setAttribute('color', new THREE.BufferAttribute(cc, 3)); this.add(v, this.landMat);
    }
    const far = new THREE.Mesh(new THREE.CircleGeometry(3200, 40).rotateX(-Math.PI / 2), tier < 4 ? this.mat({ color: a }) : new THREE.MeshStandardMaterial({ color: a.clone().multiplyScalar(.6), roughness: 1 })); far.position.set(w / 2 - m, theme.sea ? -9 : -4, h / 2 - m); this.group.add(far);
  }
  landMaterial() {
    const { theme, tier, tex } = this; if (tier === 1) return this.mat({ vertexColors: true }); if (tier <= 3) return this.mat({ vertexColors: true, map: tex.ground, color: new THREE.Color(1, 1, 1).multiplyScalar(tier === 2 ? 2.1 : 2.3) });
    const tint = (n, c, k) => { const want = col(c), avg = this.tex.avg[n]; return new THREE.Vector3(want.r / avg.r, want.g / avg.g, want.b / avg.b).multiplyScalar(k).lerp(new THREE.Vector3(1, 1, 1), .35); };
    return landSurface(new THREE.MeshStandardMaterial({ map: tex.ground, normalMap: tex.groundN, roughness: .95, normalScale: new THREE.Vector2(.9, .9), envMapIntensity: .8 }), { tex2: tex.ground2, tint: tint(theme.tex, theme.ground, .62), tint2: tint(theme.tex2, theme.ground2, .62), edge: col(mixc(theme.verge, [130, 118, 100], .5)).toArray ? new THREE.Vector3(...col(mixc(theme.verge, [130, 118, 100], .55), .62).toArray()) : null, scale: .22, soft: 3.2, cliff: tex.quarry || tex.cliff || null, bands: { desert: 1, quarry: .35, salt: .6 }[this.T.def.theme] || 0, snow: this.T.def.theme === 'alpine' ? 1 : 0 });
  }
  heightAt(x, z) { const { F, nx, nz, cell, o } = this.field, u = Math.min(nx - 1.001, Math.max(0, (x - o) / cell)), v = Math.min(nz - 1.001, Math.max(0, (z - o) / cell)), i = u | 0, j = v | 0, f = u - i, g = v - j, q = (a, b) => F[(b * nx + a) * 2]; return (q(i, j) * (1 - f) + q(i + 1, j) * f) * (1 - g) + (q(i, j + 1) * (1 - f) + q(i + 1, j + 1) * f) * g; }

  road() {
    const { T, theme, tier, tex } = this, W = T.W, n = [0, 2, 6, 4, 4, 8][tier], cols = Array.from({ length: n + 1 }, (_, i) => ({ lat: -W + 2 * W * i / n })), rc = col(theme.road), c = new THREE.Color();
    const line = (lat, w, color, dash) => { const g = this.ribbon([{ lat: lat - w, dy: .025 }, { lat: lat + w, dy: .025 }], { step: 2 }); if (dash) { const I = g.index.array, keep = []; for (let q = 0; q < I.length / 6; q++) if (q % 4 < 2) for (let k = 0; k < 6; k++) keep.push(I[q * 6 + k]); g.setIndex(keep); } const m = this.add(g, this.mat({ color, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); m.renderOrder = 1; };
    if (tier === 1) { const g = this.facet(this.ribbon(cols, { step: 3 }), r => c.copy(rc).multiplyScalar(r & 1 ? .9 : 1.1)); this.add(g, this.mat({ vertexColors: true })); }
    else if (tier <= 3) { const g = this.ribbon(cols, { uv: (l, r) => [l * .16, r * .16] }), k = g.attributes.position.count, cc = new Float32Array(k * 3); for (let i = 0; i < k; i++) { const v = 1 - .3 * THREE.MathUtils.smoothstep(2.8 - Math.abs(g.attributes.aLine.getX(i)), 0, 2.4), q = T.def.wet ? .75 : 1; cc.set([rc.r * v * q, rc.g * v * q, rc.b * v * q], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(cc, 3)); this.add(g, this.mat({ vertexColors: true, map: tex.road, color: new THREE.Color(1, 1, 1).multiplyScalar(2) })); }
    else {
      const g = this.ribbon(cols, { uv: (l, r) => [l * .3, r * .3] }), tint = new THREE.Vector3(...rc.toArray()).divide(new THREE.Vector3(...tex.avg.asphalt.toArray())).multiplyScalar(tier === 5 ? .52 : .6);
      this.add(g, roadSurface(new THREE.MeshStandardMaterial({ map: tex.road, normalMap: tex.roadN, normalScale: new THREE.Vector2(.8, .8), roughness: .88, envMapIntensity: T.def.wet ? 1.1 : .75 }), { width: W, wet: T.def.wet ? 1 : 0, cracks: tex.cracks, tint }));
    }
    if (tier < 4) { const white = col([235, 235, 230]); line(-W + .5, .09, white); line(W - .5, .09, white); line(0, .08, white, true); }
  }

  kerbs() {
    const { T, theme, tier } = this, on = i => T.kerb[i], A = col(theme.kerb[0]), B = col(theme.kerb[1]), W = T.W; let i = 0;
    while (i < T.N) { if (!on(i)) { i++; continue; } const a = i; while (i < T.N && on(i)) i++; if (i - a < 6) continue;
      for (const s of [-1, 1]) { const g = this.facet(this.ribbon([{ lat: s * (W - .15), dy: .012 }, { lat: s * (W + .35), dy: .07 }, { lat: s * (W + .95), dy: .1 }, { lat: s * (W + 1.25), dy: .0 }], { from: a, to: i }), r => r & 1 ? A : B); if (tier > 1) g.computeVertexNormals(); this.add(g, this.mat({ vertexColors: true, rough: .55, side: THREE.DoubleSide, normalMap: tier === 5 ? this.tex.roadN : null })); } }
  }

  barriers() {
    const { T, theme, tier, tex } = this, solid = theme.build >= .9, w = T.wall, wc = col(theme.wall), stripe = col(theme.kerb[0]);
    for (const s of [-1, 1]) {
      const prof = tier < 3 ? [[0, 0], [0, .95]] : solid ? [[-.1, 0], [.04, .28], [.14, .95], [.4, .95], [.5, 0]] : [[0, .32], [-.07, .4], [-.07, .48], [0, .55], [-.07, .62], [-.07, .7], [0, .78]];
      const g = this.ribbon(prof.map(([o, y]) => ({ lat: s * (w + o), dy: y })), { step: tier === 1 ? 4 : 2, uv: (l, r, c) => [r * .25, c.dy] });
      if (tier < 3) this.add(this.facet(g, r => (r >> 1) & 1 ? wc : stripe.clone().lerp(wc, .25)), this.mat({ vertexColors: true, side: THREE.DoubleSide, map: tex.wall }));
      else this.add(g, solid ? this.mat({ color: wc.clone().multiplyScalar(.75), map: tex.concrete, side: THREE.DoubleSide, rough: .8 }) : this.mat({ color: tier === 3 ? 0xc4c8ce : 0x9aa0a6, side: THREE.DoubleSide, rough: .38, metal: .9 }), true);
      if (!solid && tier >= 3) { const list = []; for (let j = 0; j < T.N; j += 2) { const [x, z] = T.point(j, s * (w + .12)); list.push({ x, y: T.y[j] + .3, z }); } spread(this, list, null, new THREE.BoxGeometry(.12, 1, .12), this.mat({ color: 0x5a5c60, rough: .6, metal: .6 }), { far: 190 }); }
    }
    // Tyre walls where cars arrive too fast
    const spots = []; for (let i = 0; i < T.N; i++) if (Math.abs(T.curv[i]) * T.k > .026) { const [x, z] = T.point(i, -Math.sign(T.curv[i]) * (w - .55)); if (!spots.length || Math.hypot(x - spots.at(-1)[0], z - spots.at(-1)[2]) > .86) spots.push([x, T.y[i], z, i]); }
    if (tier >= 3) { const list = []; spots.forEach(([x, y, z], n) => { for (let l = 0; l < 3; l++) list.push({ x: x + Math.sin(n * 7 + l) * .03, y: y + .16 + l * .3, z, c: l === 1 && (n >> 2) & 1 ? stripe : l === 1 ? wc : null }); });
      const dark = new THREE.Color(.03, .03, .033); spread(this, list, tier >= 4 ? new THREE.TorusGeometry(.27, .15, 7, 12).rotateX(Math.PI / 2) : null, new THREE.CylinderGeometry(.42, .42, .29, 8), this.mat({ rough: .9 }), { near: this.tex.low ? 16 : 32, far: 380, size: 60, color: o => o.c || dark }); if (theme.night || theme.build >= .9) this.lamps(); return; }
    const geo = tier >= 4 ? new THREE.TorusGeometry(.27, .15, 7, 12).rotateX(Math.PI / 2) : new THREE.CylinderGeometry(.42, .42, .3, tier === 1 ? 6 : 9), levels = 3, im = new THREE.InstancedMesh(geo, this.mat({ rough: .9 }), spots.length * levels), M = new THREE.Matrix4(), dark = new THREE.Color(.03, .03, .033);
    spots.forEach(([x, y, z, i], n) => { for (let l = 0; l < levels; l++) { im.setMatrixAt(n * levels + l, M.makeTranslation(x + Math.sin(n * 7 + l) * .03, y + .16 + l * .3, z)); im.setColorAt(n * levels + l, l === 1 && (n >> 2) & 1 ? stripe : l === 1 ? wc : dark); } }); im.castShadow = tier >= 4; im.receiveShadow = true; im.computeBoundingSphere(); this.group.add(im);
    if (theme.night || tier >= 3 && theme.build >= .9) this.lamps();
  }

  lamps() {
    const { T, tier } = this, list = []; for (let i = 0; i < T.N; i += 22) list.push([i, (i / 22) & 1 ? 1 : -1]); const M = new THREE.Matrix4(), pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(.08, .13, 9, 6), this.mat({ color: 0x3a3c42, rough: .5, metal: .7 }), list.length), head = new THREE.InstancedMesh(new THREE.BoxGeometry(.5, .16, 1.3), this.theme.night ? new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .78, .5).multiplyScalar(tier >= 4 ? 9 : 1.2), fog: true }) : this.mat({ color: 0xc8ccd0 }), list.length);
    list.forEach(([i, s], n) => { const [x, z] = T.point(i, s * (T.wall + 1.8)), [hx, hz] = T.point(i, s * (T.wall + .6)), y = T.y[i]; pole.setMatrixAt(n, M.makeTranslation(x, y + 4.5, z)); M.makeRotationY(-Math.atan2(hz - z, hx - x) + Math.PI / 2); M.setPosition(hx, y + 9, hz); head.setMatrixAt(n, M); }); pole.castShadow = tier >= 4; pole.computeBoundingSphere(); head.computeBoundingSphere(); this.group.add(pole, head); this.lampSpots = list;
  }

  start() {
    const { T, theme, tier, tex } = this, W = T.W, h = Math.atan2(T.tz[0], T.tx[0]), red = col([229, 38, 31]), dark = col([26, 26, 30]);
    const g = this.facet(this.ribbon(Array.from({ length: 13 }, (_, i) => ({ lat: -W + W * 2 * i / 12, dy: .032 })), { from: 0, to: 1 }), (r, c) => c & 1 ? dark : col([238, 238, 238])); const q = this.add(g, this.mat({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); q.renderOrder = 2;
    const at = (i, lat, y) => { const [x, z] = T.point(i, lat); return new THREE.Vector3(x, T.y[(i + T.N) % T.N] + y, z); }, box = (sx, sy, sz, p, m, ry = -h) => { const b = this.add(new THREE.BoxGeometry(sx, sy, sz), m, true); b.position.copy(p); b.rotation.y = ry; return b; }, steel = this.mat({ color: 0x54575e, rough: .4, metal: .8 });
    for (const s of [-1, 1]) box(.5, 8, .5, at(2, s * (W + 2.4), 4), steel); box(1.1, 1.6, 2 * W + 5.4, at(2, 0, 7.6), this.mat({ color: dark, rough: .5 }));
    for (const s of [-1, 1]) { const b = this.add(new THREE.PlaneGeometry(2 * W + 5, 1.4), this.mat({ map: tex.banner, color: tier === 1 ? red : 0xffffff, side: THREE.FrontSide, rough: .6 }), false); b.position.copy(at(2, 0, 7.6)); b.position.x += Math.cos(h) * .57 * s; b.position.z += Math.sin(h) * .57 * s; b.rotation.y = -h + s * Math.PI / 2; }
    this.lights = []; for (let i = 0; i < 4; i++) { const m = new THREE.MeshBasicMaterial({ color: 0x200404 }), b = new THREE.Mesh(tier === 1 ? new THREE.OctahedronGeometry(.42) : new THREE.SphereGeometry(.4, 14, 10), m); b.position.copy(at(2, (i - 1.5) * 1.5, 6.2)); b.position.x -= Math.cos(h) * .5; b.position.z -= Math.sin(h) * .5; this.group.add(b); this.lights.push(m); }
    if (tier >= 3) return; // from 2002 onwards places3d.js furnishes the circuit
    // Grandstand
    const len = 62, G = new THREE.Group(), seat = this.mat({ color: 0x9a9ea6, rough: .8 }), crowd = this.mat({ map: tex.crowd, vertexColors: tier === 1, color: 0xffffff }); G.position.copy(at(T.N - 9, -(T.wall + 7), 0)); G.rotation.y = -h; this.group.add(G);
    const put = (geo, m, x, y, z) => { const b = new THREE.Mesh(geo, m); b.position.set(x, y, z); b.castShadow = tier >= 4; b.receiveShadow = tier >= 4; G.add(b); return b; };
    for (let r = 0; r < 8; r++) { put(new THREE.BoxGeometry(len, .7, 1.25), seat, 0, 1 + r * .7, -r * 1.2); const cg = new THREE.PlaneGeometry(len, 1.05, tier === 1 ? 60 : 1, 1); let m = crowd; if (tier === 1) { const p = cg.toNonIndexed(), n = p.attributes.position.count, cc = [], pal = [[232, 72, 60], [244, 240, 224], [60, 120, 216], [240, 196, 60], [224, 170, 136], [60, 156, 80]].map(v => col(v)); for (let i = 0; i < n; i += 6) { const c = pal[this.rnd() * 6 | 0]; for (let k = 0; k < 6; k++) cc.push(c.r, c.g, c.b); } p.setAttribute('color', new THREE.Float32BufferAttribute(cc, 3)); put(p, m, 0, 1.85 + r * .7, -r * 1.2 + .1); } else { const u = cg.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 5 + r * .37, (r % 4 + u.getY(i)) / 4); put(cg, m, 0, 1.85 + r * .7, -r * 1.2 + .1); } }
    put(new THREE.BoxGeometry(len + 2, .25, 11), this.mat({ color: red, rough: .5 }), 0, 11, -4.5); for (let i = 0; i <= 6; i++) put(new THREE.BoxGeometry(.3, 11, .3), steel, -len / 2 + i * len / 6, 5.5, -9.4); put(new THREE.BoxGeometry(len, 8, .3), seat, 0, 4, -9.6);
    // Advertising boards
    for (let n = 0; n < 16; n++) { const i = Math.floor((n + .4) * T.N / 16), s = T.curv[i] > 0 ? -1 : 1, b = this.add(new THREE.PlaneGeometry(9, 1.7), this.mat({ map: tex.ads?.[n % tex.ads.length], color: tier === 1 ? [0x2566c8, 0xffcc00, 0xf2f2f2, 0x19a35b][n % 4] : 0xffffff, side: THREE.DoubleSide, rough: .6 }), true); b.position.copy(at(i, s * (T.wall + 1.6), 1.6)); b.rotation.y = -Math.atan2(T.tz[i], T.tx[i]) + (s > 0 ? Math.PI : 0); }
  }

  scenery() {
    const { T, theme, tier, tex, rnd } = this, count = [0, 420, 520, 800, 1300, 1700][tier], S = placeScenery(T, theme, this.probe, { trees: count, clear: T.wall + 5, margin: 300, seed: '3d' });
    if (tier >= 3) { furnish(this, S); return; }
    if (tier === 1) this.coneTrees(S.trees); else this.photoTrees(S.trees);
    if (S.rocks.length) { const g = new THREE.IcosahedronGeometry(1, [0, 0, 1, 2, 3, 4][tier]), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i), k = .72 + .55 * fbm(v.x * 1.3 + 5, v.y * 1.3 + v.z * 1.7 + 5) + (tier > 3 ? .1 * fbm(v.x * 6 + 9, v.y * 6 + v.z * 5) : 0); p.setXYZ(i, v.x * k, Math.max(-.4, v.y * k * .8), v.z * k); } g.computeVertexNormals();
      const im = new THREE.InstancedMesh(g, this.mat({ color: 0xffffff, map: tier === 1 ? null : tex.rock, rough: .95 }), S.rocks.length), o = new THREE.Object3D(), c = new THREE.Color(), rc = col(mixc(theme.ground2, [150, 138, 126], .45)); S.rocks.forEach((r, i) => { const k = 1.2 + r.v ** 3 * 9; o.position.set(r.x, this.heightAt(r.x, r.z) + k * .1, r.z); o.rotation.y = r.r; o.scale.set(k * 1.2, k * (.8 + r.s * .4), k); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.copy(rc).multiplyScalar((.8 + r.v * .4) * (tier === 1 ? 1 : 1.7))); }); im.castShadow = im.receiveShadow = tier >= 4; im.computeBoundingSphere(); this.group.add(im); }
    if (T.def.theme === 'docks') this.containers(S.buildings); else this.houses(S.buildings);
  }
  coneTrees(list) {
    const { theme } = this, kind = theme.trees[0], parts = [], P = [], C = [], push = (geo, c) => { const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); C.push(c.r, c.g, c.b); } }, leaf = col(theme.tree, 1.5), wood = col([92, 62, 40]);
    if (kind >= 8) { push(new THREE.CylinderGeometry(.018, .03, .8, 4).translate(0, .4, 0), wood); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, g = new THREE.BufferGeometry(); const d = [Math.cos(a), Math.sin(a)], n = [-d[1] * .07, d[0] * .07]; g.setAttribute('position', new THREE.Float32BufferAttribute([0, .8, 0, d[0] * .25 + n[0], .88, d[1] * .25 + n[1], d[0] * .25 - n[0], .88, d[1] * .25 - n[1], d[0] * .25 + n[0], .88, d[1] * .25 + n[1], d[0] * .5, .66, d[1] * .5, d[0] * .25 - n[0], .88, d[1] * .25 - n[1]], 3)); g.setIndex([0, 1, 2, 3, 4, 5]); push(g, leaf.clone().multiplyScalar(i & 1 ? 1 : .8)); } }
    else if (kind === 4) { push(new THREE.ConeGeometry(.26, .55, 5).translate(0, .4, 0), leaf); push(new THREE.ConeGeometry(.19, .5, 5).translate(0, .75, 0), leaf.clone().multiplyScalar(1.15)); push(new THREE.CylinderGeometry(.04, .05, .2, 4).translate(0, .08, 0), wood); }
    else { push(new THREE.IcosahedronGeometry(.34, 0).scale(1, .95, 1).translate(0, .64, 0), leaf); push(new THREE.CylinderGeometry(.04, .06, .4, 4).translate(0, .2, 0), wood); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.computeVertexNormals(); const im = new THREE.InstancedMesh(g, this.mat({ vertexColors: true, side: THREE.DoubleSide }), list.length), o = new THREE.Object3D(); list.forEach((t, i) => { const k = 6 + t.s * 5; o.position.set(t.x, this.heightAt(t.x, t.z) - .2, t.z); o.rotation.y = t.r; o.scale.set(k, k, k); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.computeBoundingSphere(); this.group.add(im);
  }
  photoTrees(list) {
    const { tier, theme, tex, T } = this, solid = tex.treeShapes ? [] : null, near = solid ? SWAP : 0; if (!list.length) return; const n = list.length, q = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.attributes.position = q.attributes.position; g.attributes.uv = q.attributes.uv; g.attributes.normal = q.attributes.normal; g.instanceCount = n;
    const I = new Float32Array(n * 4), S = new Float32Array(n * 3), Ti = new Float32Array(n * 3), Ce = new Float32Array(n); list.forEach((t, i) => { const cell = theme.trees[Math.floor(t.v * theme.trees.length) % theme.trees.length], k = (cell >= 8 ? 8 : cell >= 4 && cell < 6 ? 10 : 8.5) + t.s * 7; I.set([t.x, this.heightAt(t.x, t.z) - .25, t.z, 0], i * 4); S.set([k, k, solid || t.r > 3.14 ? 1 : -1], i * 3); const b = .85 + ((t.r * 7) % 1) * .4, w = ((t.r * 13) % 1 - .5) * .22; const lush = cell < 2 ? 1.75 : cell < 4 ? 1.25 : cell < 6 ? 1.35 : 1; Ti.set([b * (1 + w) * lush, b * lush, b * (1 - w) * lush], i * 3); Ce[i] = cell;
      if (solid) { const [vx, vz] = T.point(this.probe(t.x, t.z).i - Math.round(40 / T.ds), 0); solid.push({ x: t.x, y: I[i * 4 + 1], z: t.z, k, cell, tint: new THREE.Color(...Ti.subarray(i * 3, i * 3 + 3)).multiplyScalar(GAIN[cell >> 1]), ry: Math.atan2(vx - t.x, vz - t.z) }); } }); // the side in the photo faces the cars coming towards it
    if (solid) solidTrees(this, solid);
    g.setAttribute('aInst', new THREE.InstancedBufferAttribute(I, 4)); g.setAttribute('aSize', new THREE.InstancedBufferAttribute(S, 3)); g.setAttribute('aTint', new THREE.InstancedBufferAttribute(Ti, 3)); g.setAttribute('aCell', new THREE.InstancedBufferAttribute(Ce, 1));
    const base = { map: tex.trees, alphaTest: tier >= 4 ? .42 : .5, side: THREE.DoubleSide }, m = tier === 5 || tier === 4 ? billboard(new THREE.MeshStandardMaterial({ ...base, roughness: 1, envMapIntensity: 1.5 }), true, near) : billboard(new THREE.MeshLambertMaterial(base), false);
    if (tier <= 3) m.color.setScalar(1.25); const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; this.group.add(mesh);
    if (tier >= 4) { mesh.castShadow = true; const d = billboard(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex.trees, alphaTest: .42, side: THREE.DoubleSide }), false, near); mesh.customDepthMaterial = d; }
  }
  houses(list) {
    const { theme, tier, tex } = this; if (!list.length) return; const tall = theme.build >= .9, pal = [[222, 208, 188], [198, 176, 156], [206, 212, 216], [176, 120, 98], [232, 226, 214]], roof = col([112, 62, 52]);
    list.forEach((b, i) => { const w = 12 + b.s * 10, d = 11 + b.v * 9, h = tall ? 12 + b.v ** 1.6 * 38 : 5.5 + (b.v * 3 | 0) * 2.6, y = this.heightAt(b.x, b.z), g = new THREE.BoxGeometry(w, h + 3, d), u = g.attributes.uv, c = col(pal[i % pal.length], tier >= 4 ? .8 : 1); for (let k = 0; k < u.count; k++) { const f = k >> 2, wide = f < 2 ? d : w; if (f === 2 || f === 3) u.setXY(k, 0, 0); else u.setXY(k, u.getX(k) * Math.round(wide / 9), u.getY(k) * (h + 3) / 12); }
      const m = this.add(g, this.mat({ color: c, map: tex.facade, emissive: theme.night ? 0xffffff : 0, emissiveMap: theme.night ? tex.facadeLit : null, roughnessMap: tier >= 4 ? tex.facadeR : null, metalnessMap: null, rough: 1, env: 1 }), true); m.position.set(b.x, y + h / 2 - 1.5, b.z); m.rotation.y = tall ? 0 : b.r;
      if (!tall) { const r = this.add(new THREE.ConeGeometry(Math.hypot(w, d) / 2 * 1.08, 3.4, 4, 1).rotateY(Math.PI / 4).scale(w / Math.hypot(w, d) * 1.41, 1, d / Math.hypot(w, d) * 1.41), this.mat({ color: roof, flatShading: true, rough: .85 }), true); r.position.set(b.x, y + h + 1.7, b.z); r.rotation.y = b.r; } else if (tier > 1) { const r = this.add(new THREE.BoxGeometry(w * .35, 2.4, d * .4), this.mat({ color: 0x8a8c90 }), true); r.position.set(b.x + w * .12, y + h + 1, b.z); } });
  }
  containers(list) {
    const { tier, tex, rnd } = this, pal = [[196, 60, 44], [38, 92, 150], [214, 150, 40], [58, 120, 88], [150, 152, 158], [120, 52, 88]], M = []; for (const b of list) { const n = 2 + (b.v * 4 | 0), y = this.heightAt(b.x, b.z); for (let a = 0; a < n; a++) for (let l = 0; l < 1 + (rnd() * 4 | 0); l++) M.push([b.x + a * 2.7, y + 1.3 + l * 2.6, b.z, pal[rnd() * 6 | 0]]); }
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(2.44, 2.59, 12.2), this.mat({ map: tex.corrugated, rough: .55, metal: .35 }), M.length), X = new THREE.Matrix4(); M.forEach((c, i) => { im.setMatrixAt(i, X.makeTranslation(c[0], c[1], c[2])); im.setColorAt(i, col(c[3], tier > 1 ? 1.3 : 1)); }); im.castShadow = im.receiveShadow = tier >= 4; im.computeBoundingSphere(); this.group.add(im);
    const s = this.mat({ color: col([214, 120, 40]), rough: .5, metal: .3 }), { T } = this; for (let n = 0; n < 4; n++) { const x = (90 + n * 100) * T.k, z = 262 * T.k, B = (a, b, c, px, py, pz) => { const m = this.add(new THREE.BoxGeometry(a, b, c), s, true); m.position.set(x + px, py, z + pz); }; for (const i of [-1, 1]) for (const j of [-1, 1]) B(1.4, 38, 1.4, i * 9, 19, j * 8); B(20, 2, 2, 0, 37, 8); B(20, 2, 2, 0, 37, -8); B(3, 3, 78, 0, 40, 10); B(1.2, 22, 1.2, 0, 50, -6); }
  }
  water() {
    const { tier, sky } = this, T = this.T, w = 4200, g = new THREE.PlaneGeometry(w, w).rotateX(-Math.PI / 2), m = tier >= 4 ? new THREE.MeshStandardMaterial({ color: 0x06222c, roughness: .12, metalness: .1, normalMap: this.tex.waves, normalScale: new THREE.Vector2(.5, .5) }) : this.mat({ color: col(tier === 1 ? [38, 110, 178] : [70, 140, 190]), map: tier > 1 ? this.tex.water : null }); const mesh = new THREE.Mesh(g, m); if (tier > 1) { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 220, u.getY(i) * 220); } mesh.position.set(BOARD.w * T.k / 2, -2.6, BOARD.h * T.k + w / 2 + 8); this.group.add(mesh); this.sea = m;
  }
  grass() {
    const { F, nx, nz, cell, o } = this.field, t = new THREE.DataTexture(F, nx, nz, THREE.RGFormat, THREE.FloatType); t.needsUpdate = true; const a = col(this.theme.ground), b = col(this.theme.ground2), v = (c, k) => new THREE.Vector3(c.r * k, c.g * k, c.b * k), dry = this.T.def.theme === 'autumn';
    this.blades = grassField({ count: this.tex.low ? 9000 : 30000, size: 64, height: t, origin: new THREE.Vector2(o, o), span: new THREE.Vector2((nx - 1) * cell, (nz - 1) * cell), colors: [v(a, .75), v(b, dry ? .8 : .95)], clear: 1.7, tall: dry ? .3 : .42 }); this.group.add(this.blades);
  }
}

// ───────── Textures: scanned photos, shrunk to whatever the era could hold, plus small painted ones.
export async function loadTextures(tier, theme, skyName, aniso, low) {
  const L = new THREE.ImageLoader(), img = f => L.loadAsync('tex/' + f + '.jpg'), size = [0, 0, 64, 256, 512, 1024][tier], out = { avg: {}, low }, near = tier === 2, place = Object.keys(THEMES).find(k => THEMES[k] === theme);
  const fin = (t, srgb = true) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (near) { t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; } else t.anisotropy = tier >= 4 ? aniso : tier === 3 ? 2 : 1; return t; };
  const shrink = (im, s, posterise) => { const c = canvas(s, s), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, s, s); if (posterise) { const D = g.getImageData(0, 0, s, s); let avg = 0; for (let i = 0; i < D.data.length; i += 4) avg += (D.data[i] + D.data[i + 1] + D.data[i + 2]) / 3; avg /= s * s; for (let i = 0; i < D.data.length; i += 4) { const v = (D.data[i] + D.data[i + 1] + D.data[i + 2]) / 3, k = 172 + (v - avg) * (posterise); D.data[i] = D.data[i + 1] = D.data[i + 2] = Math.max(60, Math.min(255, k)); } g.putImageData(D, 0, 0); } return c; };
  const average = im => { const c = shrink(im, 16), d = c.getContext('2d').getImageData(0, 0, 16, 16).data, a = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) a[k] += d[i + k] / 256; return new THREE.Color().setRGB(a[0] / 255, a[1] / 255, a[2] / 255, THREE.SRGBColorSpace); };
  const painted = (w, h, draw) => { const c = canvas(w, h); draw(c.getContext('2d'), w, h); return fin(new THREE.CanvasTexture(c)); }, q = tier === 2 ? .25 : tier === 3 ? .5 : 1;
  const ad = (text, bg, fg) => painted(512 * q, 96 * q, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.font = `italic 900 ${h * .72}px "Saira Extra Condensed","Arial Narrow",Arial,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h * .56, w * .94); });
  if (tier === 1) return out;
  out.banner = ad('BACKFIRE    TEN ERAS    BACKFIRE', '#e5261f', '#ffffff'); out.ads = [['HALDEN TYRES', '#ffcc00', '#141414'], ['BACKFIRE', '#e5261f', '#fff'], ['OKTANE 98', '#1b4fae', '#fff'], ['TORQUE AND SONS', '#f2f2ee', '#16161a'], ['NITRA', '#0c0c10', '#37d3ff'], ['PIT LANE COFFEE', '#4a2c1c', '#f4e4c8']].map(a => ad(...a));
  out.crowd = painted(512 * q, 128 * q, (g, w, h) => { g.fillStyle = '#26262c'; g.fillRect(0, 0, w, h); const r = seeded('crowd'), rh = h / 4, n = 34, u = w / n; for (let y = 0; y < 4; y++) for (let x = 0; x < n; x++) { const cx = (x + .5 + (r() - .5) * .3) * u, base = (y + 1) * rh, hh = rh * (.72 + r() * .2); g.fillStyle = `hsl(${r() * 360 | 0} ${30 + r() * 55 | 0}% ${25 + r() * 55 | 0}%)`; g.fillRect(cx - u * .38, base - hh * .66, u * .76, hh * .7); g.fillStyle = ['#e8b890', '#c68a62', '#8a5a3c', '#f0cca8'][r() * 4 | 0]; g.beginPath(); g.arc(cx, base - hh * .8, u * .24, 0, 7); g.fill(); g.fillStyle = ['#2a1a10', '#6a4a2a', '#111', '#e5261f', '#f4f4f0'][r() * 5 | 0]; g.beginPath(); g.arc(cx, base - hh * .86, u * .25, Math.PI, 0); g.fill(); } });
  const face = mode => (g, w, h) => { const r = seeded('facade'); g.fillStyle = mode === 'lit' ? '#000' : mode === 'r' ? '#ffffff' : '#f0ece4'; g.fillRect(0, 0, w, h); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { const X = (x + .2) * w / 4, Y = (y + .22) * h / 4, W = w / 4 * .6, H = h / 4 * .56, lit = r(); g.fillStyle = mode === 'lit' ? (lit > .55 ? `hsl(${34 + r() * 14} 80% ${40 + r() * 30}%)` : (r(), r(), '#05060a')) : mode === 'r' ? (r(), r(), '#0a0a0a') : (r(), r(), '#28333f'); g.fillRect(X, Y, W, H); if (!mode) { g.fillStyle = '#c9c3b8'; g.fillRect(X - 1, Y + H, W + 2, h * .012); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, (y + 1) * h / 4 - h * .008, w, h * .008); } } }; const fs = 256 * q; out.facade = painted(fs, fs, face('')); out.facadeLit = painted(fs, fs, face('lit')); if (tier >= 4) { out.facadeR = painted(fs, fs, face('r')); out.facadeR.colorSpace = THREE.NoColorSpace; }
  out.corrugated = painted(256 * q, 64 * q, (g, w, h) => { for (let x = 0; x < w; x++) { const v = 180 + 60 * Math.sign(Math.sin(x / w * 6.283 * 20)) * .6 + Math.random() * 8 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, 0, 1, h); } g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, w, h * .05); g.fillRect(0, h * .95, w, h * .05); });
  out.wall = painted(64, 32, (g, w, h) => { g.fillStyle = '#eee'; g.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { const v = 190 + Math.random() * 60 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(Math.random() * w, Math.random() * h, 5, 3); } g.fillStyle = '#777'; g.fillRect(0, h - 3, w, 3); });
  const trees = new THREE.TextureLoader().loadAsync('tex/trees.webp').then(t => { if (near) { const c = canvas(480, 192), g = c.getContext('2d'); g.drawImage(t.image, 0, 0, 480, 192); t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; } else { t.anisotropy = 4; } t.colorSpace = THREE.SRGBColorSpace; out.trees = t; });
  const [road, g1, g2, rock, cracks] = await Promise.all([img(tier <= 3 ? 'cracks' : 'asphalt'), img(theme.tex), img(theme.tex2), img('dirt'), img('cracks'), trees]);
  if (tier === 5 && !low) { out.blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); out.blank.needsUpdate = true; await loadTrees(out, theme.trees, fin); }
  if (tier >= 3) await loadPlaces(out, tier, place, low, { fin, shrink, painted });
  if (tier <= 3) { out.road = fin(new THREE.CanvasTexture(shrink(road, size, 1.3))); out.ground = fin(new THREE.CanvasTexture(shrink(g1, size, 1.7))); out.rock = fin(new THREE.CanvasTexture(shrink(rock, size, 1.4))); out.concrete = out.wall; out.water = fin(new THREE.CanvasTexture(shrink(g1, 64, .8))); return out; }
  const tx = (im, srgb = true) => { const t = new THREE.Texture(im); t.needsUpdate = true; return fin(t, srgb); };
  out.avg = { asphalt: average(road), [theme.tex]: average(g1), [theme.tex2]: average(g2) }; Object.assign(out, { road: tx(road), ground: tx(g1), ground2: tx(g2), rock: tx(rock), cracks: tx(cracks) }); out.concrete = tx(cracks); out.concrete = fin(new THREE.CanvasTexture(shrink(cracks, 256, .5)));
  const [rn, gn] = await Promise.all([img('asphalt_n'), img(/grass|meadow|leaves/.test(theme.tex) ? 'grass_n' : 'dirt_n')]); out.roadN = tx(rn, false); out.groundN = tx(gn, false);
  if (theme.sea) { const s = 256, c = canvas(s, s), g = c.getContext('2d'), D = g.createImageData(s, s), H = (x, y) => { let v = 0; for (let k = 0; k < 7; k++) { const a = k * 1.7, f = 1 + k; v += Math.sin((Math.round(Math.cos(a) * f * 2) * x + Math.round(Math.sin(a) * f * 2) * y) / s * 6.283 + k * 2) / f; } return v; }; for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const dx = H(x + 1, y) - H(x - 1, y), dy = H(x, y + 1) - H(x, y - 1), o = (y * s + x) * 4; D.data[o] = 128 - dx * 380; D.data[o + 1] = 128 - dy * 380; D.data[o + 2] = 235; D.data[o + 3] = 255; } g.putImageData(D, 0, 0); out.waves = fin(new THREE.CanvasTexture(c), false); }
  return out;
}
