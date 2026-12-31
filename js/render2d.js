// Eras 1 to 5: everything drawn on a flat canvas, the way it was done at the time.
import { BOARD } from './tracks.js';
import { THEMES, makeProbe, placeScenery, fbm, noise, seeded } from './scenery.js';
import { carSheets, canvas, glyph, PICKUP_ART, PICKUP_COLOR, hex } from './sprites.js';

const rgb = c => `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`;
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => v / 16 - .5);

class Flat {
  constructor(screen, race, fx) {
    this.screen = screen; this.out = screen.getContext('2d', { alpha: false }); this.race = race; this.T = race.T; this.era = race.era; this.fx = fx;
    this.theme = THEMES[race.T.def.theme]; this.probe = makeProbe(race.T); this.time = 0;
  }
  // Copies the small period-correct picture to the real screen with hard pixel edges.
  present(buf, glow = 0) {
    const { width: W, height: H } = this.screen, o = this.out, s = Math.min(W / buf.width, H / buf.height), w = Math.round(buf.width * s), h = Math.round(buf.height * s), x = (W - w) >> 1, y = (H - h) >> 1;
    o.fillStyle = this.back ?? '#000'; o.fillRect(0, 0, W, H); o.imageSmoothingEnabled = false; o.drawImage(buf, x, y, w, h);
    if (glow) { o.imageSmoothingEnabled = true; o.globalCompositeOperation = 'lighter'; o.globalAlpha = glow; const q = this.soft ??= canvas(buf.width / 3 | 0, buf.height / 3 | 0), g = q.getContext('2d'); g.globalCompositeOperation = 'copy'; g.drawImage(buf, 0, 0, q.width, q.height); o.drawImage(q, x, y, w, h); o.globalAlpha = 1; o.globalCompositeOperation = 'source-over'; }
  }
  dispose() {}
}

// ───────────────────────── Eras 1, 2, 3: the whole circuit on one screen
export class BoardRenderer extends Flat {
  async init() {
    this.q = [0, .75, .6667, 1][this.era.id];
    this.arts = this.era.id === 1 ? null : await carSheets(this.era.id === 3 ? 'tilt' : 'top', this.race.cars.map(c => c.driver), this.era.id === 2 ? 3 : 0);
    if (this.era.id === 1) this.mono = this.race.cars.map((c, i) => this.monoCar(c.isPlayer ? 0 : 1 + i % 7));
    this.picks = Object.fromEntries(Object.entries(PICKUP_ART).map(([k, r]) => [k, glyph(r, this.era.id === 1 ? { '#': '#000', $: '#fff' } : { '#': PICKUP_COLOR[k], $: '#fff' })]));
    this.resize();
  }
  resize() {
    const tall = this.screen.height > this.screen.width * 1.05;
    if (this.tall === tall && this.buf) return;
    this.tall = tall; const w = Math.round((tall ? BOARD.h : BOARD.w) * this.q), h = Math.round((tall ? BOARD.w : BOARD.h) * this.q);
    this.buf = canvas(w, h); this.g = this.buf.getContext('2d'); this.soft = null; this.g.imageSmoothingEnabled = false;
    this.ground = canvas(w, h); this['bake' + this.era.id](w, h, this.ground.getContext('2d'));
  }
  // World metres to small-screen pixels. On a phone held upright the board is turned a quarter turn.
  px(x, z, y = 0) { const u = x / this.T.k, v = z / this.T.k, q = this.q, lift = this.era.id === 3 ? y / this.T.k * q * .85 : 0; return this.tall ? [v * q, (BOARD.w - u) * q - lift] : [u * q, v * q - lift]; }
  world(sx, sy) { const q = this.q; return this.tall ? [(BOARD.w - sy / q) * this.T.k, sx / q * this.T.k] : [sx / q * this.T.k, sy / q * this.T.k]; }
  turn(h) { return this.tall ? h - Math.PI / 2 : h; }

  monoCar(style) {
    const rows = [['.##..##.', '########', '########', '########', '########', '.##..##.'], ['.##..##.', '#..##..#', '#......#', '#......#', '#..##..#', '.##..##.'], ['.##..##.', '########', '#......#', '#......#', '########', '.##..##.'], ['.##..##.', '...##...', '########', '########', '...##...', '.##..##.'], ['.##..##.', '#.#.#.#.', '.#.#.#.#', '#.#.#.#.', '.#.#.#.#', '.##..##.'], ['.##..##.', '####...#', '####...#', '####...#', '####...#', '.##..##.'], ['.##..##.', '#...####', '#...####', '#...####', '#...####', '.##..##.'], ['.##..##.', '##.##.##', '##.##.##', '##.##.##', '##.##.##', '.##..##.']][style];
    const src = glyph(rows, { '#': '#fff' }), out = [];
    for (let i = 0; i < 32; i++) { const c = canvas(14, 14), g = c.getContext('2d'), a = i / 32 * 6.28319, s = src.getContext('2d').getImageData(0, 0, 8, 6).data; g.fillStyle = '#fff'; for (let y = 0; y < 14; y++) for (let x = 0; x < 14; x++) { const dx = x - 6.5, dy = y - 6.5, fx = Math.floor((dx * Math.cos(a) + dy * Math.sin(a)) / 1.3 + 4), fy = Math.floor((-dx * Math.sin(a) + dy * Math.cos(a)) / 1.3 + 3); if (fx >= 0 && fy >= 0 && fx < 8 && fy < 6 && s[(fy * 8 + fx) * 4 + 3]) g.fillRect(x, y, 1, 1); } out.push(c); }
    return out;
  }

