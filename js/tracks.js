// The ten circuits. Each is a loop of control points on a 480 x 270 drawing board,
// written as [x, y, height]. Every graphics era uses exactly the same loop, only scaled.
export const BOARD = { w: 480, h: 270 };

export const TRACKS = [
  { id: 'millbrook', name: 'Millbrook Park', blurb: 'Fast sweeps through green parkland', theme: 'park', sky: 'day',
    pts: [[250,234,0],[130,234,1],[56,214,3],[40,150,6],[60,80,9],[118,42,10],[178,62,8],[214,116,5],[272,134,3],[322,100,5],[352,52,8],[410,40,9],[444,90,7],[438,170,3],[400,224,0]],
    bumps: [[.34,.40,2,2],[.62,.68,2,2]] },
  { id: 'redcanyon', name: 'Red Canyon', blurb: 'Hairpins cut into desert rock', theme: 'desert', sky: 'golden',
    pts: [[250,238,0],[110,238,1],[44,214,2],[46,164,4],[104,146,6],[180,150,7],[212,120,8],[184,92,9],[104,92,9],[44,72,10],[62,34,11],[170,32,10],[310,34,8],[420,34,6],[448,74,5],[414,112,4],[320,116,3],[276,150,2],[312,186,2],[400,176,1],[446,202,0],[414,238,0]],
    bumps: [[.05,.10,2.4,3],[.55,.61,2.4,3]] },
  { id: 'harbour', name: 'Harbour Street', blurb: 'Right angles between seafront walls', theme: 'city', sky: 'day',
    pts: [[220,236,0],[90,236,0],[40,226,0],[34,180,0],[44,142,1],[110,136,2],[138,118,3],[136,56,4],[158,34,4],[220,34,4],[242,56,4],[244,130,3],[266,154,2],[318,152,2],[338,130,2],[338,58,2],[360,34,2],[420,34,2],[446,60,1],[446,206,0],[420,236,0]],
    bumps: [[.43,.47,1.6,1]] },
  { id: 'kestrel', name: 'Kestrel Pass', blurb: 'Up and over an alpine ridge', theme: 'alpine', sky: 'dawn',
    pts: [[330,238,0],[200,238,2],[80,232,6],[36,190,10],[60,140,14],[130,144,17],[164,116,20],[128,90,22],[60,84,23],[36,56,23.5],[66,32,24],[190,34,22],[270,56,19],[290,110,16],[250,152,13],[270,190,10],[340,184,8],[372,140,7],[358,80,6],[384,36,5],[436,46,4],[446,120,2],[440,210,0],[400,238,0]],
    bumps: [[.36,.42,2.4,2],[.70,.75,2,2]] },
  { id: 'fenwick', name: 'Fenwick Wash', blurb: 'Standing water and grey skies', theme: 'fen', sky: 'overcast', wet: 1,
    pts: [[300,236,0],[160,236,0],[70,222,1],[36,170,2],[70,132,2],[150,140,1],[220,180,1],[290,184,1],[334,150,1],[296,112,2],[200,98,2],[90,92,3],[38,62,3],[80,32,3],[260,34,2],[380,34,1],[444,72,1],[416,124,1],[424,176,0],[438,214,0],[400,236,0]],
    bumps: [[.26,.31,1.6,2]] },
  { id: 'copperleaf', name: 'Copperleaf Ring', blurb: 'A rolling run through autumn woods', theme: 'autumn', sky: 'golden',
    pts: [[240,232,0],[130,236,2],[50,218,5],[34,150,8],[78,108,10],[144,110,9],[176,72,8],[218,34,9],[290,40,12],[316,88,12],[280,136,9],[296,178,6],[352,170,6],[380,118,8],[384,58,10],[424,42,10],[448,90,7],[442,170,3],[410,224,0],[330,232,0]],
    bumps: [[.30,.36,2.2,2],[.55,.60,2.2,2]] },
  { id: 'saltflat', name: 'Saltflat Speedway', blurb: 'Flat out, with one nasty kink', theme: 'salt', sky: 'sunset',
    pts: [[260,238,0],[120,238,0],[46,208,0],[34,140,1],[52,68,2],[120,34,2],[220,34,1],[270,62,0],[330,62,0],[380,34,0],[434,56,0],[448,130,0],[430,206,0],[370,238,0]],
    bumps: [[.48,.54,2,3]] },
  { id: 'palmera', name: 'Palmera Bay', blurb: 'Twisting coast road under the palms', theme: 'tropic', sky: 'day2',
    pts: [[270,238,0],[150,238,0],[64,236,1],[34,196,2],[70,160,3],[140,170,4],[180,136,5],[150,98,6],[76,96,6],[36,62,5],[80,32,4],[180,38,3],[246,72,3],[254,130,3],[292,164,3],[346,140,4],[340,88,5],[300,44,6],[350,30,6],[430,40,4],[446,100,2],[432,160,1],[446,212,0],[400,238,0]],
    bumps: [[.44,.49,2,2]] },
  { id: 'quarry', name: 'Old Quarry', blurb: 'Big drops into a stone bowl', theme: 'quarry', sky: 'overcast2',
    pts: [[200,236,10],[90,234,11],[36,206,12],[50,150,12],[40,90,13],[70,38,14],[150,34,14],[194,74,11],[176,134,7],[208,176,4],[270,170,2],[296,122,1],[270,66,2],[310,32,4],[400,34,6],[446,66,7],[424,112,8],[366,130,9],[372,176,10],[436,186,10],[430,232,10],[320,236,10]],
    bumps: [[.32,.37,2.6,2],[.60,.66,2.6,2]] },
  { id: 'docks', name: 'Last Light Docks', blurb: 'Neon, containers and the end of the day', theme: 'docks', sky: 'dusk',
    pts: [[280,238,0],[130,238,0],[44,232,0],[34,190,0],[80,172,0],[180,176,1],[200,150,1],[184,124,2],[70,120,3],[36,98,3],[38,50,3],[72,32,3],[200,34,3],[250,60,2],[256,130,1],[284,172,1],[340,176,1],[360,150,1],[330,110,2],[336,50,3],[374,32,3],[430,36,2],[448,70,1],[446,206,0],[416,238,0]],
    bumps: [[.36,.40,2,2]] },
];

