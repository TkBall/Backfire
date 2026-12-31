// Four body shapes from one detailed car (2002 onwards). Each shape is a short list of measurements in metres,
// with the front axle at z = 1.49 and the rear axle at z = -1.31. Panels, windows, lights and paint all follow.
//   cabin  where the windows sit: [old z, new z]     roof   the new outline seen from the side: [z, height]
//   ends   nose and tail: [old z, new z]             wide   how much wider: [z, factor]
//   wing   where the rear wing moves to: [up, back]
//   seat   the driving position: `up` and `ahead` move the whole cockpit, `closer` and `taller` move only your eyes, `dial` lifts the wheel and display, `down` tilts your gaze
import * as THREE from 'three';

export const SHAPES = {
  super: null, // the original mid-engined car
  muscle: { cabin: [[2.4, 2.4], [1.6, .98], [.9, .5], [.3, .12], [-.5, -.62], [-1.62, -1.3], [-2, -2]], roof: [[2.5, .68], [2.3, .84], [2, .93], [1.05, .99], [.45, 1.2], [.1, 1.27], [-.5, 1.27], [-.85, 1.2], [-1.3, 1.02], [-1.75, 1.0], [-2.02, .97]], ends: [[2.45, 2.4], [2.1, 2.14], [1.98, 1.98], [1.9, 1.9], [-1.7, -1.7], [-1.75, -1.75], [-2.05, -2.08]], wide: [[2.4, 1.1], [1.6, 1.02], [0, .98], [-1.2, 1.04], [-2, 1.1]], wing: [.05, .02], seat: { up: .09, ahead: -.22, closer: .08, taller: .13, dial: .06, down: .065 } },
  longtail: { cabin: [[2.4, 2.4], [1.6, 1.5], [.4, .35], [-.5, -.5], [-1.62, -1.45], [-2, -2]], roof: [[2.8, .46], [2.4, .6], [2, .71], [1.5, .8], [.7, 1.0], [.1, 1.08], [-.5, 1.07], [-1.3, .96], [-1.9, .88], [-2.75, .76]], ends: [[2.45, 2.66], [2, 2.04], [1.95, 1.95], [1.9, 1.9], [-1.55, -1.55], [-1.62, -1.62], [-1.74, -1.95], [-1.86, -2.42], [-1.95, -2.68], [-2.05, -2.8]], wide: [[2.6, .9], [1.6, 1], [0, .97], [-1.3, 1.01], [-2, .97], [-2.75, .84]], wing: [-.03, -.66], seat: { up: -.055, ahead: .05 } },
  rally: { cabin: [[2.4, 2.4], [1.6, 1.16], [.9, .82], [.4, .5], [-.5, -.7], [-1.3, -1.5], [-1.62, -1.84], [-2, -1.98]], roof: [[2.3, .76], [2.05, .9], [1.25, 1.0], [.8, 1.24], [.45, 1.38], [-.3, 1.42], [-1.2, 1.38], [-1.6, 1.3], [-1.84, 1.05], [-1.95, .96]], ends: [[2.45, 2.2], [2.1, 2.02], [1.96, 1.94], [1.9, 1.9], [-1.67, -1.67], [-1.72, -1.72], [-2.05, -1.93]], wide: [[2.4, 1.06], [1.5, 1.05], [0, .96], [-1.3, 1.05], [-2, 1.04]], wing: [.36, .1], seat: { up: .155, ahead: -.03, closer: .1 } },
};
// The original outline along the middle of the car.
const OLD = [[2.45, .55], [2.4, .59], [2.2, .71], [2, .78], [1.8, .82], [1.6, .84], [1.4, .89], [1, .99], [.8, 1.04], [.6, 1.08], [.4, 1.12], [.2, 1.14], [0, 1.15], [-.4, 1.15], [-.6, 1.14], [-.8, 1.12], [-1, 1.1], [-1.2, 1.07], [-1.4, 1.05], [-1.6, 1.02], [-1.8, .96], [-1.92, .86], [-2, .74], [-2.05, .7]];
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// Reads a value from a list of points, as a smooth curve that never overshoots.
function curve(list) {
  const P = [...list].sort((a, b) => a[0] - b[0]), n = P.length, s = P.slice(1).map((p, i) => (p[1] - P[i][1]) / (p[0] - P[i][0])), m = P.map((_, i) => i === 0 ? s[0] : i === n - 1 ? s[n - 2] : s[i - 1] * s[i] <= 0 ? 0 : 2 * s[i - 1] * s[i] / (s[i - 1] + s[i]));
  return x => { if (x <= P[0][0]) return P[0][1] + (x - P[0][0]) * m[0]; if (x >= P[n - 1][0]) return P[n - 1][1] + (x - P[n - 1][0]) * m[n - 1]; let i = 0; while (x > P[i + 1][0]) i++; const h = P[i + 1][0] - P[i][0], t = (x - P[i][0]) / h, a = t * t, b = a * t; return (2 * b - 3 * a + 1) * P[i][1] + (b - 2 * a + t) * h * m[i] + (3 * a - 2 * b) * P[i + 1][1] + (b - a) * h * m[i + 1]; };
}
const old = curve(OLD), BELT = .6;
// Gives a function that moves any point of the original car to its place on the new one.
export function reshaper(name) {
  const q = SHAPES[name]; if (q === undefined) throw new Error('UnknownShape: ' + name); if (!q) return null;
  const cabin = curve(q.cabin), roof = curve(q.roof), ends = curve(q.ends), wide = curve(q.wide);
  return ([x, y, z]) => {
    const ax = Math.abs(x), up = ax < .7 ? ease(.62, .8, y) : ease(.62, .8, y) * (1 - ease(.7, .84, ax)) + ease(.84, .98, y) * ease(.7, .84, ax); // wheel arches stay put, everything above them moves
    const Z = z > 1.95 || z < -1.72 ? ends(z) : ends(z) * (1 - up) + cabin(z) * up, top = Math.max(BELT + .04, old(z)), k = (roof(Z) - BELT) / (top - BELT), Y = y > BELT ? BELT + (y - BELT) * (1 + (k - 1) * ease(BELT, BELT + .16, y)) : y;
    return [x * (1 + (wide(Z) - 1) * ease(.25, .8, ax)), Y, Z];
  };
}
// Splitter, skirts, fins and exhausts slide with the nose or tail instead of stretching.
export const seatOf = name => ({ up: 0, ahead: 0, closer: 0, taller: 0, dial: 0, down: 0, ...SHAPES[name]?.seat });
// The cockpit you drive from keeps its size and moves with the seat. Behind and ahead of it the inside follows the bodywork.
export function seater(name) { const move = reshaper(name); if (!move) return null; const { up, ahead } = seatOf(name); return p => { const w = ease(-1, -.3, p[2]) * (1 - ease(1.35, 1.75, p[2])), q = move(p), to = [p[0], p[1] + up, p[2] + ahead]; return q.map((v, i) => v + (to[i] - v) * w); }; }
export function slider(name) { const q = SHAPES[name]; if (!q) return null; const ends = curve(q.ends), nose = ends(2.4) - 2.4, tail = ends(-1.9) + 1.9; return ([x, y, z]) => [x, y, z + (z > 1.9 ? nose : z < -1.2 ? tail : 0)]; }
// Applies it to a shape's points, and turns the surface directions to match.
export function reshape(geo, move) {
  const g = geo.clone(), p = g.attributes.position, n = g.attributes.normal, P = new Float32Array(p.count * 3), N = new Float32Array(p.count * 3), e = .004, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), d = new THREE.Vector3(), r = new THREE.Vector3();
  g.setAttribute('aCar', new THREE.BufferAttribute(new Float32Array(p.array), 3)); // where the point was, so paint schemes still land on the right panels
  for (let i = 0; i < p.count; i++) {
    const v = [p.getX(i), p.getY(i), p.getZ(i)], w = move(v); P.set(w, i * 3); d.set(n.getX(i), n.getY(i), n.getZ(i)); if (d.lengthSq() < .01) d.set(0, 1, 0);
    a.set(Math.abs(d.y) < .9 ? 0 : 1, Math.abs(d.y) < .9 ? 1 : 0, 0).cross(d).normalize(); b.crossVectors(d, a).normalize(); // two directions along the surface
    const A = move([v[0] + a.x * e, v[1] + a.y * e, v[2] + a.z * e]), B = move([v[0] + b.x * e, v[1] + b.y * e, v[2] + b.z * e]); a.set(A[0] - w[0], A[1] - w[1], A[2] - w[2]); b.set(B[0] - w[0], B[1] - w[1], B[2] - w[2]); r.crossVectors(a, b); if (r.lengthSq() < 1e-14) r.copy(d); r.normalize(); if (r.dot(d) < 0) r.negate(); N.set([r.x, r.y, r.z], i * 3);
  }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return g;
}