  bake1(w, h, g) {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; const T = this.T;
    for (const side of [-1, 1]) { let last = null; for (let i = 0; i < T.N; i++) { const [x, y] = this.px(...T.point(i, side * (T.W + .5))); if (last && Math.hypot(x - last[0], y - last[1]) < 6.5) continue; last = [x, y]; g.fillRect(Math.round(x) - 1, Math.round(y) - 1, 2, 2); } }
    for (let l = -T.W; l <= T.W; l += 1.7) for (const o of [0, 1]) { const [x, y] = this.px(...T.point(o * 2, l + o * .85)); g.fillRect(Math.round(x), Math.round(y), 1, 1); }
  }

  bake2(w, h, g) {
    const D = g.createImageData(w, h), T = this.T, th = this.theme, step = v => Math.round(v / 51) * 51, flat = c => c.map(step);
    const G = flat(th.ground), G2 = flat(th.ground2.map(v => v * .8)), R = [85, 85, 85], K = th.kerb.map(flat), W = [255, 255, 255], Y = [255, 204, 0];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const [wx, wz] = this.world(x + .5, y + .5), p = this.probe(wx, wz), a = p.d; let c = G;
      if (a < T.W - .6) { c = R; if (p.i < 3) c = ((x >> 1) + (y >> 1)) & 1 ? W : [0, 0, 0]; else if (Math.abs(p.lat) < .3 && (p.i >> 2) % 3 === 0) c = Y; }
      else if (a < T.W + .75) c = K[(p.i >> 1) & 1]; else if (a < T.W + 1.5) c = [0, 0, 0];
      else { const tx = x >> 3, ty = y >> 3; if (noise(tx * .4, ty * .4) > .58 && (x + y) % 4 === 0 && (x % 8 < 5)) c = G2; }
      const o = (y * w + x) * 4; D.data[o] = c[0]; D.data[o + 1] = c[1]; D.data[o + 2] = c[2]; D.data[o + 3] = 255;
    }
    g.putImageData(D, 0, 0);
    const lush = flat(th.tree.map(v => v * 1.3 + (v === Math.max(...th.tree) ? 45 : 0))), leaf = rgb(lush), dark = rgb(lush.map(v => Math.max(0, v - 51))), trunk = '#663300';
    const tree = glyph(['..aaaa..', '.aabbaa.', 'aabaabaa', 'aaaabaaa', '.abaaba.', '..aaaa..', '...tt...', '...tt...'], { a: leaf, b: dark, t: trunk });
    const rock = glyph(['..aaa...', '.abbaaa.', 'aabbbaaa', 'accccccc'], { a: '#cc9966', b: '#ffcc99', c: '#663333' });
    const house = glyph(['..rrrrrrrr..', '.rrrrrrrrrr.', 'rrrrrrrrrrrr', '.wwwwwwwwww.', '.wbbwwwwbbw.', '.wbbwddwbbw.', '.wwwwddwwww.'], { r: '#cc3333', w: '#ffcc99', b: '#3366ff', d: '#663300' });
    const s = placeScenery(T, th, this.probe, { trees: 90, clear: T.W + 4.2, margin: 0, seed: '8' });
    const put = (list, art) => list.map(o => ({ art, p: this.px(o.x, o.z) }));
    [...put(s.trees, tree), ...put(s.rocks.slice(0, 14), rock), ...put(s.buildings.slice(0, 10), house)].sort((a, b) => a.p[1] - b.p[1]).forEach(o => { const x = Math.round(o.p[0] - o.art.width / 2), y = Math.round(o.p[1] - o.art.height / 2); if (x > 1 && y > 1 && x + o.art.width < w - 1 && y + o.art.height < h - 1) g.drawImage(o.art, x, y); });
  }

  bake3(w, h, g) {
    const T = this.T, th = this.theme, D = g.createImageData(w, h), H = new Float32Array(w * h), P = new Array(w * h), up = 1 / T.k * this.q * .85;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const [wx, wz] = this.world(x + .5, y + .5), p = P[y * w + x] = this.probe(wx, wz), out = Math.max(0, p.d - T.W - .3);
      const lip = Math.min(1, out / 1.6) * 1.5, bank = Math.min(1, out / 14) * 2.6 * (.5 + noise(x / 26, y / 26));
      H[y * w + x] = T.y[p.i] * Math.max(.25, 1 - out / 16) + lip + bank;
    }
    for (let n = 0; n < 5; n++) for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const o = y * w + x; if (P[o].d > T.W + 1.6) H[o] = (H[o] * 2 + H[o - 1] + H[o + 1] + H[o - w] + H[o + w]) / 6; }
    const dirt = mix([158, 108, 64], th.ground2, .22), rut = mix(dirt, [70, 44, 26], .45), wet = T.def.wet;
    for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
      const o = y * w + x, p = P[o], here = H[o], slopeX = here - H[o - (x ? 1 : 0)], slopeY = here - H[o - (y ? w : 0)];
      let c, light = 1 + (-slopeX * 1.1 - slopeY * 1.5) * .62;
      const grit = noise(x * .9, y * .9) * .18 + noise(x / 7, y / 7) * .16 - .17;
      if (p.d < T.W) {
        const l = p.lat - T.line.off[p.i]; c = Math.abs(Math.abs(l) - 1.1) < .45 && noise(p.i / 5, 3) > .25 ? rut : dirt; light += grit;
        if (wet && noise(x / 9, y / 9) > .72) { c = [96, 116, 136]; light = 1.05; }
        if (p.i < 3) { c = ((p.i + Math.floor(p.lat / 1.1 + 40)) & 1) ? [236, 236, 228] : [40, 38, 38]; }
      } else if (p.d < T.W + .9) { c = th.kerb[(p.i >> 2) & 1]; light = 1.05; }
      else { c = mix(th.ground, th.ground2, noise(x / 18, y / 18)); light += grit * 1.3; }
      light = Math.max(.35, Math.min(1.55, light));
      const top = Math.max(0, Math.round(y - here * up)), d = BAYER[(y & 3) * 4 + (x & 3)] * 14;
      for (let yy = top; yy <= Math.min(h - 1, y + 1); yy++) { const q = (yy * w + x) * 4, face = yy > top + 1 ? .6 : 1; for (let k = 0; k < 3; k++) D.data[q + k] = Math.round((c[k] * light * face + d) / 12) * 12; D.data[q + 3] = 255; }
    }
    g.putImageData(D, 0, 0);
    const rnd = seeded(T.def.id), crowd = ['#e8483c', '#f4f0e0', '#3c78d8', '#f0c43c', '#3c9c50', '#e0a080'];
    const [sx, sy] = this.px(...T.point(0, 0)), items = [];
    const s = placeScenery(T, th, this.probe, { trees: 80, clear: T.W + 4.6, margin: 0, seed: '16' });
    const leaf = th.tree, blob = (x, y, r) => { for (let yy = -r * 1.5; yy <= r; yy++) for (let xx = -r; xx <= r; xx++) { const cone = th.trees[0] === 4 ? (yy + r * 1.5) / (r * 2.5) * r : Math.sqrt(Math.max(0, r * r - (yy + .3 * r) ** 2 * .75)); if (Math.abs(xx) > cone) continue; const l = .62 + (-xx - yy) / r * .24 + rnd() * .3; g.fillStyle = rgb(leaf.map(v => Math.min(255, Math.round(v * l * 1.35 / 14) * 14))); g.fillRect(Math.round(x + xx), Math.round(y + yy), 1, 1); } };
    for (const t of s.trees) items.push([...this.px(t.x, t.z), 't', 4 + t.s * 3]); for (const t of s.rocks.slice(0, 16)) items.push([...this.px(t.x, t.z), 'r', 3 + t.s * 4]);
    items.sort((a, b) => a[1] - b[1]).forEach(([x, y, k, r]) => { if (y < 12 || y > h - 6 || x < 8 || x > w - 8) return; g.fillStyle = 'rgba(20,14,10,.45)'; g.beginPath(); g.ellipse(x + r * .7, y + r * .7, r * 1.1, r * .5, 0, 0, 7); g.fill(); if (k === 't') { g.fillStyle = '#4a3220'; g.fillRect(x - 1 | 0, y | 0, 2, 5); blob(x, y - 3, r | 0); } else for (let yy = 0; yy < r; yy++) for (let xx = -yy - 1; xx <= yy + 1; xx++) { const l = .8 + (-xx) / r * .3 + rnd() * .2; g.fillStyle = rgb(mix(th.ground2, [150, 140, 130], .5).map(v => Math.min(255, v * l))); g.fillRect(x + xx | 0, y + yy - r | 0, 1, 1); } });
    // Grandstand full of spectators beside the start line
    const place = this.tall ? [Math.min(w - 15, sx + 24), sy - 55, 12, 110] : [sx - 70, h - 13, 140, 12];
    const [X, Y, WW, HH] = place.map(Math.round); g.fillStyle = '#3a3436'; g.fillRect(X - 1, Y - 1, WW + 2, HH + 2); for (let y = 0; y < HH; y += 3) for (let x = 0; x < WW; x += 3) { g.fillStyle = crowd[rnd() * 6 | 0]; g.fillRect(X + x, Y + y, 2, 2); g.fillStyle = '#e8b890'; g.fillRect(X + x, Y + y - 1, 2, 1); }
  }

  render(dt) {
    this.time += dt; const g = this.g, id = this.era.id, R = this.race, blink = (this.time * 5 | 0) & 1;
    g.globalAlpha = 1; g.drawImage(this.ground, 0, 0);
    for (const p of R.pickups) if (p.wait <= 0) { const [x, y] = this.px(p.x, p.z, p.y); if (id === 1) { g.strokeStyle = '#fff'; g.strokeRect(Math.round(x) - 4.5, Math.round(y) - 4.5, 9, 9); } g.drawImage(this.picks[p.kind], Math.round(x) - 3, Math.round(y) - 3 - (id === 3 ? blink : 0)); }
    const order = [...R.cars].sort((a, b) => this.px(a.x, a.z)[1] - this.px(b.x, b.z)[1]);
    for (const c of order) {
      const [x, y] = this.px(c.x, c.z, c.y), [gx, gy] = this.px(c.x, c.z, R.T.heightAt(c.x, c.z, c.idx)), a = this.turn(c.h);
      if (c.wreck > 0 && blink) continue;
      if (id === 1) { const f = ((Math.round(a / 6.28319 * 32) % 32) + 32) % 32; g.drawImage(this.mono[c.id][f], Math.round(x) - 7, Math.round(y) - 7); }
      else {
        const s = id === 3 ? 1 : .64, off = c.air ? 2 : 1;
        g.fillStyle = 'rgba(0,0,0,.42)'; g.beginPath(); g.ellipse(gx + off, gy + 2 + off, id === 3 ? 8 : 5, id === 3 ? 5 : 3.4, a, 0, 7); g.fill();
        this.arts[c.id].draw(g, a, x, y - (id === 3 ? 2 : 0), s);
      }
      if (c.isPlayer && (R.clock < 1.5 ? blink : id > 1 && c.place && R.clock < 6)) { g.fillStyle = '#fff'; const m = Math.round(x), n = Math.round(y) - 15; g.fillRect(m - 3, n, 7, 2); g.fillRect(m - 2, n + 2, 5, 1); g.fillRect(m - 1, n + 3, 3, 1); g.fillRect(m, n + 4, 1, 2); }
    }
    for (const s of R.shots) { const [x, y] = this.px(s.x, s.z, s.y - .5); g.fillStyle = id === 1 ? '#fff' : s.type === 'mine' ? (blink ? '#f33' : '#222') : '#fff'; if (s.type === 'mine') { g.fillRect(x - 2 | 0, y - 2 | 0, 4, 4); g.fillStyle = id === 1 ? '#000' : '#fc0'; g.fillRect(x - 1 | 0, y - 1 | 0, 2, 2); } else g.fillRect(x - 1 | 0, y - 1 | 0, 3, 3); }
    const col = { fire: ['#fff', '#ffcc33', '#ff6622', '#992211'], nitro: ['#fff', '#66ccff', '#3366ff'], spark: ['#fff', '#ffcc00'], smoke: ['#cccccc', '#999999', '#666666'], dust: ['#c89a68', '#a87848'], tyre: ['#cccccc'], trail: ['#fff', '#999999'] };
    for (const p of this.fx.parts) {
      const [x, y] = this.px(p.x, p.z, p.y * (id === 3 ? 1 : 0)), f = 1 - p.life / p.max; let r = p.size * .8;
      if (id === 1) { if (p.kind !== 'fire' && p.kind !== 'spark') continue; g.fillStyle = '#fff'; g.fillRect(x | 0, y | 0, 1, 1); continue; }
      const pal = col[p.kind] ?? col.smoke; g.fillStyle = pal[Math.min(pal.length - 1, f * pal.length | 0)]; r = Math.max(1, Math.round(r * (id === 3 ? 1.5 : 1) * (p.kind === 'fire' ? 1 - f * .5 : .6 + f))); if (id === 2) { if ((p.seed * 10 | 0) % 2) g.fillRect(x | 0, y | 0, Math.min(2, r), Math.min(2, r)); } else g.fillRect(x - r / 2 | 0, y - r / 2 | 0, r, r);
    }
    this.present(this.buf, id === 1 ? .55 : id === 2 ? .12 : 0);
  }
}

