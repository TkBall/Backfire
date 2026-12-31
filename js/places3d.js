// What stands around each circuit from 2002 onwards: trackside furniture everywhere,
// then a different set of buildings, rocks and plants for each of the ten places.
import * as THREE from 'three';
import { BOARD } from './tracks.js';
import { fbm, seeded } from './scenery.js';
import { DRIVERS } from './drivers.js';
import { Kit, rgb, WHITE, spread, people, plantCards } from './kit3d.js';

// Shapes the land before anything is placed. The quarry is cut into flat benches and the desert into mesas.
export function reshape(land, T, probe) {
  const cut = { quarry: [11, .72, 28], desert: [19, .74, 34] }[T.def.theme]; if (!cut) return land; const [step, flat, from] = cut;
  return (x, z) => { const h = land(x, z), d = probe(x, z).d - T.wall, t = Math.min(1, Math.max(0, (d - from) / 40)); if (!t) return h; const q = h / step, f = q - Math.floor(q), e = Math.min(1, Math.max(0, (f - flat) / (1 - flat))); return h * (1 - t) + (Math.floor(q) + e) * step * t; };
}

export function furnish(world, S) { new Places(world, S).build(); }

class Places {
  constructor(w, S) {
    const { T, tier, theme, tex } = w; Object.assign(this, { w, S, T, tier, theme, tex, name: T.def.theme, low: tex.low, hi: tier >= 4, kit: new Kit(w), rnd: seeded('places' + T.def.id), taken: [], crowds: [], plants: [], rocks: { boulder1: [], boulder2: [], cliff1: [], cliff2: [], face: [] }, fence: [new Uint8Array(T.N), new Uint8Array(T.N)], extraTrees: [] });
    this.fine = tier === 5 && !this.low; this.sea = theme.sea ? BOARD.h * T.k + 2 : 1e9;
    const k = this.kit, t = tex, big = { side: THREE.DoubleSide };
    k.material('plain', { rough: .85 }); k.material('thin', { rough: .8, ...big }); k.material('steel', { rough: .42, metal: .75 }); k.material('gloss', { rough: .3 }); k.material('concrete', { map: t.concrete, rough: .9 });
    k.material('glass', { rough: .08, metal: .5 }); k.material('ads', { map: t.boards, rough: .55, ...big }); k.material('teams', { map: t.teams, rough: .5 }); k.material('numbers', { map: t.numbers, rough: .6, ...big }); k.material('shops', { map: t.shops, rough: .5 }); k.material('stucco', { map: t.stucco, rough: .9 }); k.material('tiles', { map: t.tiles, rough: .85, ...big }); k.material('wood', { map: t.wood, rough: .85 }); k.material('thatch', { map: t.thatch, rough: 1, ...big }); k.material('ribbed', { map: t.corrugated, rough: .5, metal: .3 });
    k.material('mesh', { map: t.mesh, transparent: true, depthWrite: false, rough: .6, ...big }, false);
    if (t.paving) k.material('paving', { map: t.paving, rough: .9 });
    for (const f of ['brick', 'grey', 'rust', 'stone', 'glass', 'panel']) if (t['front_' + f]) k.material('front_' + f, { map: t['front_' + f], roughnessMap: t['front_' + f + '_r'], rough: 1, ...(f === 'panel' ? { emissive: 0xffffff, emissiveMap: t.front_panel_lit, emissiveIntensity: this.hi ? 2.2 : 1 } : {}) });
    const lit = (c, m) => new THREE.MeshBasicMaterial({ color: new THREE.Color(...c).multiplyScalar(this.hi ? m : 1), vertexColors: true }); k.material('lit', Object.assign(lit([1, .82, .58], 5), { isMaterial: true }), false); k.material('beacon', Object.assign(lit([1, .12, .08], 9), { isMaterial: true }), false);
  }
  build() {
    this.findCorners(); this.pits(); this.stands(); this.bridge(); this.marshals(); this.boards();
    this[this.name](); this.fences(); this.finishTrees(); this.placeStands(); this.kit.finish(); people(this.w, this.crowds.flat(), this.fine);
    for (const [k, list] of Object.entries(this.rocks)) if (list.length) spread(this.w, list, this.fine ? this.tex.rockShapes[k + '_hi'] : null, this.tex.rockShapes[k + '_lo'], this.w.mat({ map: this.tex['rock_' + k], rough: .95, side: /cliff|face/.test(k) ? THREE.DoubleSide : THREE.FrontSide }), { near: /boulder/.test(k) ? 28 : 70, size: 130, color: p => p.c || WHITE });
    plantCards(this.w, this.plants, this.tex.plants);
  }

  // Stops grass growing up through anything with a floor: marks the ground under it as if it were road.
  mow(list, w, d) { const { F, nx, nz, cell, o } = this.w.field; for (const { x, z, ry } of list) { const c = Math.cos(ry), s = Math.sin(ry), X = x - s * d / 2, Z = z - c * d / 2, R = Math.hypot(w, d) / 2 + cell; for (let j = Math.max(0, Math.floor((Z - R - o) / cell)); j <= Math.min(nz - 1, (Z + R - o) / cell); j++) for (let i = Math.max(0, Math.floor((X - R - o) / cell)); i <= Math.min(nx - 1, (X + R - o) / cell); i++) { const a = o + i * cell - X, b = o + j * cell - Z; if (Math.abs(a * c - b * s) < w / 2 + cell * .7 && Math.abs(a * s + b * c) < d / 2 + cell * .7) F[(j * nx + i) * 2 + 1] = -9; } } }