const MIN_RADIUS = 20;    // tightest corner allowed, in board units
const SAMPLE_STEP = 1.6; // board units between track samples

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return .5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (3 * p1 - p0 - 3 * p2 + p3) * t3);
}

// Turns control points into evenly spaced samples in board units.
function sampleLoop(pts) {
  const dense = [], n = pts.length;
  for (let i = 0; i < n; i++) for (let j = 0; j < 40; j++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map(o => pts[(i + o + n) % n]);
    dense.push([0, 1, 2].map(m => catmull(a[m], b[m], c[m], d[m], j / 40)));
  }
  let xs = dense;
  const resample = (src, count) => {
    const cum = [0];
    for (let i = 1; i <= src.length; i++) { const a = src[i - 1], b = src[i % src.length]; cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
    const total = cum[src.length], out = []; let k = 0;
    for (let i = 0; i < count; i++) {
      const want = total * i / count; while (cum[k + 1] < want) k++;
      const f = (want - cum[k]) / (cum[k + 1] - cum[k] || 1), a = src[k], b = src[(k + 1) % src.length];
      out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]);
    }
    return { out, total };
  };
  let r = resample(xs, 600);
  const N = Math.round(r.total / SAMPLE_STEP);
  xs = resample(xs, N).out;
  for (let pass = 0; pass < 14; pass++) xs = xs.map((p, i) => { const a = xs[(i - 1 + N) % N], b = xs[(i + 1) % N]; return [0, 1, 2].map(m => p[m] * .5 + (a[m] + b[m]) * .25); });
  // Round off any corner tighter than a road can physically bend.
  for (let pass = 0; pass < 260; pass++) {
    const tight = new Float32Array(N); let any = false;
    for (let i = 0; i < N; i++) {
      const a = xs[(i - 3 + N) % N], b = xs[i], c = xs[(i + 3) % N], ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1];
      const curv = Math.abs(ux * vy - uy * vx) * 2 / (Math.hypot(ux, uy) * Math.hypot(vx, vy) * Math.hypot(c[0] - a[0], c[1] - a[1]));
      if (curv > 1 / MIN_RADIUS) { any = true; for (let o = -10; o <= 10; o++) tight[(i + o + N) % N] = Math.max(tight[(i + o + N) % N], 1 - Math.abs(o) / 11); }
    }
    if (!any) break;
    xs = xs.map((p, i) => { const a = xs[(i - 2 + N) % N], b = xs[(i + 2) % N], w = tight[i] * .5; return [0, 1, 2].map(m => p[m] * (1 - w) + (a[m] + b[m]) * .5 * w); });
    xs = resample(xs, N).out;
  }
  return xs;
}