// ───────────────────────── Paints one big picture of the whole circuit from above (eras 4 and 5)
function paintWorld(T, th, probe, ppm, margin, style) {
  const mw = margin, W = Math.round((BOARD.w * T.k + 2 * mw) * ppm), H = Math.round((BOARD.h * T.k + 2 * mw) * ppm), c = canvas(W, H), g = c.getContext('2d'), D = g.createImageData(W, H), px = D.data;
  const lv = style === 5 ? 12 : 14, wet = T.def.wet, W0 = T.W;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const wx = (x + .5) / ppm - mw, wz = (y + .5) / ppm - mw, p = probe(wx, wz), a = p.d, s = p.i * T.ds; let c, l = 1;
    const grit = style === 5 ? .5 + (noise(x * .8, y * .8) - .5) * .35 : noise(x * .8, y * .8);
    if (a < W0) {
      c = th.road; l = .94 + grit * .14; const line = Math.abs(p.lat - T.line.off[p.i]); if (line < 2.4) l -= .13 * (1 - line / 2.4);
      if (Math.abs(p.lat) < .22 && s % 9 < 4.5) c = [232, 226, 190]; if (a > W0 - .75 && a < W0 - .35) c = [238, 238, 232];
      if (s < 3.2) { c = (Math.floor(p.lat / 1.6 + 50) + Math.floor(s / 1.6)) & 1 ? [240, 240, 240] : [24, 24, 26]; l = 1; }
      if (wet && fbm(wx / 11, wz / 11) > .6) { c = mix(th.horizon, th.road, .35); l = .8 + grit * .06; }
    } else if (a < W0 + 1.15 && Math.abs(T.curv[p.i]) * T.k > .012) { c = th.kerb[Math.floor(s / 2.6) & 1]; l = .95 + grit * .08; }
    else if (a > T.wall && a < T.wall + 1.1) { c = Math.floor(s / 7) & 1 ? th.wall : mix(th.wall, th.kerb[0], .55); l = a < T.wall + .5 ? 1.15 : .7; }
    else if (a >= T.wall + 1.1 && a < T.wall + 2.3) { c = th.ground; l = .52; }
    else { const n = fbm(wx / 22, wz / 22), v = Math.max(0, 1 - (a - W0) / 5) * .6; c = mix(mix(th.ground, th.ground2, n > .5 ? 1 : 0), th.verge, a < T.wall ? v : 0); l = .86 + grit * .24 + (n - .5) * .3; if (a < T.wall && noise(wx * 1.3, wz * 1.3) > .8) l *= .86; }
    const d = BAYER[(y & 3) * 4 + (x & 3)] * lv, o = (y * W + x) * 4;
    px[o] = Math.round((c[0] * l + d) / lv) * lv; px[o + 1] = Math.round((c[1] * l + d) / lv) * lv; px[o + 2] = Math.round((c[2] * l + d) / lv) * lv; px[o + 3] = 255;
  }
  g.putImageData(D, 0, 0); return c;
}

