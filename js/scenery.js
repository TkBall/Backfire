// What surrounds the road: colours, height of the land, and where trees and buildings stand.
// Every era reads from here, so a circuit keeps its identity from 1974 to today.
import { BOARD } from './tracks.js';

// trees = columns in tex/trees.webp: 0-1 oak, 2-3 ash, 4-5 pine, 6-7 aspen, 8-9 palm
export const THEMES = {
  park:   { ground: [72, 132, 52], ground2: [92, 154, 62], verge: [120, 160, 80], road: [104, 104, 110], kerb: [[214, 40, 36], [240, 240, 236]], wall: [205, 208, 212], tree: [38, 92, 40], trees: [0, 1, 2, 3], density: 1, hills: 34, tex: 'grass', tex2: 'meadow', sky: [70, 130, 220], horizon: [190, 220, 245], build: .15, rock: 0 },
  desert: { ground: [204, 142, 84], ground2: [186, 118, 66], verge: [220, 170, 112], road: [120, 104, 96], kerb: [[196, 60, 36], [240, 226, 200]], wall: [170, 90, 56], tree: [96, 118, 60], trees: [2], density: .1, hills: 90, tex: 'sand', tex2: 'dirt', sky: [66, 128, 200], horizon: [250, 208, 150], build: .05, rock: 1 },
  city:   { ground: [150, 150, 146], ground2: [134, 136, 134], verge: [176, 174, 166], road: [84, 86, 94], kerb: [[36, 92, 190], [240, 240, 240]], wall: [226, 226, 222], tree: [54, 110, 56], trees: [2, 3], density: .35, hills: 26, sea: 1, tex: 'gravel', tex2: 'scrub', sky: [58, 130, 224], horizon: [200, 226, 246], build: 1, rock: 0 },
  alpine: { ground: [84, 126, 70], ground2: [118, 128, 100], verge: [140, 150, 118], road: [96, 100, 108], kerb: [[214, 40, 36], [244, 244, 244]], wall: [190, 196, 204], tree: [28, 74, 52], trees: [4, 5], density: 1.5, hills: 170, tex: 'meadow', tex2: 'scrub', sky: [60, 110, 190], horizon: [240, 206, 178], build: .08, rock: .5 },
  fen:    { ground: [78, 104, 62], ground2: [96, 112, 70], verge: [104, 120, 82], road: [70, 76, 84], kerb: [[196, 176, 40], [60, 62, 66]], wall: [160, 166, 170], tree: [50, 82, 48], trees: [2, 0], density: .7, hills: 10, tex: 'meadow', tex2: 'grass', sky: [112, 124, 140], horizon: [186, 194, 200], build: .1, rock: 0 },
  autumn: { ground: [142, 112, 50], ground2: [168, 104, 46], verge: [150, 134, 70], road: [98, 94, 96], kerb: [[190, 46, 30], [240, 232, 214]], wall: [196, 186, 170], tree: [204, 112, 34], trees: [6, 7, 7, 0], density: 1.5, hills: 46, tex: 'leaves', tex2: 'meadow', sky: [82, 140, 206], horizon: [250, 220, 170], build: .1, rock: .1 },
  salt:   { ground: [226, 214, 196], ground2: [208, 194, 178], verge: [238, 228, 212], road: [112, 106, 108], kerb: [[220, 70, 40], [250, 246, 238]], wall: [120, 70, 70], tree: [128, 116, 74], trees: [2], density: .03, hills: 60, tex: 'sand', tex2: 'gravel', sky: [104, 96, 170], horizon: [255, 178, 120], build: .06, rock: .2 },
  tropic: { ground: [92, 156, 70], ground2: [214, 194, 138], verge: [222, 204, 150], road: [100, 102, 110], kerb: [[20, 150, 160], [250, 250, 244]], wall: [240, 240, 232], tree: [44, 128, 62], trees: [8, 9, 8, 9, 3], density: .8, hills: 50, sea: 1, tex: 'grass', tex2: 'sand', sky: [36, 120, 214], horizon: [176, 226, 246], build: .25, rock: .15 },
  quarry: { ground: [140, 132, 116], ground2: [118, 108, 94], verge: [158, 150, 134], road: [102, 98, 94], kerb: [[230, 150, 20], [50, 50, 50]], wall: [128, 116, 100], tree: [70, 92, 58], trees: [4, 3], density: .35, hills: 110, tex: 'gravel', tex2: 'dirt', sky: [120, 134, 150], horizon: [206, 208, 206], build: .08, rock: 1.4 },
  docks:  { ground: [92, 92, 100], ground2: [76, 78, 88], verge: [112, 110, 116], road: [66, 66, 76], kerb: [[230, 60, 140], [230, 230, 240]], wall: [150, 150, 164], tree: [50, 80, 70], trees: [2], density: .06, hills: 16, sea: 1, tex: 'gravel', tex2: 'scrub', sky: [52, 44, 104], horizon: [250, 146, 128], build: 1.1, rock: 0, night: true },
};

export function seeded(text) {
  let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ h >>> 15, 2246822507); h = Math.imul(h ^ h >>> 13, 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
}