  // ───────── Finding room
  // Is this rectangle clear of every bit of road and of everything placed so far?
  free(x, z, ry, w, d, min = this.T.wall + 2) {
    const c = Math.cos(ry), s = Math.sin(ry), n = Math.max(1, Math.ceil(w / 7)), m = Math.max(1, Math.ceil(d / 7));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const a = (i / n - .5) * w, b = (j / m - .5) * d; if (this.w.probe(x + a * c + b * s, z - a * s + b * c).d < min) return false; }
    const R = Math.hypot(w, d) / 2, axes = [[c, -s], [s, c]];
    return !this.taken.some(o => { if ((o.x - x) ** 2 + (o.z - z) ** 2 > (R + o.R) ** 2) return false; for (const [ax, az] of [...axes, ...o.axes]) { const span = (q, qw, qd) => Math.abs(q[0][0] * ax + q[0][1] * az) * qw / 2 + Math.abs(q[1][0] * ax + q[1][1] * az) * qd / 2, gap = Math.abs((o.x - x) * ax + (o.z - z) * az); if (gap > span(axes, w, d) + span(o.axes, o.w, o.d) - .3) return false; } return true; });
  }
  claim(x, z, ry, w, d) { const c = Math.cos(ry), s = Math.sin(ry); this.taken.push({ x, z, w, d, R: Math.hypot(w, d) / 2, axes: [[c, -s], [s, c]] }); }
  // A plot beside the road, facing it. Returns building axes with the front edge at z = 0, or null if there is no room.
  plot(i, s, gap, w, d, min = this.T.wall + Math.min(2, gap)) {
    const { T } = this; i = ((Math.round(i) % T.N) + T.N) % T.N; const ry = -Math.atan2(T.tz[i], T.tx[i]) + (s > 0 ? Math.PI : 0), [x, z] = T.point(i, s * (T.wall + gap + d / 2)); if (z + d / 2 > this.sea || !this.free(x, z, ry, w, d, min)) return null;
    this.claim(x, z, ry, w, d); const [fx, fz] = T.point(i, s * (T.wall + gap)); return this.kit.frame(fx, Math.max(this.w.heightAt(fx, fz), this.w.heightAt(x, z)), fz, ry);
  }
  // A free spot anywhere between two distances from the road.
  spot(min, max, w, d, tries = 60, rnd = this.rnd) {
    const { T } = this; for (let n = 0; n < tries; n++) { const i = rnd() * T.N | 0, s = rnd() < .5 ? -1 : 1, f = this.plot(i, s, min + rnd() * (max - min), w, d, T.wall + min); if (f) return f; } return null;
  }
  at(i, lat, y = 0) { const { T } = this; i = ((Math.round(i) % T.N) + T.N) % T.N; const [x, z] = T.point(i, lat); return [x, T.y[i] + y, z]; }
  ground(i, lat) { const p = this.at(i, lat); p[1] = this.w.heightAt(p[0], p[2]); return p; }
  // Walks along one side of the road calling back at even gaps, measured where the thing will stand.
  walk(s, lat, gap, fn, from = 0, to = this.T.N) { let last = null; for (let i = from; i < to; i++) { const p = this.at(i, s * lat); if (last && Math.hypot(p[0] - last[0], p[2] - last[2]) < (typeof gap === 'function' ? gap() : gap)) continue; last = p; if (fn(((i % this.T.N) + this.T.N) % this.T.N, p) === false) last = null; } }

  findCorners() {
    const { T } = this, list = [], on = i => Math.abs(T.curv[(i + T.N) % T.N]) > .0075; let i = 0; while (i < T.N && on(i)) i++; const start = i;
    for (let n = 0; n < T.N; n++) { const a = start + n; if (!on(a)) continue; let b = a, peak = a; while (on(b) && b - start < T.N) { if (Math.abs(T.curv[b % T.N]) > Math.abs(T.curv[peak % T.N])) peak = b; b++; } if (b - a > 5) list.push({ a, b, peak: peak % T.N, sharp: Math.abs(T.curv[peak % T.N]), out: -Math.sign(T.curv[peak % T.N]) }); n += b - a; }
    this.corners = list; this.hard = [...list].sort((p, q) => q.sharp - p.sharp);
  }
  steps(m) { return Math.max(1, Math.round(m / this.T.ds)); }

  // ───────── Trackside, on every circuit
  crowd(list, x, y, z, ry, sitting = false) { const q = this.rnd(), pose = sitting ? (q < .78 ? 'sit' : 'sitcheer') : q < .36 ? 'stand' : q < .62 ? 'cheer' : q < .82 ? 'clap' : 'photo'; list.push({ x, y, z, ry: ry + (this.rnd() - .5) * (sitting ? .3 : .7), s: .92 + this.rnd() * .16, v: this.rnd(), pose }); }
  // One bay of the Blender grandstand: the crowd sits where the model has seats, leaving the stairs and tunnel clear.
  standBlock(f, rows, size, group) {
    const full = this.fine ? .8 : this.low ? .3 : .55, tunnel = rows >= 9;
    for (let r = 0; r < rows; r++) for (let n = 0; n < 17; n++) { const x = -5.25 + .45 + n * .6; if (Math.abs(x) < .7 || tunnel && r >= 2 && r <= 4 && Math.abs(x) < 1.75 || this.rnd() >= full) continue; const up = this.rnd() < .28, p = f.world(x, 1.4 + r * .52, -(up ? .68 : .95) - r * .95); this.crowd(group, p[0], p[1], p[2], f.ry, !up); }
    f.quad('ads', [-5.2, .1, .04], [5.2, .1, .04], [5.2, 1.22, .04], [-5.2, 1.22, .04], WHITE, this.adUv(this.taken.length * 3 % 8)); (group.bays ??= []).push({ x: f.x, y: f.y, z: f.z, ry: f.ry }); group.size = size;
  }
  placeStands() {
    const { w, tex } = this, side = { side: THREE.DoubleSide, vertexColors: true }, body = this.sheltered(w.mat({ ...side, rough: .62, metal: .1 })), seats = w.mat({ ...side, rough: .42 }), hues = [[206, 40, 36], [36, 82, 168], [214, 168, 30]]; let n = 0;
    const shape = (k, part) => [this.fine ? tex.standShapes[k + '_hi_' + part] : null, tex.standShapes[k + '_lo_' + part]], o = { near: 110, size: 60 };
    for (const g of this.crowds) if (g.bays) { const hue = rgb(...hues[n++ % 3]); this.meet(g.bays, 10.5); this.mow(g.bays, 10.5, 9); spread(w, g.bays, ...shape(g.size, 'body'), body, o); spread(w, g.bays, ...shape(g.size, 'tint'), seats, { ...o, color: () => hue }); }
  }
  stand(i, s, blocks, rows, size) { let made = 0; const group = []; this.walk(s, this.T.wall + 3.6, 10.55, j => { if (made >= blocks) return; const f = this.plot(j, s, 3.4, 10.4, rows * .95 + 2.4); if (!f) return false; made++; this.standBlock(f, rows, size, group); this.markFence(j, s, 4); }, i, i + this.steps(blocks * 11 + 30)); if (group.length) { this.crowds.push(group); } return made; }
  stands() {
    this.stand(this.T.N - this.steps(62), -1, this.name === 'city' ? 4 : 7, 11, 'main'); let n = 0;
    for (const c of this.hard) { if (n >= 4) break; if (this.stand(Math.round((c.a + c.b) / 2) - this.steps(16), c.out, n < 2 ? 4 : 3, n < 2 ? 9 : 6, n === 0 ? 'mid_roof' : n < 2 ? 'mid' : 'small') > 1) n++; }
  }
  // Under a roof you see seats and concrete, not green grass, so take most of the colour out of reflected light.
  sheltered(mat) {
    mat.onBeforeCompile = q => { q.fragmentShader = q.fragmentShader.replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      { vec3 g = vec3(.3, .4, .3); irradiance = mix(vec3(dot(irradiance, g)), irradiance, .3);
      #if defined( STANDARD ) && defined( USE_ENVMAP )
        iblIrradiance = mix(vec3(dot(iblIrradiance, g)), iblIrradiance, .3); radiance = mix(vec3(dot(radiance, g)), radiance, .5);
      #endif
      }`); }; return mat;
  }
  // The pits: one Blender bay per driver, in that driver's colours, with the crew out on the working lane.
  pits() {
    const { w, tex, T } = this, bays = [], crew = []; this.walk(1, T.wall + 7, 9.7, i => { if (bays.length >= DRIVERS.length) return; const f = this.plot(i, 1, 1, 9.6, 18, T.wall + .2); if (!f) return false;
      const d = DRIVERS[bays.length], n = bays.length, c = new THREE.Color(d.color), at = f.world(0, 0, -6.1); bays.push({ x: at[0], y: at[1], z: at[2], ry: f.ry, c }); const u = n % 2 * .5, v = 1 - ((n >> 1) + 1) * .25; f.quad('teams', [-2.6, 3.65, -6], [2.6, 3.65, -6], [2.6, 4.36, -6], [-2.6, 4.36, -6], WHITE, [u, v, u + .5, v, u + .5, v + .25, u, v + .25]);
      if (this.hi) for (const [x, z, turn, pose] of [[-4.4, -4.4, .2, 'gun'], [-1.5, -4.7, .4, 'tyre'], [1.3, -4.5, -.3, 'gun'], [4.1, -4.8, -.2, 'tyre'], [-2.9, -8.5, 1.5, 'crew'], [2.6, -5.3, .1, 'crew'], [.3, -2.6, 0, 'crew']]) if (this.rnd() < .8) { const p = f.world(x + this.rnd() * .5, .1, z); crew.push({ x: p[0], y: p[1], z: p[2], ry: f.ry + turn, s: 1, v: this.rnd(), shirt: c, pose }); } }, T.N - this.steps(56), T.N + this.steps(48));
    if (crew.length) this.crowds.push(crew); if (!bays.length) return; this.meet(bays, 11); this.mow(bays.map(b => ({ x: b.x + Math.sin(b.ry) * 6, z: b.z + Math.cos(b.ry) * 6, ry: b.ry })), 11, 18);
    const side = { side: THREE.DoubleSide, vertexColors: true }, put = (part, mat, o = {}) => spread(w, bays, this.fine ? tex.pitShapes['pit_hi_' + part] : null, tex.pitShapes['pit_lo_' + part], mat, { near: 90, size: 60, ...o });
    put('body', this.sheltered(w.mat({ ...side, rough: .6 }))); put('tint', w.mat({ ...side, rough: .4 }), { color: b => b.c }); put('glass', w.mat({ ...side, rough: .08, metal: .4 }), { shadow: false }); put('glow', new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(1, .97, .9).multiplyScalar(this.hi ? 2.4 : 1) }), { shadow: false });
  }
  // Stretches each bay a touch along the road so that neighbours meet.
  meet(bays, wide) { const gap = (a, b) => { const d = a && b ? Math.hypot(a.x - b.x, a.z - b.z) : 0; return d > wide - 1.5 && d < wide + 2.5 ? d : 0; }; bays.forEach((b, i) => { const m = [gap(bays[i - 1], b), gap(b, bays[i + 1])].filter(Boolean); if (m.length) b.s = [Math.max(...m) / wide + .002, 1, 1]; }); }
  bridge() {
    const { T, name } = this; let best = -1, len = 0; for (let i = this.steps(300); i < T.N - this.steps(260); i += 4) { let m = 0; for (let o = -10; o <= 10; o++) m = Math.max(m, Math.abs(T.curv[(i + o + T.N) % T.N])); if (m < .003) { best = i; len++; if (len > 6) break; } else len = 0; } if (best < 0) return;
    const p = this.at(best, 0), f = this.kit.frame(p[0], p[1], p[2], -Math.atan2(T.tz[best], T.tx[best]) - Math.PI / 2), half = T.wall + 2.2; this.claim(...[this.at(best, half + 1), this.at(best, -half - 1)].map(q => [q[0], q[2]])[0], 0, 7, 7); const o = this.at(best, -half - 1); this.claim(o[0], o[2], 0, 7, 7);
    if (name === 'city' || name === 'docks') { const c = rgb(214, 218, 224); for (const e of [-1, 1]) { f.box('concrete', e * half, -2, 0, 2.6, 10.2, 3.2, rgb(178, 180, 184), { uv: [5, 5] }); } f.box('steel', 0, 6.6, 0, half * 2, .35, 2.8, c); for (const z of [-1.4, 1.4]) { f.box('steel', 0, 9.1, z, half * 2, .22, .22, c); for (let k = -half; k < half - 1; k += 3) f.rod('steel', [k, 6.9, z], [k + 3, 9.1, z], .07, c); for (const q of [-1, 1]) { const e = z > 0 ? 1 : -1, X = q * 6; f.quad('ads', [X - 5.4 * e, 6.6, z * 1.12], [X + 5.4 * e, 6.6, z * 1.12], [X + 5.4 * e, 8.7, z * 1.12], [X - 5.4 * e, 8.7, z * 1.12], WHITE, this.adUv(q > 0 ? 1 : 4)); } } return; }
    const n = 22, pt = (k, r) => { const a = Math.PI * k / n; return [-Math.cos(a) * r[0], Math.sin(a) * r[1] - 1, 0]; }, O = [half + 1.2, 11.4], I = [half - 1.2, 8.8], black = rgb(26, 26, 29), yellow = rgb(255, 204, 0), W = 2.1; // a giant tyre standing across the road
    for (let k = 0; k < n; k++) { const a = pt(k, O), b = pt(k + 1, O), c = pt(k, I), d = pt(k + 1, I), z = (q, v) => [q[0], q[1], v]; f.quad('plain', z(a, W), z(b, W), z(b, -W), z(a, -W), black); f.quad('plain', z(c, -W), z(d, -W), z(d, W), z(c, W), black); for (const e of [-1, 1]) { const q = e > 0 ? [z(c, W), z(d, W), z(b, W), z(a, W)] : [z(a, -W), z(b, -W), z(d, -W), z(c, -W)], side = k > 6 && k < 15; f.quad('plain', ...q.reverse(), side ? yellow : black); } }
    for (const e of [-1, 1]) f.quad('ads', [-6.2 * e, 8.05, e * (W + .06)], [6.2 * e, 8.05, e * (W + .06)], [6.2 * e, 10, e * (W + .06)], [-6.2 * e, 10, e * (W + .06)], WHITE, this.adUv(0));
  }
  adUv(n) { const x = n % 2 * .5, y = 1 - ((n >> 1) + 1) * .25; return [x + .003, y + .004, x + .497, y + .004, x + .497, y + .246, x + .003, y + .246]; }
  marshals() {
    const orange = rgb(255, 104, 20), group = [], { T } = this;
    for (const c of this.corners) for (const [i, s] of [[c.a - this.steps(14), c.out]]) { const f = this.plot(i, s, 1.6, 3.4, 2.6); if (!f) continue; f.box('plain', 0, -1, -1.3, 3, 1.9, 2.2, rgb(232, 232, 228)); f.box('plain', 0, .9, -.24, 3, 1, .08, orange); for (const [a, b] of [[-1.4, -.3], [1.4, -.3], [-1.4, -2.3], [1.4, -2.3]]) f.rod('steel', [a, .9, b], [a, 3.4, b], .05); f.box('plain', 0, 3.4, -1.3, 3.5, .14, 2.8, orange); for (const x of [-.6, .7]) { const p = f.world(x, .9, -1); group.push({ x: p[0], y: p[1], z: p[2], ry: f.ry, s: 1, v: this.rnd(), shirt: orange, pose: x > 0 ? 'flag' : 'stand' }); }
      const q = this.plot(i - this.steps(9), s, 2, 1.4, 1.2); if (q) { const p = q.world(0, 0, -.5); group.push({ x: p[0], y: p[1], z: p[2], ry: q.ry, s: 1, v: this.rnd(), shirt: orange, pose: 'flag' }); } }
    if (group.length) this.crowds.push(group);
    for (const c of this.corners) { if (c.sharp < .0125) continue; let run = 0; while (run < 60 && Math.abs(T.curv[(c.a - 1 - run + 2 * T.N) % T.N]) < .0075) run++; [150, 100, 50].forEach((m, n) => { const st = this.steps(m); if (st > run + 6) return; const i = c.a - st, h = Math.atan2(T.tz[(i + T.N) % T.N], T.tx[(i + T.N) % T.N]); const p = this.at(i, c.out * (T.wall + .75)), f = this.kit.frame(p[0], p[1], p[2], -h - Math.PI / 2); f.rod('steel', [0, 0, -.05], [0, 1, -.05], .05); f.quad('numbers', [-.6, .95, 0], [.6, .95, 0], [.6, 3.1, 0], [-.6, 3.1, 0], WHITE, [n / 4, 0, (n + 1) / 4, 0, (n + 1) / 4, 1, n / 4, 1]); }); }
  }
  // Advertising: long runs around the outside of corners.
  boards() {
    const runs = [...this.corners.filter((c, n) => c.sharp > .011 || n % 2).map(c => [c.a - 3, c.b + 3, c.out])]; let n = 0; const w = 6.6, street = this.theme.build >= .9;
    for (const [a, b, s] of runs) this.walk(s, this.T.wall + 1.2, w + .05, i => { if (this.rnd() < .12) { n++; return; } const h = -Math.atan2(this.T.tz[i], this.T.tx[i]) + (s > 0 ? Math.PI : 0), p = this.at(i, s * (this.T.wall + (street ? .62 : .5))), f = this.kit.frame(p[0], p[1], p[2], h), y = street ? .95 : .8; f.quad('ads', [-w / 2, y, 0], [w / 2, y, 0], [w / 2, y + 1.15, 0], [-w / 2, y + 1.15, 0], WHITE, this.adUv(n++ * 3 % 8)); }, a, b);
  }
  markFence(i, s, reach) { const F = this.fence[s > 0 ? 1 : 0], N = this.T.N; for (let o = -reach; o <= reach; o++) F[(i + o + N) % N] = 1; }
  fences() {
    const { T, w } = this, street = this.theme.build >= .9; for (const c of this.corners) for (let i = c.a - this.steps(16); i < c.b + this.steps(16); i++) this.markFence((i + T.N) % T.N, c.out, 0);
    const mat = w.mat({ map: this.tex.mesh, transparent: true, depthWrite: false, side: THREE.DoubleSide, rough: .5 }), posts = [], top = street ? 4 : 3.6;
    for (const s of [-1, 1]) { const F = this.fence[s > 0 ? 1 : 0]; if (street) F.fill(1); let i = 0; while (i < T.N) { if (!F[i]) { i++; continue; } const a = i; while (i < T.N && F[i]) i++; if (i - a < 4) continue; const g = w.ribbon([{ lat: s * (T.wall + .95), dy: .7 }, { lat: s * (T.wall + .95), dy: top - .7 }, { lat: s * (T.wall + .45), dy: top }], { from: a, to: i, uv: (l, r, c) => [r / .55, c.dy / .55] }), m = w.add(g, mat, false); m.renderOrder = 3; for (let j = a; j < i; j++) posts.push([j, s]); } }
    if (!posts.length) return; const g = new THREE.BoxGeometry(.09, top, .09).translate(0, top / 2, 0); spread(w, posts.map(([j, s]) => { const p = this.at(j, s * (T.wall + 1)); return { x: p[0], y: p[1], z: p[2], ry: -Math.atan2(T.tz[j], T.tx[j]) }; }), null, g, w.mat({ color: 0x74787e, rough: .5, metal: .7 }), { shadow: this.fine, far: 330 });
  }
  // Knots of spectators on the banks outside the corners.
  spectators(count, gap = 3) {
    if (this.low) count = Math.ceil(count / 2); for (let n = 0, tries = 0; n < count && tries < count * 8; tries++) { const c = this.corners[tries % this.corners.length], i = c.a + this.rnd() * (c.b - c.a), f = this.plot(i, this.rnd() < .85 ? c.out : -c.out, gap, 15, 6); if (!f) continue; n++; const g = []; for (let k = 0, m = this.low ? 12 : 34; k < m; k++) { const p = f.world((this.rnd() - .5) * 14.5, 0, -(this.rnd() ** 1.5) * 5.6); this.crowd(g, p[0], this.w.heightAt(p[0], p[2]), p[2], f.ry); } this.crowds.push(g); }
  }

  // ───────── Trees, bushes and rocks
  finishTrees() {
    const T = this.T, list = this.S.trees.filter(o => this.clearOf(o.x, o.z, 3.5));
    this.w.photoTrees([...list, ...this.extraTrees]);
  }
  plant(x, z, w, h, cell, tint = 1, dy = -.1) { const b = tint * (.8 + this.rnd() * .4), v = (this.rnd() - .5) * .16; this.plants.push({ x, y: this.w.heightAt(x, z) + dy, z, w, h, cell, flip: this.rnd() < .5, tint: [b * (1 + v), b, b * (1 - v)] }); }
  // Scatters plants thickest near the road, where they are seen.
  scatter(count, near, far, pick) { if (this.low) count *= .6; const { T, rnd } = this; for (let n = 0; n < count; n++) { const i = rnd() * T.N | 0, s = rnd() < .5 ? -1 : 1, [x, z] = T.point(i, s * (T.wall + near + rnd() ** 1.8 * (far - near))); if (this.w.probe(x, z).d < T.wall + near || z > this.sea || !this.clearOf(x, z, 1.5)) continue; pick(x, z); } }
  clearOf(x, z, r) { return !this.taken.some(t => { const a = x - t.x, b = z - t.z; return Math.abs(a * t.axes[0][0] + b * t.axes[0][1]) < t.w / 2 + r && Math.abs(a * t.axes[1][0] + b * t.axes[1][1]) < t.d / 2 + r; }); }
  bushes(count, near = 4, far = 60, tint = 1.5, cells = [2, 3, 5]) { this.scatter(count, near, far, (x, z) => { const k = 2 + this.rnd() * 2.6; this.plant(x, z, k * 1.15, k * 1.05, cells[this.rnd() * cells.length | 0], tint); }); }
  rock(kind, x, z, s, ry, c, sink = .06, stretch = 1) { this.rocks[kind].push({ x, y: this.w.heightAt(x, z) - s * sink, z, ry, s: [s, s * stretch, s], c }); }
  boulders(count, near, far, size, c) { this.scatter(count, near, far, (x, z) => this.rock(this.rnd() < .5 ? 'boulder1' : 'boulder2', x, z, size * (.35 + this.rnd() ** 3 * 2), this.rnd() * 6.28, c, .15)); }
  // Rock walls that turn their faces to the road.
  cliffs(count, min, max, size, c, stretch = 1.15, kinds = ['cliff1', 'cliff2', 'face']) {
    if (this.low) count *= .7; const { T, rnd } = this, wide = { cliff1: 8.3, cliff2: 20, face: 5 }, deep = { cliff1: 4.4, cliff2: 6.6, face: 3.8 };
    for (let n = 0; n < count; n++) for (let k = 0; k < 12; k++) { const kind = kinds[rnd() * kinds.length | 0], s = size * (kind === 'cliff2' ? .55 : 1.25) * (.7 + rnd() * .8), f = this.plot(rnd() * T.N | 0, rnd() < .5 ? -1 : 1, min + rnd() ** 1.4 * (max - min), wide[kind] * s * .85, deep[kind] * s * 1.1, T.wall + min * .8); if (!f) continue; const p = f.world(0, 0, -deep[kind] * s * .55); this.rocks[kind].push({ x: p[0], y: Math.min(...[-.45, 0, .45].flatMap(a => [0, -.6].map(b => { const q = f.world(a * wide[kind] * s, 0, b * deep[kind] * s); return this.w.heightAt(q[0], q[2]); }))) - s * .4, z: p[2], ry: f.ry + (rnd() - .5) * .5, s: [s, s * stretch, s], c }); break; }
  }

  // ───────── Buildings
  cottage(f, w, d, floors, wall, roof, { chimney = true, key = 'stucco', pitch = .42, roofKey = 'tiles' } = {}) { const h = floors * 2.9 + .4; f.box(key, 0, -2.5, -d / 2, w, h + 2.5, d, wall, { uv: key === 'stucco' ? [11, 8.7, .05, -.29] : [3, 3], top: null }); f.gable(roofKey, 0, h, -d / 2, w, d * pitch, d, roof, { ends: 'plain', endColor: wall, over: .6 }); f.box('wood', -w * .18, 0, .06, 1.1, 2.1, .14, rgb(70, 92, 84), { uv: [1, 1] }); if (chimney) f.box('plain', w * .3, h + d * pitch * .4, -d * .36, .9, d * pitch * .8 + .7, .9, rgb(150, 92, 74)); }
  tent(f, x, z, w, d, c) { for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) f.rod('steel', [x + a * w / 2, -1, z + b * d / 2], [x + a * w / 2, 2.6, z + b * d / 2], .05); const t = [x, 5.2, z], q = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => [x + a * w / 2, 2.6, z + b * d / 2]); for (let k = 0; k < 4; k++) { const a = q[k], b = q[(k + 1) % 4], ma = a.map((v, i) => i === 1 ? 3.3 : v * .5 + t[i] * .5), mb = b.map((v, i) => i === 1 ? 3.3 : v * .5 + t[i] * .5); f.quad('thin', a, b, mb, ma, c); f.quad('thin', ma, mb, t, t, c); f.quad('thin', [a[0], 2.15, a[2]], [b[0], 2.15, b[2]], b, a, c); } }
  // A row of posts and rails beside the road.
  rails(s, gap, from, to, c, key = 'wood') { let last = null; this.walk(s, this.T.wall + gap, 3, (i, p) => { if (this.w.probe(p[0], p[2]).d < this.T.wall + gap - 1 || p[2] > this.sea || !this.clearOf(p[0], p[2], 1)) { last = null; return; } p[1] = this.w.heightAt(p[0], p[2]); const f = this.kit.frame(0, 0, 0, 0); f.rod(key, [p[0], p[1] - .4, p[2]], [p[0], p[1] + 1.25, p[2]], .08, c); if (last) for (const y of [.55, 1.05]) f.rod(key, [last[0], last[1] + y, last[2]], [p[0], p[1] + y, p[2]], .055, c); last = p; }, from, to); }
  poles(s, gap, c) { let last = null; this.walk(s, this.T.wall + gap, 42, (i, p) => { if (this.w.probe(p[0], p[2]).d < this.T.wall + gap - 2 || p[2] > this.sea) { last = null; return; } p[1] = this.w.heightAt(p[0], p[2]); const f = this.kit.frame(p[0], p[1], p[2], -Math.atan2(this.T.tz[i], this.T.tx[i])); f.rod('wood', [0, -1, 0], [0, 9, 0], .15, c, 6, .11); f.box('wood', 0, 8.2, 0, .14, .14, 2.4, c, { uv: [2, 2] }); const e = [-1.1, 0, 1.1].map(z => f.world(0, 8.42, z)); if (last) { const g = this.kit.frame(0, 0, 0, 0); for (let k = 0; k < 3; k++) { let a = last[k]; for (let n = 1; n <= 5; n++) { const t = n / 5, b = last[k].map((v, q) => v + (e[k][q] - v) * t); b[1] -= 1.5 * 4 * t * (1 - t); g.rod('plain', a, b, .018, rgb(20, 20, 22), 3); a = b; } } } last = e; }); }
  boat(x, z, ry, L, hull, sail) { const f = this.kit.frame(x, -2.6, z, ry), b = L * .15, H = L * .1 + .5, white = rgb(240, 240, 236), sec = [[-.5, .8], [-.2, 1], [.15, .95], [.38, .55], [.5, .02]]; for (let k = 0; k < 4; k++) { const [a, wa] = sec[k], [c, wc] = sec[k + 1]; for (const e of [-1, 1]) f.quad('thin', [a * L, -.3, e * b * wa * .6], [c * L, -.3, e * b * wc * .6], [c * L * 1.04, H * (1 + c * .3), e * b * wc], [a * L * 1.04, H * (1 + a * .3), e * b * wa], hull); f.quad('thin', [a * L * 1.04, H * (1 + a * .3) - .08, b * wa], [c * L * 1.04, H * (1 + c * .3) - .08, b * wc], [c * L * 1.04, H * (1 + c * .3) - .08, -b * wc], [a * L * 1.04, H * (1 + a * .3) - .08, -b * wa], white); } f.quad('thin', [-.52 * L, -.3, -b * .48], [-.52 * L, -.3, b * .48], [-.52 * L, H * .85, b * .8], [-.52 * L, H * .85, -b * .8], hull); f.box('gloss', -.08 * L, H * .9, 0, L * .36, L * .07 + .4, b * 1.1, white); f.box('glass', -.08 * L, H + L * .03 + .1, 0, L * .365, L * .025 + .15, b * 1.12, rgb(30, 40, 50)); if (sail) { const m = L * 1.25; f.rod('steel', [.08 * L, H, 0], [.08 * L, H + m, 0], .07, white, 5); f.rod('steel', [.08 * L, H + 1.5, 0], [-.4 * L, H + 1.4, 0], .06, white); if (sail > 1) { f.quad('thin', [.07 * L, H + 1.7, .02], [.07 * L, H + m * .98, .02], [.07 * L, H + m * .98, .02], [-.38 * L, H + 1.7, L * .07], white); f.quad('thin', [.1 * L, H + m * .85, 0], [.52 * L, H + .4, 0], [.52 * L, H + .4, 0], [.12 * L, H + 1, L * .08], white); } else for (const e of [[.52 * L, H], [-.52 * L, H]]) f.rod('plain', [.08 * L, H + m, 0], [e[0], e[1], 0], .015, rgb(60, 60, 60), 3); } }

  // ───────── The ten places
  city() {
    const { T } = this, rnd = seeded('harbour blocks'), trim2 = seeded('harbour trimmings'), W = T.wall, cream = [[236, 214, 176], [226, 176, 132], [240, 226, 206], [206, 128, 100], [232, 200, 150], [198, 206, 204], [222, 150, 128]], fronts = ['brick', 'grey', 'rust', 'stone'], awn = [[190, 48, 44], [36, 92, 80], [240, 232, 214], [44, 76, 140], [226, 160, 50]];
    for (const s of [-1, 1]) { const g = this.w.ribbon([{ lat: s * (W + .5), dy: .16 }, { lat: s * (W + 6), dy: .16 }], { uv: (l, r) => [l / 3, r / 3] }); this.w.add(g, this.w.mat({ map: this.tex.paving, color: 0xd8d2c8, rough: .9 })); }
    for (const s of [-1, 1]) {
      let i = 0; while (i < T.N) {
        let f = null, w = 0, floors = 0, d = 0; for (const want of [15 + rnd() * 12, 12, 8.5]) { w = Math.round(want / 3) * 3; d = 12 + rnd() * 4; f = this.plot(i + this.steps(w / 2), s, 5.6, w, d, W + 4.6); if (f) break; } if (!f) { i += 1; continue; }
        const q = this.at(i + this.steps(w / 2), s * (W + 5.6)), next = i; let run = 0, j = i; while (run < w + .1 && j < i + 30) { const a = this.at(j, s * (W + 5.6)), b = this.at(j + 1, s * (W + 5.6)); run += Math.hypot(a[0] - b[0], a[2] - b[2]); j++; } i = Math.max(next + 1, j);
        const modern = rnd() < .22, plaster = !modern && rnd() < .62, tone = plaster ? rgb(...cream[rnd() * 7 | 0]) : WHITE, key = modern ? 'front_glass' : plaster ? 'stucco' : 'front_' + fronts[rnd() * 4 | 0], trim = plaster ? rgb(242, 236, 224) : rgb(206, 200, 190); floors = plaster ? 3 + (rnd() * 3 | 0) : 4 + (rnd() * 5 | 0); const h = floors * 3.15, base = 4.3;
        f.quad('shops', [-w / 2, -1, 0], [w / 2, -1, 0], [w / 2, base, 0], [-w / 2, base, 0], WHITE, (u => [u, 0, u + w / 48, 0, u + w / 48, 1, u, 1])((rnd() * 8 | 0) / 8)); f.box('concrete', 0, -2, -d / 2 - .02, w, base + 2, d - .04, trim, { uv: [4, 4], front: false, top: null }); f.box('plain', 0, base, -d / 2 + .15, w + .2, .35, d + .3, trim);
        f.box(key, 0, base + .3, -d / 2, w, h, d, tone, { uv: key === 'stucco' ? [12, 9.45, (rnd() * 4 | 0) / 4, 0] : key === 'front_stone' ? [30, 37.8, (rnd() * 16 | 0) / 16, 0] : key === 'front_glass' ? [21, 25.2, (rnd() * 14 | 0) / 14, 0] : [18, 18.9, (rnd() * 6 | 0) / 6, 0], top: 'concrete', topColor: rgb(150, 146, 140) }); const top = base + .3 + h;
        if (plaster && rnd() < .7) { f.box('plain', 0, top, -d / 2 + .2, w + .6, .25, d + .8, trim); f.gable('tiles', 0, top + .25, -d / 2, w, 2.6, d, rgb(206, 116, 82), { ends: 'plain', endColor: tone, over: .45 }); } else { f.box('plain', 0, top, .1, w + .3, .8, .6, trim); f.box('plain', 0, top, -d, w, .8, .3, trim); for (const e of [-1, 1]) f.box('plain', e * (w / 2 - .15), top, -d / 2, .3, .8, d, trim); f.box('plain', w * .2, top, -d * .6, 3.4, 2.4, 3, rgb(176, 178, 180)); f.box('steel', -w * .25, top, -d * .5, 1.8, 1.2, 1.4, rgb(196, 198, 202)); }
        if (rnd() < .7) { const c = rgb(...awn[rnd() * 5 | 0]), aw = Math.min(w - 1.5, 6 + rnd() * 10), x = (rnd() - .5) * (w - aw - 1); f.quad('thin', [x - aw / 2, 2.85, 1.7], [x + aw / 2, 2.85, 1.7], [x + aw / 2, 3.5, .05], [x - aw / 2, 3.5, .05], c); f.quad('thin', [x - aw / 2, 2.55, 1.7], [x + aw / 2, 2.55, 1.7], [x + aw / 2, 2.85, 1.7], [x - aw / 2, 2.85, 1.7], c); }
        if (this.hi && plaster) for (let k = 1; k < floors; k++) if (trim2() < .4) { const x = (Math.floor(trim2() * w / 3) + .5) * 3 - w / 2, y = base + .3 + k * 3.15 + .2; f.box('plain', x, y, .5, 2.4, .14, 1, trim); for (let b = -1.15; b < 1.2; b += .38) f.rod('plain', [x + b, y + .1, .95], [x + b, y + 1, .95], .02, rgb(30, 32, 34), 3); f.box('plain', x, y + 1, .95, 2.4, .06, .06, rgb(30, 32, 34)); }
      }
      this.walk(s, W + 3.4, 24, (i, p) => { if (this.w.probe(p[0], p[2]).d < W + 2.4 || !this.clearOf(p[0], p[2], .6)) return; this.extraTrees.push({ x: p[0], z: p[2], s: .1 + rnd() * .22, v: rnd(), r: rnd() * 6.28 }); const f = this.kit.frame(p[0], p[1], p[2], 0); f.box('concrete', 0, 0, 0, 1.5, .55, 1.5, rgb(190, 186, 176), { uv: [2, 2] }); });
    }
    this.theme = this.w.theme; // towers further back make the skyline
    for (let n = 0; n < 46; n++) { const w = 18 + (rnd() * 3 | 0) * 6, d = 18 + rnd() * 8, f = this.spot(26, 170, w, d, 20, rnd); if (!f) continue; const key = ['front_glass', 'front_stone', 'front_grey', 'front_glass'][rnd() * 4 | 0], h = 26 + rnd() ** 2 * 46; f.box(key, 0, -4, -d / 2, w, h + 4, d, WHITE, { uv: key === 'front_stone' ? [30, 37.8] : key === 'front_glass' ? [21, 25.2] : [18, 18.9], top: 'concrete', topColor: rgb(150, 150, 150) }); f.box('plain', 0, h, -d / 2, w * .5, 3.2, d * .5, rgb(180, 182, 186)); if (rnd() < .4) f.rod('steel', [0, h + 3, -d / 2], [0, h + 14, -d / 2], .15); }
    const y0 = this.sea + 12; for (let n = 0; n < (this.low ? 26 : 56); n++) { const L = 8 + rnd() * 14; this.boat(20 + rnd() * (BOARD.w * T.k - 40), y0 + 12 + rnd() * 90, (rnd() < .5 ? 0 : Math.PI) + 1.57 + (rnd() - .5) * .2, L, rnd() < .7 ? rgb(244, 244, 240) : rgb(28, 48, 84), rnd() < .6 ? 1 : 0); }
    this.S.trees = this.S.trees.filter(t => this.w.probe(t.x, t.z).d > W + 24); this.spectators(18, 1.3); this.streetPeople();
  }
  streetPeople() { const g = {}, { T } = this; for (let n = 0; n < (this.low ? 90 : 320); n++) { const i = this.rnd() * T.N | 0, s = this.rnd() < .5 ? -1 : 1, p = this.at(i, s * (T.wall + 1.5 + this.rnd() * 3), .16); if (this.w.probe(p[0], p[2]).d < T.wall + 1.2 || !this.clearOf(p[0], p[2], .2)) continue; const k = Math.floor(i / T.N * 10); this.crowd(g[k] ??= [], p[0], p[1], p[2], -Math.atan2(T.tz[i], T.tx[i]) + (s > 0 ? Math.PI : 0)); } this.crowds.push(...Object.values(g)); }

  docks() {
    const { T, rnd, w } = this, W = T.wall, boxes = [], pal = [[190, 58, 44], [36, 92, 150], [212, 140, 40], [54, 122, 86], [168, 170, 174], [118, 54, 88], [30, 112, 128], [226, 222, 212]], lamp = rgb(255, 255, 255);
    for (const s of [-1, 1]) this.walk(s, W + 8, 13, i => {
      if (rnd() < .34) { const n = 34, d = 20, f = this.plot(i + this.steps(10), s, 6, n, d); if (f) { const c = rgb(...[[120, 134, 148], [150, 96, 76], [104, 124, 112], [170, 164, 150]][rnd() * 4 | 0]), h = 9 + rnd() * 3; f.box('ribbed', 0, -2, -d / 2, n, h + 2, d, c, { uv: [6, 60], top: null }); f.gable('ribbed', 0, h, -d / 2, n, 3.2, d, rgb(130, 136, 144), { endColor: c, over: .4, tile: 6 }); for (let k = -1; k <= 1; k++) { f.quad('ribbed', [k * 10 - 2.6, -.5, .06], [k * 10 + 2.6, -.5, .06], [k * 10 + 2.6, 4.8, .06], [k * 10 - 2.6, 4.8, .06], rgb(210, 200, 176), [0, 0, 0, 1, 1, 1, 1, 0]); f.box('lit', k * 10, 5.5, .35, 1.3, .22, .5, lamp); } const e = rnd() * 8 | 0; f.quad('ads', [-6, 6.2, .1], [6, 6.2, .1], [6, 8.5, .1], [-6, 8.5, .1], WHITE, this.adUv(e)); return; } }
      for (let row = 0; row < 3; row++) { const f = this.plot(i, s, 3.4 + row * 3.1, 12.3, 2.6); if (!f) continue; const top = 1 + (rnd() * (row + 2.6) | 0); for (let l = 0; l < top; l++) boxes.push({ x: f.world(0, 0, -1.25)[0], z: f.world(0, 0, -1.25)[2], y: f.y + 1.3 + l * 2.6, ry: f.ry, c: pal[rnd() * 8 | 0] }); } });
    for (let n = 0; n < 60; n++) { const f = this.spot(20, 150, 40, 9, 8); if (!f) continue; for (let a = -1; a <= 1; a++) for (let r = 0; r < 3; r++) for (let l = 0, m = 1 + rnd() * 4.6 | 0; l < m; l++) { const p = f.world(a * 12.6, 0, -1.4 - r * 2.7); boxes.push({ x: p[0], y: f.y + 1.3 + l * 2.6, z: p[2], ry: f.ry, c: pal[rnd() * 8 | 0] }); } }
    // the ship alongside, stacked with containers
    const shipZ = this.sea + 62, cx = BOARD.w * T.k * .52, S = this.kit.frame(cx, -3, shipZ, 0), L = 210, navy = rgb(30, 52, 92), red = rgb(150, 44, 38); const sec = [[-.5, .72], [-.42, 1], [.34, 1], [.43, .66], [.5, .04]]; for (let k = 0; k < 4; k++) { const [a, wa] = sec[k], [b, wb] = sec[k + 1]; for (const e of [-1, 1]) for (const [y0, y1, c] of [[0, 2.4, red], [2.4, 13, navy]]) S.quad('thin', [a * L, y0, e * 15 * wa], [b * L, y0, e * 15 * wb], [b * L, y1, e * 15 * wb], [a * L, y1, e * 15 * wa], c); S.quad('thin', [a * L, 12.6, 15 * wa], [b * L, 12.6, 15 * wb], [b * L, 12.6, -15 * wb], [a * L, 12.6, -15 * wa], rgb(110, 60, 50)); } S.quad('thin', [-.5 * L, 0, -11], [-.5 * L, 0, 11], [-.5 * L, 13, 11], [-.5 * L, 13, -11], navy);
    S.box('front_panel', -.4 * L, 12.6, 0, 13, 27, 28, WHITE, { uv: [26, 38] }); S.box('lit', -.4 * L + 6.7, 34, 0, .3, 1.6, 26, lamp); for (let a = 0; a < 11; a++) for (let r = 0; r < 10; r++) for (let l = 0, m = 2 + (Math.sin(a * 1.7) + 1) * 2 + rnd() | 0; l < m; l++) boxes.push({ x: cx - 64 + a * 12.8, y: 11 + l * 2.6, z: shipZ - 12 + r * 2.6, ry: 0, c: pal[(a * 3 + r * 5 + l * 2 + rnd() * 3 | 0) % 8] });
    // ship-to-shore cranes
    const blue = rgb(226, 118, 34); for (let n = 0; n < 4; n++) { const f = this.kit.frame(cx - 90 + n * 58, -1, this.sea + 22, 0), R = (a, b, r) => f.rod('steel', a, b, r, blue); for (const x of [-9, 9]) { for (const z of [-11, 11]) R([x, 0, z], [x, 40, z], .8); R([x, 20, -11], [x, 40, 11], .4); R([x, 20, 11], [x, 40, -11], .4); R([x, 20, -11], [x, 20, 11], .6); R([x, 40, -11], [x, 40, 11], .6); } for (const z of [-11, 11]) R([-9, 40, z], [9, 40, z], .6); const up = n === 1; for (const x of [-3, 3]) { R([x, 41, -30], [x, 41, 11], .7); R([x, 41, 11], up ? [x, 82, 38] : [x, 41, 64], .7); R([x, 40, 2], [x, 62, 6], .5); R([x, 62, 6], up ? [x, 72, 32] : [x, 41.5, 50], .2); R([x, 62, 6], [x, 41.5, -28], .2); } for (let z = -28; z < 11; z += 6) R([-3, 41, z], [3, 41, z + 6], .15); f.box('ribbed', 0, 41.5, -22, 7, 4.5, 11, rgb(210, 212, 216), { uv: [4, 40] }); for (const x of [-9, 9]) f.box('lit', x, 19, -11.6, 1.6, .5, .5, lamp); f.box('beacon', 0, 62.2, 6, .7, .7, .7, WHITE); if (up) f.box('beacon', 0, 82.2, 38, .7, .7, .7, WHITE); }
    if (boxes.length) { const g = new THREE.BoxGeometry(12.2, 2.59, 2.44), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * ((i >> 2) < 2 ? .8 : 4), u.getY(i)); spread(w, boxes, null, g, w.mat({ map: this.tex.container, normalMap: this.fine ? this.tex.container_n : null, rough: .5, metal: .25 }), { size: 130, color: p => rgb(...p.c, 1.15) }); }
    // tower blocks across the water and behind the yard
    for (let n = 0; n < 26; n++) { const d = 20, f = this.spot(60, 260, 30, d, 14); if (f) f.box('front_panel', 0, -4, -d / 2, 24 + rnd() * 6, 30 + rnd() ** 2 * 60, d, WHITE, { uv: [26, 38, rnd(), 0], top: 'plain', topColor: rgb(50, 52, 58) }); }
    if (this.tex.pool) { const m = new THREE.MeshBasicMaterial({ map: this.tex.pool, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, opacity: .5, fog: false }); for (const [i, s] of w.lampSpots) { const n = 4, g = w.ribbon([{ lat: s * (W + 1), dy: .05 }, { lat: s * (W - 6), dy: .06 }, { lat: s * (W - 13), dy: .06 }, { lat: s * (W - 21), dy: .06 }], { from: (i + T.N - n) % T.N, to: (i + T.N - n) % T.N + 2 * n, uv: (l, r) => [(Math.abs(l - s * (W + 1))) / 22, 0] }), u = g.attributes.uv; for (let k = 0; k < u.count; k++) u.setY(k, Math.floor(k / 4) / (2 * n)); const q = w.add(g, m, false); q.receiveShadow = false; q.renderOrder = 2; } }
    this.spectators(4);
  }

  desert() {
    const { rnd, T } = this, red = rgb(255, 196, 160), pale = rgb(236, 220, 200);
    this.cliffs(26, 26, 90, 2.4, red, 1.2); this.cliffs(34, 90, 260, 5, red, 1.5, ['cliff2']); this.boulders(150, 3, 70, 1.5, red);
    this.scatter(520, 3, 90, (x, z) => { const k = 1.2 + rnd() * 1.6; this.plant(x, z, k * 1.3, k, [4, 3, 5, 4][rnd() * 4 | 0], 1.7); }); this.scatter(110, 5, 80, (x, z) => { const h = 4 + rnd() * 3.6; this.plant(x, z, h, h, 7 + (rnd() * 2 | 0), 1.15); }); this.scatter(60, 6, 80, (x, z) => { const h = 3.4 + rnd() * 3, c = rnd() < .5 ? 0 : 1; this.plant(x, z, h, h, c, 1.35); }); this.S.trees = [];
    this.poles(-1, 9, rgb(140, 108, 84));
    let f = this.spot(8, 26, 30, 12); if (f) { const c = rgb(236, 206, 170); f.box('stucco', 0, -2, -6, 26, 5.6, 9, c, { uv: [9, 8.7, 0, -.1], top: 'plain', topColor: rgb(170, 130, 104) }); f.box('plain', 0, 3.6, -.5, 27, .3, 3.4, rgb(178, 70, 50)); for (let x = -12; x <= 12; x += 4) f.rod('wood', [x, -1, 1], [x, 3.6, 1], .09, rgb(150, 110, 84)); f.rod('steel', [15, -1, 1], [15, 10, 1], .18); f.box('plain', 15, 6.4, 1, 5.6, 3.4, .4, rgb(30, 120, 128)); for (const z of [1.25, .75]) f.quad('ads', z > 1 ? [12.5, 7, z] : [17.5, 7, z], z > 1 ? [17.5, 7, z] : [12.5, 7, z], z > 1 ? [17.5, 9.2, z] : [12.5, 9.2, z], z > 1 ? [12.5, 9.2, z] : [17.5, 9.2, z], WHITE, this.adUv(2)); }
    for (let n = 0; n < 2; n++) { f = this.spot(10, 40, 8, 8); if (f) this.waterTower(f); f = this.spot(10, 45, 6, 6); if (f) this.windpump(f); } this.spectators(10);
  }
  waterTower(f) { const c = rgb(150, 116, 92); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) f.rod('wood', [a * 2.4, -1, -4 + b * 2.4], [a * 1.8, 9, -4 + b * 1.8], .16, c); for (const y of [3, 6]) for (const [a, b, q, r] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) f.rod('wood', [a * 2.1, y - 2, -4 + b * 2.1], [q * 2, y + 2, -4 + r * 2], .07, c); f.box('wood', 0, 9, -4, 5, .25, 5, c, { uv: [2, 2] }); f.cone('wood', 0, 9.2, -4, 2.3, 2.3, 4.4, 14, rgb(176, 140, 110), 5); f.cone('ribbed', 0, 13.6, -4, 2.6, .05, 1.6, 14, rgb(150, 154, 160)); }
  windpump(f) { const c = rgb(168, 172, 178); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) f.rod('steel', [a * 1.5, -1, -3 + b * 1.5], [a * .2, 11, -3 + b * .2], .06, c); for (let y = 2; y < 10; y += 2) { const r = 1.5 - y * .11; f.rod('steel', [-r, y, -3 + r], [r, y, -3 + r], .035, c); f.rod('steel', [r, y, -3 - r], [-r, y, -3 - r], .035, c); } for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283, b = a + .3, p = (t, r, z) => [Math.cos(t) * r, 11.2 + Math.sin(t) * r, -2.4 + z]; f.quad('thin', p(a, .5, 0), p(b, .5, .15), p(b, 2, .3), p(a, 2, 0), c); } f.quad('thin', [0, 11, -3.2], [0, 11, -5], [0, 12.2, -5], [0, 11.6, -3.2], rgb(190, 60, 44)); }

  alpine() {
    const { rnd, T } = this, grey = rgb(178, 196, 222), snow = rgb(236, 242, 250);
    this.cliffs(40, 14, 80, 2, grey, 1.2); this.cliffs(36, 80, 260, 4.6, grey, 1.4, ['cliff2', 'cliff1']); this.boulders(170, 3, 60, 1.3, grey); this.bushes(160, 3, 40, 1.5);
    for (let n = 0; n < 16; n++) { const f = this.spot(5, 60, 15, 13, 30); if (!f) continue; const w = 11 + rnd() * 2, d = 10, wood = rgb(158, 104, 68), h = 3; f.box('stucco', 0, -3, -6, w, h + 3, d, rgb(244, 240, 232), { uv: [11, 8.7, 0, -.1], top: null }); f.box('wood', 0, h, -6, w + .2, 3, d + .2, wood, { uv: [3, 3], top: null }); f.sub(0, 0, -6, Math.PI / 2).gable('tiles', 0, h + 2.9, 0, d + 1.2, 3.4, w + .2, rgb(120, 92, 78), { ends: 'wood', endColor: wood, over: 1.5 }); f.box('wood', 0, h, -.4, w + .2, .16, 1.6, wood, { uv: [2, 2] }); f.box('wood', 0, h + .85, .35, w + .2, .14, .1, wood, { uv: [2, 2] }); for (const x of [-3.4, 0, 3.4]) { f.quad('glass', [x - .7, h + .8, -.86], [x + .7, h + .8, -.86], [x + .7, h + 2.2, -.86], [x - .7, h + 2.2, -.86], rgb(50, 62, 74)); f.box('plain', x, h + .85, .45, 1.6, .35, .3, rgb(206, 52, 60)); } f.box('concrete', w * .3, h + 4.2, -7, 1.1, 2.6, 1.1, grey); }
    // cable car up the mountain
    const a = this.spot(20, 60, 12, 12, 80); if (a) { const g = this.kit.frame(0, 0, 0, 0), cx = BOARD.w * T.k / 2, cz = BOARD.h * T.k / 2, l = Math.hypot(a.x - cx, a.z - cz) || 1, ux = (a.x - cx) / l, uz = (a.z - cz) / l; let last = null; a.box('wood', 0, -2, -6, 11, 9, 10, rgb(150, 110, 80), { uv: [3, 3] }); a.gable('tiles', 0, 7, -6, 11, 3, 10, rgb(130, 60, 50), { over: 1 }); for (let n = 0; n < 6; n++) { const x = a.x + ux * n * 75, z = a.z + uz * n * 75, y = this.w.heightAt(x, z), top = y + (n ? 24 : 9); if (n) { g.rod('steel', [x, y - 3, z], [x, top, z], 1, rgb(140, 146, 152), 6, .5); g.rod('steel', [x - uz * 3.5, top, z + ux * 3.5], [x + uz * 3.5, top, z - ux * 3.5], .3); } const e = [-1, 1].map(q => [x + uz * 3.2 * q, top, z - ux * 3.2 * q]); if (last) e.forEach((p, q) => { let b = last[q]; for (let k = 1; k <= 6; k++) { const t = k / 6, m = last[q].map((v, r) => v + (p[r] - v) * t); m[1] -= 12 * t * (1 - t); g.rod('plain', b, m, .05, rgb(24, 24, 28), 3); if (k === 3 && (n + q) & 1) { const f = this.kit.frame(m[0], m[1], m[2], Math.atan2(-uz, ux)); f.rod('steel', [0, 0, 0], [0, -3, 0], .07); f.box('gloss', 0, -5.6, 0, 3.6, 2.7, 2.2, rgb(206, 44, 40)); f.box('glass', 0, -4.6, 0, 3.64, 1.1, 2.24, rgb(40, 52, 62)); } b = m; } }); last = e; } }
    this.rails(-1, 3, 0, T.N, rgb(150, 122, 98)); this.spectators(12);
  }

  quarry() {
    const { rnd, T } = this, c = rgb(196, 206, 214), yellow = rgb(236, 170, 30), dark = rgb(38, 38, 42);
    this.cliffs(44, 10, 60, 2.1, c, 1.3); this.cliffs(40, 60, 240, 4.2, c, 1.3, ['cliff2', 'cliff1']); this.boulders(320, 2.5, 60, 1.5, c); this.bushes(70, 6, 70, 1.4);
    for (let n = 0; n < 6; n++) { const f = this.spot(8, 40, 15, 12, 40); if (!f) continue; const y = 1.2; for (const z of [-3, -6.4]) f.box('plain', 0, 0, z, 5, 1.1, .8, dark); f.box('plain', -.3, y, -4.7, 4.6, 1.9, 3.2, yellow); f.box('glass', 1.4, y + .6, -3.7, 1.7, 2.2, 1.4, rgb(40, 50, 58)); f.box('plain', 1.4, y + 2.8, -3.7, 1.8, .12, 1.5, yellow); f.rod('plain', [2, y + 1, -5], [5.4, 6.4, -5], .38, yellow, 4, .3); f.rod('plain', [5.4, 6.4, -5], [7.8, 2.4, -5], .3, yellow, 4, .2); f.box('plain', 7.4, 1, -5, 1.3, 1.5, 1.5, dark); f.rod('steel', [2.6, y + 1, -4.6], [4, 5, -4.7], .12); }
    for (let n = 0; n < 5; n++) { const f = this.spot(10, 60, 40, 20, 40); if (!f) continue; f.cone('concrete', 13, -1, -10, 10, .4, 8, 18, rgb(206, 196, 178), 9); const b = [-17, 1, -10], t = [12, 9.6, -10]; for (const z of [-.8, .8]) { f.rod('steel', [b[0], b[1], b[2] + z], [t[0], t[1], t[2] + z], .14, yellow); f.rod('steel', [b[0], b[1] + 1.2, b[2] + z], [t[0], t[1] + 1.2, t[2] + z], .08, yellow); } f.quad('thin', [-17, 1.2, -9.3], [12, 9.8, -9.3], [12, 9.8, -10.7], [-17, 1.2, -10.7], dark); for (const q of [.4, .75]) { const x = -17 + 29 * q, y = 1 + 8.6 * q; for (const z of [-2, 2]) f.rod('steel', [x, -1, -10 + z], [x, y, -10 + z * .4], .12, yellow); } f.box('ribbed', -17, -1, -10, 5, 7, 6, rgb(176, 178, 176), { uv: [4, 40] }); }
    for (let n = 0; n < 4; n++) { const f = this.spot(6, 40, 14, 9, 30); if (f) { f.box('ribbed', 0, -1, -4.5, 12, 5, 7, rgb(196, 188, 170), { uv: [4, 40] }); f.gable('ribbed', 0, 4, -4.5, 12, 1.6, 7, rgb(130, 90, 70)); } } this.spectators(9);
  }

  tropic() {
    const { rnd, T } = this, pale = rgb(196, 206, 206), gaudy = [[238, 96, 84], [70, 178, 176], [246, 196, 80], [236, 236, 230], [120, 180, 220]];
    this.boulders(80, 4, 60, 1.4, pale); this.bushes(340, 3, 50, 1.9, [2, 2, 3, 6]);
    for (const s of [-1, 1]) this.walk(s, T.wall + 5.5, 15, (i, p) => { if (rnd() < .45 || this.w.probe(p[0], p[2]).d < T.wall + 4 || p[2] > this.sea || !this.clearOf(p[0], p[2], 1)) return; this.extraTrees.push({ x: p[0], z: p[2], s: .3 + rnd() * .6, v: rnd() * .78, r: rnd() * 6.28 }); });
    for (let n = 0; n < 26; n++) { const w = 8 + rnd() * 5, f = this.spot(5, 50, w + 2, 11, 30); if (!f) continue; if (rnd() < .5) { const c = rgb(...gaudy[rnd() * 5 | 0]); f.box('wood', 0, -1.5, -5, w, 5, 7, c, { uv: [3, 3], top: null }); f.gable('thatch', 0, 3.5, -5, w, 3.6, 7, WHITE, { ends: 'wood', endColor: c, over: 1.4 }); f.quad('glass', [-2.4, 1.2, -1.45], [-.8, 1.2, -1.45], [-.8, 2.6, -1.45], [-2.4, 2.6, -1.45], rgb(40, 60, 70)); f.box('wood', 1.2, 0, -1.44, 1.1, 2.3, .1, rgb(240, 236, 226), { uv: [1, 1] }); } else { for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283; f.rod('wood', [Math.cos(a) * 3, -1, -5 + Math.sin(a) * 3], [Math.cos(a) * 3, 2.8, -5 + Math.sin(a) * 3], .1, rgb(170, 130, 96)); } f.cone('thatch', 0, 2.6, -5, 4.4, .1, 2.8, 14, WHITE, 8); f.cone('wood', 0, 0, -5, 1.7, 1.7, 1.1, 10, rgb(200, 150, 104), 4); } }
    for (let n = 0; n < 60; n++) { const x = 20 + rnd() * (BOARD.w * T.k - 40), z = this.sea - 2 - rnd() * 20; if (this.w.probe(x, z).d < T.wall + 6) continue; const f = this.kit.frame(x, this.w.heightAt(x, z), z, rnd() * .6), c = rgb(...gaudy[rnd() * 5 | 0]); f.rod('steel', [0, -.3, 0], [0, 2.5, 0], .04, WHITE); f.cone('thin', 0, 2.1, 0, 1.6, .05, .7, 8, c); for (const q of [-1.1, 1.1]) f.box('wood', q, .25, .4, .65, .1, 1.9, WHITE, { uv: [1, 1] }); }
    for (let n = 0; n < 22; n++) this.boat(rnd() * BOARD.w * T.k, this.sea + 50 + rnd() * 220, rnd() * 6.28, 7 + rnd() * 9, WHITE, 1 + (rnd() < .75)); this.spectators(12);
  }

  fen() {
    const { rnd, T } = this, white = rgb(238, 236, 230);
    this.scatter(1500, 2.6, 36, (x, z) => { if (fbm(x / 26, z / 26) < .47) return; const h = 1.5 + rnd() * .9; this.plant(x, z, h * 1.35, h, 9, 1.15, -.2); }); this.bushes(260, 4, 60, 1.35); this.rails(-1, 3.2, 0, T.N, rgb(134, 120, 104)); this.rails(1, 3.2, T.N * .3 | 0, T.N * .8 | 0, rgb(134, 120, 104)); this.poles(1, 12, rgb(112, 98, 86));
    for (let n = 0; n < 3; n++) { const f = this.spot(16, 60, 14, 14, 60); if (!f) continue; const c = -7, b = n ? rgb(150, 96, 78) : white; f.cone('concrete', 0, -2, c, 5, 3.2, 15, 16, b, 8); f.cone('tiles', 0, 13, c, 3.6, .3, 3.2, 14, rgb(66, 66, 72), 5); f.quad('thin', [-.6, 0, c + 4.95], [.6, 0, c + 4.95], [.6, 2.2, c + 4.65], [-.6, 2.2, c + 4.65], rgb(56, 82, 70)); const hub = [0, 13.4, c + 4.4]; for (let k = 0; k < 4; k++) { const a = k * 1.5708 + .5 + n, d = [Math.cos(a), Math.sin(a)], p = (r, q) => [hub[0] + d[0] * r - d[1] * q, hub[1] + d[1] * r + d[0] * q, hub[2]]; f.rod('wood', hub, p(9.4, 0), .16, rgb(210, 204, 192)); f.quad('mesh', p(2, .1), p(9.2, .1), p(9.2, 1.9), p(2, 1.9), white, [0, 0, 12, 0, 12, 3, 0, 3]); f.quad('thin', p(2, .15), p(9, .15), p(9, .8), p(2, .8), rgb(232, 226, 210)); } f.rod('wood', [0, 13.4, c], hub, .25); }
    for (let n = 0; n < 9; n++) { const f = this.spot(7, 60, 13, 10, 30); if (f) this.cottage(f, 10 + rnd() * 2, 7, 1 + (rnd() < .4), rnd() < .5 ? white : rgb(196, 142, 116), rgb(116, 94, 88)); } this.spectators(9);
  }

  autumn() {
    const { rnd, T } = this, red = rgb(164, 58, 48), trim = rgb(240, 234, 224), hay = rgb(214, 178, 96);
    this.bushes(420, 3, 50, 1.7, [4, 3, 5, 4]); this.boulders(60, 3, 50, 1, rgb(214, 208, 200)); this.rails(-1, 3, 0, T.N, rgb(190, 178, 160)); this.rails(1, 3, 0, T.N * .55 | 0, rgb(190, 178, 160));
    for (let n = 0; n < 4; n++) { const f = this.spot(9, 60, 20, 16, 60); if (!f) continue; f.box('wood', 0, -2, -7, 17, 7.5, 12, red, { uv: [3, 3], top: null }); f.gable('tiles', 0, 5.5, -7, 17, 5.2, 12, rgb(96, 88, 88), { ends: 'wood', endColor: red, over: .8 }); f.box('wood', 0, 0, -.95, 4.6, 4.2, .12, trim, { uv: [3, 3] }); f.box('wood', 0, .2, -.88, 4.1, 3.8, .12, red, { uv: [3, 3] }); f.rod('plain', [-2, .3, -.78], [2, 3.9, -.78], .1, trim); f.rod('plain', [2, .3, -.78], [-2, 3.9, -.78], .1, trim); for (const x of [-6, 6]) { f.box('plain', x, 1.7, -.95, 1.7, 1.5, .1, trim); f.quad('glass', [x - .65, 1.9, -.88], [x + .65, 1.9, -.88], [x + .65, 3, -.88], [x - .65, 3, -.88], rgb(50, 58, 64)); } f.cone('ribbed', 11.5, -2, -9, 2.6, 2.6, 13, 16, rgb(188, 192, 198), 5); f.cone('ribbed', 11.5, 11, -9, 2.7, .1, 2, 16, rgb(200, 204, 210)); }
    for (let n = 0; n < 12; n++) { const f = this.spot(7, 60, 13, 10, 30); if (f) this.cottage(f, 10, 7.4, 1 + (rnd() < .6), rgb(...[[238, 232, 220], [150, 164, 170], [214, 190, 150], [172, 96, 76]][rnd() * 4 | 0]), rgb(104, 92, 92), { key: 'stucco' }); }
    this.scatter(110, 6, 40, (x, z) => { const y = this.w.heightAt(x, z), a = rnd() * 3, f = this.kit.frame(x, y, z, a), n = 12; for (let k = 0; k < n; k++) { const p = (t, s) => [s * .65, .7 + Math.sin(t) * .75, Math.cos(t) * .75], q = k / n * 6.283, r = (k + 1) / n * 6.283; f.quad('thatch', p(q, 1), p(q, -1), p(r, -1), p(r, 1), hay); for (const e of [-1, 1]) f.quad('thatch', p(q, e), p(r, e), [e * .65, .7, 0], [e * .65, .7, 0], hay); } }); this.spectators(12);
  }

  salt() {
    const { rnd, T } = this, c = rgb(216, 196, 186), white = rgb(240, 238, 234);
    this.boulders(60, 5, 80, 1.2, c); this.scatter(170, 4, 80, (x, z) => { const k = .8 + rnd(); this.plant(x, z, k * 1.3, k, 4, 1.7); }); this.poles(1, 14, rgb(130, 110, 100)); this.S.trees = [];
    for (let n = 0; n < 5; n++) { const f = this.spot(14, 60, 30, 24, 60); if (!f) continue; const m = 16, R = 12, D = 22; for (let k = 0; k < m; k++) { const p = (q, z) => { const a = Math.PI * q / m; return [Math.cos(a) * R, Math.sin(a) * 8.5 - .4, z]; }; f.quad('ribbed', p(k, -1), p(k, -D), p(k + 1, -D), p(k + 1, -1), rgb(196, 198, 200), [0, 0, 6, 0, 6, .1, 0, .1]); for (const z of [-1.4, -D + .1]) f.quad('plain', ...(z > -5 ? [p(k, z), p(k + 1, z), [0, 0, z], [0, 0, z]] : [p(k + 1, z), p(k, z), [0, 0, z], [0, 0, z]]), rgb(176, 182, 188)); } f.quad('ribbed', [-7, -.4, -1.3], [7, -.4, -1.3], [7, 5.6, -1.3], [-7, 5.6, -1.3], rgb(208, 88, 54), [0, 0, 3, 0, 3, 1, 0, 1]); }
    for (let n = 0; n < 26; n++) { const f = this.spot(5, 30, 10, 5, 20); if (!f) continue; if (rnd() < .5) { const k = rgb(...[[240, 238, 232], [226, 212, 186], [178, 206, 214]][rnd() * 3 | 0]); f.box('gloss', 0, .5, -2.4, 6.6, 2.4, 2.4, k); f.box('plain', 0, 1.3, -2.4, 6.64, .35, 2.44, rgb(...[[206, 84, 50], [60, 120, 140], [220, 160, 60]][rnd() * 3 | 0])); f.box('glass', -1.4, 1.75, -1.18, 1.6, .7, .06, rgb(40, 50, 60)); f.box('plain', 1.6, .6, -1.18, .75, 1.9, .06, white); for (const z of [-3.4, -1.4]) f.box('plain', .3, 0, z, .8, .6, .25, rgb(30, 30, 32)); } else this.tent(f, 0, -2.5, 5, 4, rgb(...[[236, 236, 232], [222, 80, 50], [250, 200, 90]][rnd() * 3 | 0])); }
    for (let n = 0; n < 30; n++) { const i = (n * T.N / 30 | 0) + 3, s = n & 1 ? 1 : -1, p = this.ground(i, s * (T.wall + 2.5)); if (this.w.probe(p[0], p[2]).d < T.wall + 1.5 || !this.clearOf(p[0], p[2], 1)) continue; const f = this.kit.frame(...p, .4), k = rgb(...[[226, 64, 40], [250, 196, 60], [240, 240, 236]][n % 3]); f.rod('steel', [0, -.5, 0], [0, 6, 0], .05); f.quad('thin', [0, 4.4, 0], [1.1, 4.3, .2], [1.1, 5.8, .2], [0, 5.9, 0], k); f.quad('thin', [1.1, 4.3, .2], [2.2, 4.45, -.05], [2.2, 5.75, -.05], [1.1, 5.8, .2], k); } this.spectators(9);
  }

  park() {
    const { rnd, T } = this, white = rgb(244, 242, 236), stone = rgb(226, 210, 176);
    this.bushes(480, 3, 60, 1.75, [2, 2, 3, 6]); this.rails(-1, 3, 0, T.N, white, 'plain'); this.rails(1, 3, 0, T.N, white, 'plain');
    let f = this.spot(24, 60, 46, 22, 120); if (f) { for (const [x, w, d, h] of [[0, 20, 16, 11.6], [-16, 13, 13, 8.7], [16, 13, 13, 8.7]]) { f.box('stucco', x, -3, -11, w, h + 3, d, stone, { uv: [12, 8.7, 0, -.345], top: 'plain', topColor: rgb(120, 120, 124) }); f.box('plain', x, h, -11, w + .7, .5, d + .7, white); f.gable('tiles', x, h + .5, -11, w - 1, 2.6, d - 1, rgb(104, 106, 116), { ends: 'plain', endColor: stone, over: .2 }); } for (const x of [-4.5, -1.5, 1.5, 4.5]) f.cone('plain', x, 0, -1.4, .55, .45, 8.4, 10, white); f.box('plain', 0, 8.4, -2, 11, .7, 3, white); f.sub(0, 9.1, -2, Math.PI / 2).gable('plain', 0, 0, 0, 3, 2, 10.6, white, { over: .1 }); }
    for (let n = 0; n < 7; n++) { f = this.spot(5, 34, 24, 9, 40); if (f) for (let k = -1; k <= 1; k++) this.tent(f, k * 7.4, -4.5, 6.6, 6.6, k ? white : rgb(...[[206, 50, 46], [40, 90, 160], [244, 196, 60]][n % 3])); }
    for (let n = 0; n < 11; n++) { f = this.spot(8, 70, 13, 10, 30); if (f) this.cottage(f, 10 + rnd() * 2, 7.4, 1 + (rnd() < .6), rgb(...[[240, 232, 214], [186, 112, 88], [226, 214, 190]][rnd() * 3 | 0]), rgb(150, 92, 76)); } this.spectators(16);
  }
}