const PART_COLOR = { fire: ['#fff6c8', '#ffd040', '#ff7820', '#b83018'], nitro: ['#ffffff', '#8ce0ff', '#3c78ff'], spark: ['#ffffff', '#ffd850'], smoke: ['#c8c8c8', '#989898', '#686868'], dust: ['#d8b484', '#b08c60'], tyre: ['#e0e0e0', '#b0b0b0'], trail: ['#ffffff', '#c0c0c0', '#888888'], spray: ['#e0f0ff'] };

// ───────────────────────── Era 4: scrolling overhead view
export class ScrollRenderer extends Flat {
  async init() {
    this.ppm = 3.5; this.m = 40; const T = this.T, th = this.theme;
    this.arts = await carSheets('top', this.race.cars.map(c => c.driver));
    this.map = paintWorld(T, th, this.probe, this.ppm, this.m, 4); this.mg = this.map.getContext('2d'); this.decorate();
    this.picks = Object.fromEntries(Object.entries(PICKUP_ART).map(([k, r]) => [k, glyph(r, { '#': PICKUP_COLOR[k], $: '#fff' }, 2)])); this.resize(); this.cam = null;
  }
  at(x, z) { return [(x + this.m) * this.ppm, (z + this.m) * this.ppm]; }
  decorate() {
    const g = this.mg, th = this.theme, s = placeScenery(this.T, th, this.probe, { trees: 260, clear: this.T.wall + 6, margin: 36, seed: '91' }), rnd = seeded(this.T.def.id + 'd');
    const blob = (x, y, r, col) => { for (let yy = -r; yy <= r; yy++) for (let xx = -r; xx <= r; xx++) { const d = Math.hypot(xx, yy) / r, e = 1 - .16 * Math.sin(Math.atan2(yy, xx) * 7 + x); if (d > e) continue; const l = 1.02 - (xx + yy) / r * .34 - d * .12 + (rnd() - .5) * .34; g.fillStyle = rgb(col.map(v => Math.min(255, Math.round(v * l / 14) * 14 + 6))); g.fillRect(x + xx | 0, y + yy | 0, 1, 1); } };
    for (const r of s.rocks) { const [x, y] = this.at(r.x, r.z); g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(x + 5, y + 5, 9 * r.s, 7 * r.s, 0, 0, 7); g.fill(); blob(x, y, 8 * r.s | 0, mix(th.ground2, [140, 130, 122], .5)); }
    for (const b of s.buildings) { const [x, y] = this.at(b.x, b.z), w = 26 + b.v * 34, h = 24 + b.s * 20, c = mix([200, 190, 176], th.kerb[0], b.v * .5); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x + 7, y + 7, w, h); g.fillStyle = rgb(c); g.fillRect(x, y, w, h); g.fillStyle = rgb(c.map(v => v * .78)); g.fillRect(x + w / 2, y, w / 2, h); g.fillStyle = rgb(c.map(v => v * .55)); g.fillRect(x, y + h - 2, w, 2); g.fillRect(x + w / 2 - 1, y, 2, h); }
    for (const t of s.trees) { const [x, y] = this.at(t.x, t.z), r = 9 + t.s * 7 | 0; g.fillStyle = 'rgba(0,0,0,.34)'; g.beginPath(); g.ellipse(x + r * .55, y + r * .55, r, r * .9, 0, 0, 7); g.fill(); blob(x, y, r, th.tree.map(v => v * (1 + (t.v - .5) * .3) * 1.2)); }
    // Tyre stacks on the outside of tight corners, grandstand on the straight
    const T = this.T; for (let i = 0; i < T.N; i += 2) if (Math.abs(T.curv[i]) * T.k > .03) { const [x, y] = this.at(...T.point(i, -Math.sign(T.curv[i]) * (T.wall - .6))); g.fillStyle = '#1c1c20'; g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); g.fillStyle = (i >> 1) & 1 ? '#e8e8e8' : '#d03030'; g.fillRect(x - 1, y - 1, 2, 2); }
    const [ax, ay] = this.at(...T.point(T.N - 10, -(T.wall + 9))), crowd = ['#e8483c', '#f4f0e0', '#3c78d8', '#f0c43c', '#3c9c50']; g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(ax - 60 + 5, ay - 14 + 5, 130, 30); g.fillStyle = '#8a8a96'; g.fillRect(ax - 60, ay - 14, 130, 30); for (let y = 0; y < 7; y++) for (let x = 0; x < 42; x++) { g.fillStyle = crowd[rnd() * 5 | 0]; g.fillRect(ax - 58 + x * 3, ay - 12 + y * 4, 2, 2); }
  }
  resize() { const a = this.screen.width / this.screen.height, h = a >= 1 ? 236 : Math.min(460, Math.round(250 / a)), w = a >= 1 ? Math.round(h * a) : 250; this.buf = canvas(w, h); this.g = this.buf.getContext('2d'); this.g.imageSmoothingEnabled = false; }
  render(dt) {
    this.time += dt; const g = this.g, R = this.race, P = R.player, { width: w, height: h } = this.buf, blink = (this.time * 8 | 0) & 1;
    const goal = [P.x + P.vx * .62, P.z + P.vz * .62]; if (!this.cam) this.cam = goal; const e = Math.min(1, dt * 4); this.cam = [this.cam[0] + (goal[0] - this.cam[0]) * e, this.cam[1] + (goal[1] - this.cam[1]) * e];
    const [cx, cy] = this.at(...this.cam), sh = this.fx.shake * 5, ox = Math.round(Math.max(0, Math.min(this.map.width - w, cx - w / 2)) + (Math.random() - .5) * sh), oy = Math.round(Math.max(0, Math.min(this.map.height - h, cy - h / 2)) + (Math.random() - .5) * sh);
    for (const c of R.cars) if (Math.abs(c.slip) > 3 && !c.air && R.clock > 0) { this.mg.fillStyle = 'rgba(16,16,20,.22)'; for (const s of [-1, 1]) { const [x, y] = this.at(c.x - Math.cos(c.h) * 1.5 - Math.sin(c.h) * s * .9, c.z - Math.sin(c.h) * 1.5 + Math.cos(c.h) * s * .9); this.mg.fillRect(x, y, 2, 2); } }
    g.drawImage(this.map, -ox, -oy);
    const on = (x, z) => { const [a, b] = this.at(x, z); return [a - ox, b - oy]; };
    for (const p of R.pickups) if (p.wait <= 0) { const [x, y] = on(p.x, p.z); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x - 4, y - 2, 12, 10); g.drawImage(this.picks[p.kind], Math.round(x - 6), Math.round(y - 6 - blink)); }
    for (const c of R.cars) { const [x, y] = on(c.x, c.z), lift = c.air ? 6 : 2; if (c.wreck > 0 && blink) continue; g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.ellipse(x + lift, y + lift, 9, 5, c.h, 0, 7); g.fill(); this.arts[c.id].draw(g, c.h, x, y, c.air ? 1.12 : 1); if (c.hitFlash > 0 && blink) { g.globalCompositeOperation = 'lighter'; g.fillStyle = '#803020'; g.fillRect(x - 6, y - 6, 12, 12); g.globalCompositeOperation = 'source-over'; } }
    for (const s of R.shots) { const [x, y] = on(s.x, s.z); if (s.type === 'mine') { g.fillStyle = '#202024'; g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); g.fillStyle = blink ? '#ff3030' : '#ffd040'; g.fillRect(x - 1, y - 1, 3, 3); } else { g.save(); g.translate(x, y); g.rotate(s.h); g.fillStyle = s.type === 'seeker' ? '#50e0ff' : '#f4f4f4'; g.fillRect(-4, -1, 8, 3); g.fillStyle = '#e03020'; g.fillRect(3, -1, 2, 3); g.fillStyle = '#ffb020'; g.fillRect(-7, -1, 3, 3); g.restore(); } }
    for (const p of this.fx.parts) { const [x, y] = on(p.x, p.z), f = 1 - p.life / p.max, pal = PART_COLOR[p.kind], r = Math.max(1, p.size * 2.6 * (p.kind === 'fire' ? 1 - f * .5 : p.kind === 'spark' ? 1 : .5 + f)); g.fillStyle = pal[Math.min(pal.length - 1, f * pal.length | 0)]; if (/smoke|dust|tyre|trail/.test(p.kind)) g.globalAlpha = .55 * (1 - f); g.beginPath(); g.arc(x | 0, y | 0, r, 0, 7); g.fill(); g.globalAlpha = 1; }
    this.present(this.buf);
  }
}