// Smooth random landscape, 0..1
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const r = (a, b) => { let n = Math.imul(a, 374761393) + Math.imul(b, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; };
  return (r(xi, yi) * (1 - u) + r(xi + 1, yi) * u) * (1 - v) + (r(xi, yi + 1) * (1 - u) + r(xi + 1, yi + 1) * u) * v;
}
export const fbm = (x, y) => noise(x, y) * .55 + noise(x * 2.1 + 9, y * 2.1) * .28 + noise(x * 4.3, y * 4.3 + 7) * .17;

// Answers "how far is this spot from the road, and which bit of road?" for any point on the map.
export function makeProbe(T) {
  const cell = 5 * T.k, m = 90 * T.k, gw = Math.ceil((BOARD.w * T.k + 2 * m) / cell), gh = Math.ceil((BOARD.h * T.k + 2 * m) / cell), grid = new Int16Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const x = (i + .5) * cell - m, z = (j + .5) * cell - m; let b = 0, bd = Infinity;
    for (let n = 0; n < T.N; n += 3) { const d = (T.x[n] - x) ** 2 + (T.z[n] - z) ** 2; if (d < bd) { bd = d; b = n; } }
    grid[j * gw + i] = b;
  }
  const c = (v, a) => v < 0 ? 0 : v >= a ? a - 1 : v;
  return (x, z) => {
    const g = grid[c(Math.floor((z + m) / cell), gh) * gw + c(Math.floor((x + m) / cell), gw)];
    let i = g, bd = Infinity;
    for (let o = -7; o <= 7; o++) { const n = (g + o + T.N) % T.N, d = (T.x[n] - x) ** 2 + (T.z[n] - z) ** 2; if (d < bd) { bd = d; i = n; } }
    const lat = T.lateral(x, z, i), d = Math.sqrt(bd);
    return { i, lat, d: Math.max(Math.abs(lat), d - T.ds) };
  };
}

// Height of the land at any point. Matches the road exactly near the road, rolls into hills away from it.
export function makeLand(T, theme, probe) {
  const pts = []; for (let i = 0; i < T.N; i += 6) pts.push([T.x[i], T.z[i], T.y[i]]);
  const cx = BOARD.w * T.k / 2, cz = BOARD.h * T.k / 2;
  return (x, z) => {
    const p = probe(x, z), near = T.y[p.i], a = T.wall + 3, t = Math.min(1, Math.max(0, (p.d - a) / 45));
    if (t === 0) return near;
    let sw = 0, sh = 0; for (const q of pts) { const d2 = (q[0] - x) ** 2 + (q[1] - z) ** 2, w = 1 / (d2 * d2 + 1); sw += w; sh += w * q[2]; }
    const s = t * t * (3 - 2 * t), out = Math.max(0, Math.hypot((x - cx) / 1.6, z - cz) / cz - 1.0);
    const roll = (fbm(x / 95 + 5, z / 95) - .45) * theme.hills * .22 * Math.min(1, p.d / 90);
    const ridge = Math.pow(Math.min(1.6, out), 1.4) * theme.hills * (.35 + 1.3 * fbm(x / 260, z / 260 + 3));
    const height = near * (1 - s) + sh / sw * s + roll * s + ridge;
    // Seaside circuits: past the bottom edge of the map the land drops below the waterline.
    if (theme.sea) { const e = Math.min(1, Math.max(0, (z - (BOARD.h * T.k + 2)) / 40)); return height * (1 - e) + (-7 - ridge * .02) * e; }
    return height;
  };
}

// Decides where things stand. All positions in metres.
export function placeScenery(T, theme, probe, { trees, clear, margin, seed = '' }) {
  const rnd = seeded(T.def.id + seed), out = { trees: [], rocks: [], buildings: [], stands: [], boards: [] }, w = BOARD.w * T.k, h = BOARD.h * T.k, mg = margin;
  const spot = (min, max) => { for (let n = 0; n < 40; n++) { const x = -mg + rnd() * (w + 2 * mg), z = -mg + rnd() * (h + 2 * mg), p = probe(x, z); if (p.d > min && p.d < max && !(theme.sea && z > h + 12)) return { x, z, d: p.d, i: p.i, lat: p.lat }; } return null; };
  const add = (list, n, min, max, extra) => { for (let a = 0; a < n; a++) { const s = spot(min, max); if (s) list.push({ ...s, s: .75 + rnd() * .55, v: rnd(), r: rnd() * 6.283, ...extra?.(s) }); } };
  add(out.buildings, Math.round(theme.build * 46), clear + 9, clear + 130);
  add(out.rocks, Math.round(theme.rock * 70), clear + 2, clear + 160);
  add(out.trees, Math.round(trees * theme.density), clear, 1e9);
  const free = o => !out.buildings.some(b => (b.x - o.x) ** 2 + (b.z - o.z) ** 2 < 15 ** 2);
  out.trees = out.trees.filter(free); out.rocks = out.rocks.filter(free);
  out.buildings = out.buildings.filter((b, i) => !out.buildings.some((c, j) => j < i && (b.x - c.x) ** 2 + (b.z - c.z) ** 2 < 26 ** 2));
  return out;
}