// Builds a circuit at real-world size for one era. `era` supplies scale, width, relief.
export function buildTrack(def, era) {
  const { k, halfWidth: W, runoff, relief, bump } = era;
  const pts = sampleLoop(def.pts), N = pts.length;
  const T = { def, N, k, W, wall: W + runoff, x: new Float32Array(N), z: new Float32Array(N), y: new Float32Array(N), tx: new Float32Array(N), tz: new Float32Array(N), curv: new Float32Array(N), bankY: null };
  for (let i = 0; i < N; i++) {
    T.x[i] = pts[i][0] * k; T.z[i] = pts[i][1] * k;
    let h = pts[i][2] * relief;
    for (const [a, b, amp, count] of def.bumps) {
      const f = (i / N - a) / (b - a);
      if (f > 0 && f < 1) h += amp * bump * (1 - Math.cos(f * count * 2 * Math.PI)) / 2;
    }
    T.y[i] = h;
  }
  let len = 0;
  for (let i = 0; i < N; i++) {
    const a = (i - 1 + N) % N, b = (i + 1) % N, dx = T.x[b] - T.x[a], dz = T.z[b] - T.z[a], l = Math.hypot(dx, dz);
    T.tx[i] = dx / l; T.tz[i] = dz / l; len += Math.hypot(T.x[b] - T.x[i], T.z[b] - T.z[i]);
  }
  T.len = len; T.ds = len / N;
  const raw = new Float32Array(N);
  for (let i = 0; i < N; i++) { const a = (i - 2 + N) % N, b = (i + 2) % N; raw[i] = (T.tx[a] * T.tz[b] - T.tz[a] * T.tx[b]) / (4 * T.ds); }
  for (let i = 0; i < N; i++) { let s = 0; for (let j = -2; j <= 2; j++) s += raw[(i + j + N) % N]; T.curv[i] = s / 5; }
  T.nearest = (x, z, from) => {
    let best = from, bd = Infinity;
    for (let o = -14; o <= 14; o++) { const i = (from + o + N * 2) % N, d = (T.x[i] - x) ** 2 + (T.z[i] - z) ** 2; if (d < bd) { bd = d; best = i; } }
    return best;
  };
  // Right-hand normal is (-tz, tx): lateral distance is positive to the driver's right.
  T.lateral = (x, z, i) => (x - T.x[i]) * -T.tz[i] + (z - T.z[i]) * T.tx[i];
  T.along = (x, z, i) => (x - T.x[i]) * T.tx[i] + (z - T.z[i]) * T.tz[i];
  T.heightAt = (x, z, i) => {
    const f = T.along(x, z, i) / T.ds, j = (i + (f >= 0 ? 1 : -1) + N) % N, a = Math.min(1, Math.abs(f));
    return T.y[i] + (T.y[j] - T.y[i]) * a;
  };
  T.point = (i, lat) => { i = ((i % N) + N) % N; return [T.x[i] - T.tz[i] * lat, T.z[i] + T.tx[i] * lat]; };
  // Kerbs line the tighter bends.
  T.kerb = new Uint8Array(N); for (let i = 0; i < N; i++) for (let o = -5; o <= 5; o++) if (Math.abs(T.curv[(i + o + N) % N]) * k > .0135) T.kerb[i] = 1;
  // What is under one wheel: height, grip, and whether it is grass.
  T.surface = (x, z, i) => {
    const near = T.nearest3(x, z, i), lat = Math.abs(T.lateral(x, z, near)), y = T.heightAt(x, z, near);
    if (lat < W) return { y, mu: 1, grass: false };
    if (lat < W + 1.25 && T.kerb[near]) return { y: y + .05 + .018 * Math.sin((near * T.ds + T.along(x, z, near)) * 7), mu: .95, grass: false };
    return { y: y + .014 * Math.sin(x * 1.1) * Math.sin(z * 1.3), mu: .62, grass: true };
  };
  // How sharply the road curves up or down: negative over a crest, where a car goes light.
  T.crest = new Float32Array(N); for (let i = 0; i < N; i++) { const g = 3, d = g * T.ds; T.crest[i] = (T.y[(i + g) % N] - 2 * T.y[i] + T.y[(i - g + N) % N]) / (d * d); }
  T.nearest3 = (x, z, i) => { let b = i, bd = Infinity; for (let o = -2; o <= 2; o++) { const j = (i + o + N) % N, d = (T.x[j] - x) ** 2 + (T.z[j] - z) ** 2; if (d < bd) { bd = d; b = j; } } return b; };
  T.line = racingLine(T);
  return T;
}