// ───────────────────────── Era 5: one flat picture, tilted under the camera
export class FloorRenderer extends Flat {
  async init() {
    const T = this.T, th = this.theme; this.ppm = 1.55; this.m = 30;
    this.arts = await carSheets('chase', this.race.cars.map(c => c.driver));
    this.map = paintWorld(T, th, this.probe, this.ppm, this.m, 5); const mg = this.map.getContext('2d', { willReadFrequently: true });
    this.mw = this.map.width; this.mh = this.map.height; this.tex = new Uint32Array(mg.getImageData(0, 0, this.mw, this.mh).data.buffer.slice(0));
    const G = th.ground; this.far = 255 << 24 | G[2] << 16 | G[1] << 8 | G[0]; this.far2 = 255 << 24 | (G[2] * .9 | 0) << 16 | (G[1] * .9 | 0) << 8 | (G[0] * .9 | 0);
    this.makeProps(); this.back = '#000'; this.resize(); this.ang = this.race.player.h;
  }
  makeProps() {
    const T = this.T, th = this.theme, s = placeScenery(T, th, this.probe, { trees: 300, clear: T.wall + 3, margin: 30, seed: '92' }), rnd = seeded('p' + T.def.id), art = {};
    const tree = canvas(40, 56), g = tree.getContext('2d'), kind = th.trees[0]; g.fillStyle = '#5a3c24'; g.fillRect(18, 34, 4, 22);
    for (let y = 0; y < 44; y++) for (let x = 0; x < 40; x++) { const dx = (x - 20) / 19, dy = (y - 20) / 20; let ins = dx * dx + dy * dy < .95 - .1 * Math.sin(x * 1.1) * Math.cos(y * 1.3); if (kind >= 8) { const r = Math.hypot(dx, dy * 1.4), a = Math.atan2(dy * 1.4 + r * r * -.5, dx); ins = r < .98 && Math.cos(a * 7) > .15 && y < 34; } else if (kind === 4) ins = Math.abs(dx) < (y / 44) * .82 * (.8 + .2 * ((y % 11) / 11)); if (!ins) continue; const l = .85 - dx * .3 - dy * .3 + (rnd() - .5) * .4; g.fillStyle = rgb(th.tree.map(v => Math.min(255, Math.round(v * l * 1.25 / 18) * 18))); g.fillRect(x, y, 1, 1); }
    const rock = canvas(32, 22), r = rock.getContext('2d'); for (let y = 0; y < 22; y++) for (let x = 0; x < 32; x++) { const dx = (x - 16) / 16, dy = (22 - y) / 22; if (dx * dx + dy * dy > .92 + .08 * Math.sin(x)) continue; const l = .95 - dx * .35 + dy * .25 + (rnd() - .5) * .2; r.fillStyle = rgb(mix(th.ground2, [140, 128, 118], .5).map(v => Math.min(255, Math.round(v * l / 18) * 18))); r.fillRect(x, y, 1, 1); }
    const house = canvas(48, 44), b = house.getContext('2d'), wall = mix([224, 214, 196], th.wall, .3); b.fillStyle = rgb(wall); b.fillRect(4, 12, 40, 32); b.fillStyle = rgb(th.kerb[0]); b.fillRect(0, 6, 48, 8); for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) { b.fillStyle = (x + y) % 3 ? '#38507c' : '#ffe08c'; b.fillRect(8 + x * 9, 17 + y * 9, 5, 5); }
    const arch = canvas(128, 56), a = arch.getContext('2d'); a.fillStyle = '#e8e8ec'; a.fillRect(0, 0, 6, 56); a.fillRect(122, 0, 6, 56); for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { a.fillStyle = (x + y) & 1 ? '#f4f4f4' : '#202024'; a.fillRect(x * 8, y * 8, 8, 8); } a.fillStyle = '#e5261f'; a.fillRect(0, 16, 128, 5);
    const props = []; for (const t of s.trees) props.push({ x: t.x, z: t.z, art: tree, h: 9 * t.s + 2 }); for (const t of s.rocks) props.push({ x: t.x, z: t.z, art: rock, h: 4.5 * t.s }); for (const t of s.buildings) props.push({ x: t.x, z: t.z, art: house, h: 13 * t.s });
    for (let i = 0; i < T.N; i += 4) if (Math.abs(T.curv[i]) * T.k > .025) { const [x, z] = T.point(i, -Math.sign(T.curv[i]) * (T.wall + 1.5)); props.push({ x, z, sign: T.curv[i] > 0 ? 1 : -1, h: 2.6 }); }
    const sign = d => { const c = canvas(20, 20), q = c.getContext('2d'); q.fillStyle = '#444'; q.fillRect(9, 12, 2, 8); q.fillStyle = '#ffd400'; q.fillRect(0, 0, 20, 13); q.fillStyle = '#18181c'; for (let y = 0; y < 5; y++) for (const f of [0, 1]) for (const o of [3, 11]) { const x = d > 0 ? o + y : o + 5 - y; q.fillRect(x, f ? 10 - y : 2 + y, 3, 1); } return c; }; art.r = sign(1); art.l = sign(-1); for (const p of props) if (p.sign) p.art = p.sign > 0 ? art.r : art.l;
    props.push({ x: T.x[0], z: T.z[0], art: arch, h: 9, arch: true }); this.props = props;
    // Two distant layers that slide at different speeds
    const layer = (hgt, base, col, rough) => { const c = canvas(1024, 64), q = c.getContext('2d'); for (let x = 0; x < 1024; x++) { const t = x / 1024 * 6.28319, n = fbm(Math.cos(t) * rough + 40, Math.sin(t) * rough + 40), hh = Math.round(base + (n - .3) * hgt); for (let y = 64 - hh; y < 64; y++) { const l = 1 + (64 - y) / 64 * .25 + ((x + y) % 2 ? .05 : 0); q.fillStyle = rgb(col.map(v => Math.round(v * l / 16) * 16)); q.fillRect(x, y, 1, 1); } } return c; };
    this.hills = layer(18 + th.hills * .34, 12, mix(mix(th.ground2, th.horizon, .5), th.sky, .25), 5); this.woods = layer(9, 5, mix(th.tree, th.horizon, .22), 60);
  }
  resize() {
    const a = this.screen.width / this.screen.height, w = a >= 1 ? Math.min(500, Math.round(216 * a)) : 256, h = a >= 1 ? 216 : Math.min(420, Math.round(256 / a));
    this.buf = canvas(w, h); this.g = this.buf.getContext('2d'); this.g.imageSmoothingEnabled = false; this.hz = Math.round(h * .36); this.floor = this.g.createImageData(w, h - this.hz); this.f32 = new Uint32Array(this.floor.data.buffer);
    this.focal = h * (w > h ? 1.12 : .82); const sky = canvas(1, this.hz), s = sky.getContext('2d'), th = this.theme; for (let y = 0; y < this.hz; y++) { s.fillStyle = rgb(mix(th.sky, th.horizon, Math.round(y / this.hz * 9) / 9)); s.fillRect(0, y, 1, 1); } this.sky = sky;
  }
  render(dt) {
    this.time += dt; const g = this.g, R = this.race, P = R.player, w = this.buf.width, h = this.buf.height, hz = this.hz, F = this.focal, camH = 5, back = 11, blink = (this.time * 8 | 0) & 1;
    let d = P.h - this.ang; d = Math.atan2(Math.sin(d), Math.cos(d)); if (P.spin <= 0) this.ang += d * Math.min(1, dt * 7);
    const a = this.ang, cs = Math.cos(a), sn = Math.sin(a), sh = this.fx.shake * .3, cx = P.x - cs * back + (Math.random() - .5) * sh, cz = P.z - sn * back + (Math.random() - .5) * sh;
    g.drawImage(this.sky, 0, 0, w, hz); const slide = (img, m, y) => { let o = -(((a / 6.28319 * img.width * m) % img.width) + img.width) % img.width; for (; o < w; o += img.width) g.drawImage(img, Math.round(o), y); }; slide(this.hills, 2, hz - 64); slide(this.woods, 3, hz - 63);
    const ppm = this.ppm, mw = this.mw, mh = this.mh, tex = this.tex, out = this.f32; let o = 0;
    for (let y = 0; y < h - hz; y++) {
      const z = camH * F / (y + .6), sx = z / F, x0 = cx + cs * z + sn * (w / 2) * sx + this.m, z0 = cz + sn * z - cs * (w / 2) * sx + this.m; let u = x0 * ppm, v = z0 * ppm; const du = -sn * sx * ppm, dv = cs * sx * ppm;
      for (let x = 0; x < w; x++) { const iu = u | 0, iv = v | 0; out[o++] = iu >= 0 && iv >= 0 && iu < mw && iv < mh ? tex[iv * mw + iu] : ((iu >> 5) + (iv >> 5)) & 1 ? this.far : this.far2; u += du; v += dv; }
    }
    g.putImageData(this.floor, 0, hz);
    const list = [], proj = (x, z) => { const dx = x - cx, dz = z - cz; return [dx * cs + dz * sn, -dx * sn + dz * cs]; }, push = (x, z, far, draw) => { const [f, l] = proj(x, z); if (f > 2.5 && f < far && Math.abs(l) < f * w / F * .5 + 20) list.push({ f, sx: w / 2 + l * F / f, sy: hz + camH * F / f, s: F / f, draw }); };
    for (const p of this.props) push(p.x, p.z, 230, (q, x, y, s) => { const hh = p.h * s, ww = p.arch ? T_W(this.T) * 2 * s : hh * p.art.width / p.art.height; g.drawImage(p.art, Math.round(x - ww / 2), Math.round(y - hh), Math.round(ww), Math.round(hh)); });
    for (const c of R.cars) push(c.x, c.z, 260, (q, x, y, s) => { if (c.wreck > 0 && blink) return; const ww = 5.35 * this.era.carScale * s, k = ww / 72, lift = (c.air ? c.y : 0) * s; g.fillStyle = 'rgba(0,0,0,.45)'; g.beginPath(); g.ellipse(x, y, ww * .3, ww * .09, 0, 0, 7); g.fill(); let rel = c.h - a - Math.atan2(x - w / 2, F) * .8; this.arts[c.id].draw(g, rel - Math.PI / 2 , x, y - 11 * k - lift, k); if (c.hitFlash > 0 && blink) { g.fillStyle = 'rgba(255,90,40,.5)'; g.fillRect(x - ww * .3, y - ww * .35, ww * .6, ww * .35); } });
    for (const p of R.pickups) if (p.wait <= 0) push(p.x, p.z, 200, (q, x, y, s) => { const r = 1.5 * s; g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x - r / 2, y - 1, r, 2); this.pg ??= Object.fromEntries(Object.entries(PICKUP_ART).map(([k, v]) => [k, glyph(v, { '#': PICKUP_COLOR[k], $: '#fff' })])); g.drawImage(this.pg[p.kind], Math.round(x - r / 2), Math.round(y - r * 1.35 - Math.sin(this.time * 5) * s * .15), Math.round(r), Math.round(r)); });
    for (const m of R.shots) push(m.x, m.z, 220, (q, x, y, s) => { const r = Math.max(2, .8 * s); if (m.type === 'mine') { g.fillStyle = '#18181c'; g.beginPath(); g.arc(x, y - r * .4, r * .8, Math.PI, 0); g.fill(); g.fillStyle = blink ? '#ff3030' : '#ffd040'; g.fillRect(x - r * .2, y - r * 1.3, r * .4, r * .4); } else { g.fillStyle = m.type === 'seeker' ? '#50e0ff' : '#f4f4f4'; g.fillRect(x - r / 2, y - r * 1.6, r, r * .8); g.fillStyle = '#ffb020'; g.fillRect(x - r * .3, y - r * 1.4, r * .6, r * .4); } });
    for (const p of this.fx.parts) push(p.x, p.z, 150, (q, x, y, s) => { const f = 1 - p.life / p.max, pal = PART_COLOR[p.kind], r = Math.max(1, p.size * s * .5 * (p.kind === 'fire' ? 1 - f * .4 : p.kind === 'spark' ? .5 : .5 + f)); g.fillStyle = pal[Math.min(pal.length - 1, f * pal.length | 0)]; if (/smoke|dust|tyre|trail/.test(p.kind) && ((p.seed * 9 | 0) + (this.time * 30 | 0)) & 1) return; g.fillRect(Math.round(x - r / 2), Math.round(y - Math.max(0, p.y) * s - r / 2), Math.round(r), Math.round(r)); });
    list.sort((p, q) => q.f - p.f); for (const i of list) i.draw(i, i.sx, i.sy, i.s);
    this.present(this.buf);
  }
}
const T_W = T => T.W + 1.5;