// Finds the smoothest path that fits inside the road: this is what rivals aim for.
function racingLine(T) {
  const stride = 5, M = Math.floor(T.N / stride), lim = T.W - Math.min(2, T.W * .28), o = new Float32Array(M);
  const at = Array.from({ length: M }, (_, i) => Math.floor(i * T.N / M));
  const P = i => { i = (i + M) % M; const a = at[i]; return [T.x[a] - T.tz[a] * o[i], T.z[a] + T.tx[a] * o[i]]; };
  for (let it = 0; it < 1400; it++) for (let i = 0; i < M; i++) {
    const a = P(i - 2), b = P(i - 1), c = P(i), d = P(i + 1), e = P(i + 2), n = at[i];
    const gx = a[0] - 4 * b[0] + 6 * c[0] - 4 * d[0] + e[0], gz = a[1] - 4 * b[1] + 6 * c[1] - 4 * d[1] + e[1];
    o[i] = Math.max(-lim, Math.min(lim, o[i] - (gx * -T.tz[n] + gz * T.tx[n]) * .11));
  }
  const line = new Float32Array(T.N);
  for (let i = 0; i < T.N; i++) { const f = i * M / T.N, a = Math.floor(f), t = f - a; line[i] = o[a % M] * (1 - t) + o[(a + 1) % M] * t; }
  const c = new Float32Array(T.N), g = 4;
  for (let i = 0; i < T.N; i++) {
    const q = j => { j = (j + T.N) % T.N; return [T.x[j] - T.tz[j] * line[j], T.z[j] + T.tx[j] * line[j]]; };
    const a = q(i - g), b = q(i), d = q(i + g), ux = b[0] - a[0], uz = b[1] - a[1], vx = d[0] - b[0], vz = d[1] - b[1];
    c[i] = Math.abs(ux * vz - uz * vx) * 2 / (Math.hypot(ux, uz) * Math.hypot(vx, vz) * Math.hypot(d[0] - a[0], d[1] - a[1]));
  }
  return { off: line, curv: c };
}
