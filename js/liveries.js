// Paint schemes, wings, wheels and trim that make each driver's car their own (2002 onwards).
import * as THREE from 'three';
import { mergeGeometries } from '../lib/utils/BufferGeometryUtils.js';
import { canvas, hex } from './sprites.js';

const FRONT = 2.45, LENGTH = 4.5, WIDE = 2.3, TALL = 1.2; // the box that paint schemes are projected through, in metres
const FONT = '"Saira Extra Condensed","Arial Narrow",Arial,sans-serif', shade = (c, k) => `rgb(${hex(c).map(v => Math.max(0, Math.min(255, v * k)) | 0)})`;

// Every scheme draws the car twice: from above (front at the top) and from the side (front at the left). Units are metres.
const SCHEMES = {
  stripes(t, s, a, b) { t.fillStyle = b; for (const x of [-.27, .07]) t.fillRect(x, 0, .2, LENGTH); t.fillRect(-.33, 0, .025, LENGTH); t.fillRect(.305, 0, .025, LENGTH); s.fillStyle = b; s.fillRect(0, .55, LENGTH, .035); s.fillRect(0, .61, LENGTH, .012); },
  slash(t, s, a, b) { for (const [g, y] of [[t, -1.3], [s, 0]]) { g.fillStyle = b; g.beginPath(); if (g === t) { g.moveTo(-1.2, 1.5); g.lineTo(1.2, .2); g.lineTo(1.2, .9); g.lineTo(-1.2, 2.2); } else { g.moveTo(2.5, 1.2); g.lineTo(3.4, 0); g.lineTo(4.5, 0); g.lineTo(4.5, 1.2); } g.fill(); g.fillStyle = '#e5261f'; g.beginPath(); if (g === t) { g.moveTo(-1.2, 2.3); g.lineTo(1.2, 1); g.lineTo(1.2, 1.12); g.lineTo(-1.2, 2.42); } else { g.moveTo(2.3, 1.2); g.lineTo(3.2, 0); g.lineTo(3.3, 0); g.lineTo(2.4, 1.2); } g.fill(); } },
  hazard(t, s, a, b) { t.fillStyle = b; t.fillRect(-1.2, 0, 2.4, .95); t.fillRect(-1.2, 3.95, 2.4, .6); s.fillStyle = b; s.fillRect(0, 0, .85, 1.2); s.fillRect(4, 0, .6, 1.2); for (const [g, w0, w1, x0, x1] of [[t, .95, 1.2, -1.2, 1.2], [t, 3.72, 3.95, -1.2, 1.2]]) { g.save(); g.beginPath(); g.rect(x0, w0, x1 - x0, w1 - w0); g.clip(); g.fillStyle = b; for (let i = -20; i < 24; i++) { g.beginPath(); g.moveTo(i * .22, w1); g.lineTo(i * .22 + .11, w1); g.lineTo(i * .22 + .3, w0); g.lineTo(i * .22 + .19, w0); g.fill(); } g.restore(); } s.save(); s.beginPath(); s.rect(.85, 0, 3.15, 1.2); s.clip(); s.beginPath(); s.rect(1.2, .74, 2.5, .13); s.clip(); s.fillStyle = b; for (let i = 0; i < 30; i++) { s.beginPath(); s.moveTo(1 + i * .16, .9); s.lineTo(1.08 + i * .16, .9); s.lineTo(1.2 + i * .16, .7); s.lineTo(1.12 + i * .16, .7); s.fill(); } s.restore(); },
  spear(t, s, a, b) { t.fillStyle = b; t.beginPath(); t.moveTo(0, .15); t.lineTo(.62, 2.2); t.lineTo(.5, 4.5); t.lineTo(-.5, 4.5); t.lineTo(-.62, 2.2); t.fill(); t.fillStyle = '#fff'; for (const k of [-1, 1]) { t.beginPath(); t.moveTo(0, .02); t.lineTo(k * .72, 2.2); t.lineTo(k * .6, 4.5); t.lineTo(k * .56, 4.5); t.lineTo(k * .67, 2.2); t.lineTo(0, .12); t.fill(); } s.fillStyle = b; s.beginPath(); s.moveTo(.3, .62); s.lineTo(4.5, .22); s.lineTo(4.5, .62); s.fill(); s.fillStyle = '#fff'; s.beginPath(); s.moveTo(.1, .64); s.lineTo(4.5, .16); s.lineTo(4.5, .21); s.lineTo(.3, .64); s.fill(); },
  bands(t, s, a, b) { const c = [b, '#f2b81c', b], z = [2.95, 3.22, 3.34], w = [.24, .08, .24]; c.forEach((k, i) => { t.fillStyle = s.fillStyle = k; t.fillRect(-1.2, z[i], 2.4, w[i]); s.fillRect(z[i], 0, w[i], 1.2); }); t.fillStyle = b; t.fillRect(-1.2, .55, 2.4, .12); t.fillStyle = '#f2b81c'; t.fillRect(-1.2, .7, 2.4, .04); },
  fade(t, s, a, b) { for (const g of [t, s]) { const v = g === t ? g.createLinearGradient(0, 1.4, 0, 4.5) : g.createLinearGradient(1.4, 0, 4.5, 0); v.addColorStop(0, a); v.addColorStop(.75, b); v.addColorStop(1, '#fff'); g.fillStyle = v; g.fillRect(-1.2, 0, 6, 5); g.fillStyle = a; for (let i = 0; i < 9; i++) { const p = 2.1 + i * .27, h = .16 - i * .014; if (g === t) g.fillRect(-1.2, p, 2.4, h); else { g.beginPath(); g.moveTo(p + .2, 0); g.lineTo(p + .2 + h, 0); g.lineTo(p + h - .2, 1.2); g.lineTo(p - .2, 1.2); g.fill(); } } } },
  splash(t, s, a, b) { let n = 7; const r = () => (n = (n * 16807) % 2147483647) / 2147483647, blob = (g, x, y, k) => { g.beginPath(); for (let i = 0; i <= 22; i++) { const v = i / 22 * 6.283, q = k * (i % 2 ? .55 + r() * .3 : .9 + r() * .7); g.lineTo(x + Math.cos(v) * q, y + Math.sin(v) * q * .8); } g.fill(); }; for (const g of [t, s]) { const L = g === s; for (let i = 0; i < 26; i++) { g.fillStyle = i % 3 === 0 ? '#fff' : i % 3 === 1 ? b : shade(b, .7); const p = 1.9 + r() * 2.7, q = L ? r() * .95 : -1.1 + r() * 2.2; blob(g, L ? p : q, L ? q : p, .05 + r() * .2); } g.fillStyle = b; g.beginPath(); if (L) { g.moveTo(4.6, 0); g.lineTo(3.3, 0); g.lineTo(3.7, .3); g.lineTo(2.9, .5); g.lineTo(3.6, .7); g.lineTo(3.1, 1.2); g.lineTo(4.6, 1.2); } else { g.moveTo(-1.2, 4.6); g.lineTo(-1.2, 3.4); g.lineTo(-.6, 3.8); g.lineTo(-.2, 3.1); g.lineTo(.2, 3.7); g.lineTo(.7, 3.2); g.lineTo(1.2, 3.6); g.lineTo(1.2, 4.6); } g.fill(); } },
  checks(t, s, a, b) { const q = .115; t.fillStyle = b; for (let y = 0; y < 14; y++) for (let x = -10; x < 10; x++) if ((x + y) & 1 && y * .8 < 10 - Math.abs(x) * .3 + ((x * 7) % 3)) t.fillRect(x * q, 4.5 - (y + 1) * q, q, q); t.fillRect(-.09, 0, .18, 2.2); s.fillStyle = b; for (let x = 0; x < 16; x++) for (let y = 0; y < 11; y++) if ((x + y) & 1 && x < 15 - Math.abs(y - 5) * .8) s.fillRect(4.5 - (x + 1) * q, y * q, q, q); s.beginPath(); s.moveTo(0, .52); s.lineTo(1.9, .58); s.lineTo(0, .66); s.fill(); },
};

// Returns two pictures: the roof view, and both sides stacked (left side on top).
export function paintScheme(driver, size) {
  const { look, color: a, color2: b } = driver, scheme = SCHEMES[look.livery]; if (!scheme) throw new Error('UnknownLivery: ' + look.livery); const top = canvas(size / 2, size), sides = canvas(size, size / 2), t = top.getContext('2d'), s = sides.getContext('2d'), dark = hex(a).reduce((x, y) => x + y) < 330, plate = dark || look.livery === 'fade' ? '#fff' : '#fff', ink = '#111';
  t.fillStyle = a; t.fillRect(0, 0, size, size); const T = size / LENGTH, X = size / 2 / WIDE; t.setTransform(X, 0, 0, T, size / 4, 0);
  const roundel = (g, x, y, r) => { g.fillStyle = plate; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.strokeStyle = ink; g.lineWidth = .012; g.stroke(); g.fillStyle = ink; g.font = `900 ${r * 1.5}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(look.number, x, y + r * .09); };
  const text = (g, w, x, y, h, c, max) => { g.fillStyle = c; g.font = `italic 900 ${h}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = h * .16; g.lineJoin = 'round'; g.strokeStyle = c === '#111' ? 'rgba(255,255,255,.85)' : 'rgba(0,0,0,.75)'; g.strokeText(w, x, y, max); g.fillText(w, x, y, max); };
  const Y = size / 4 / TALL, light = c => hex(c)[0] * .3 + hex(c)[1] * .6 + hex(c)[2] * .1 > 140, onA = light(a) ? '#111' : '#fff';
  for (const row of [0, 1]) {
    s.save(); s.beginPath(); s.rect(0, row * size / 4, size, size / 4); s.clip(); s.setTransform(1, 0, 0, 1, 0, 0); s.fillStyle = a; s.fillRect(0, row * size / 4, size, size / 4);
    row ? s.setTransform(-T, 0, 0, Y, size, size / 4) : s.setTransform(T, 0, 0, Y, 0, 0); scheme(t, s, a, b, row); s.setTransform(T, 0, 0, Y, 0, row * size / 4); const at = z => row ? LENGTH - z : z;
    roundel(s, at(2.12), .6, .17); text(s, look.text, at(2.72), .42, .1, onA, .62); text(s, driver.player ? 'YOU' : driver.name.toUpperCase(), at(2.12), .385, .055, onA, .4); s.restore();
  }
  roundel(t, .42, .98, .15);
  const tex = c => { const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; return x; };
  // Name and number across the tail, so you can tell who you are chasing
  const tail = canvas(512, 128), g = tail.getContext('2d'); g.fillStyle = '#fff'; g.strokeStyle = '#111'; g.lineJoin = 'round'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.beginPath(); g.roundRect(14, 14, 118, 100, 14); g.fill(); g.lineWidth = 5; g.stroke(); g.fillStyle = '#111'; g.font = `900 92px ${FONT}`; g.fillText(look.number, 73, 70, 100); g.fillStyle = '#fff'; g.lineWidth = 13; const word = driver.player ? look.text : driver.name.toUpperCase(); g.font = `italic 900 84px ${FONT}`; g.strokeText(word, 318, 68, 340); g.fillText(word, 318, 68, 340);
  return { top: tex(top), sides: tex(sides), tail: tex(tail) };
}

const inject = (src, find, put) => { if (!src.includes(find)) throw new Error('ShaderChunkMissing: ' + find); return src.replace(find, put); };
function byPosition(mat, uniforms, head, colour, after = '') {
  mat.onBeforeCompile = s => { Object.assign(s.uniforms, uniforms); s.vertexShader = inject(s.vertexShader, '#include <common>', '#include <common>\nattribute vec3 aCar; varying vec3 vCar, vCarN;'); s.vertexShader = inject(s.vertexShader, '#include <begin_vertex>', '#include <begin_vertex>\nvCar = aCar; vCarN = normal;'); s.fragmentShader = inject(s.fragmentShader, '#include <common>', '#include <common>\nvarying vec3 vCar, vCarN;\n' + head); s.fragmentShader = inject(s.fragmentShader, '#include <map_fragment>', colour); if (after) s.fragmentShader = inject(s.fragmentShader, '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + after); };
  mat.customProgramCacheKey = () => head.length + ':' + colour.length + ':' + after.length; return mat;
}
// Car paint: the scheme projected on, metallic flakes that sparkle up close, and a clear lacquer on top.
export function paintMaterial(scheme, { tier, own, low }) {
  const rich = tier === 5 && !low || tier === 4 && own && !low, base = { color: 0xffffff, vertexColors: true, envMapIntensity: tier === 3 ? 1.5 : 1.15 };
  const m = rich ? new THREE.MeshPhysicalMaterial({ ...base, roughness: .42, metalness: .3, clearcoat: 1, clearcoatRoughness: .035 }) : new THREE.MeshStandardMaterial({ ...base, roughness: tier === 3 ? .16 : .22, metalness: .3 });
  return byPosition(m, { uTop: { value: scheme.top }, uSides: { value: scheme.sides }, uTail: { value: scheme.tail } }, 'uniform sampler2D uTop, uSides, uTail; float fh(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }', `{
    vec2 tu = vec2((${(WIDE / 2).toFixed(3)} - vCar.x) / ${WIDE.toFixed(3)}, 1. - (${FRONT} - vCar.z) / ${LENGTH.toFixed(1)}); float along = (${FRONT} - vCar.z) / ${LENGTH.toFixed(1)}, high = clamp((${TALL.toFixed(1)} - vCar.y) / ${TALL.toFixed(1)}, .01, .99);
    vec2 su = vCar.x > 0. ? vec2(along, 1. - high * .5) : vec2(1. - along, .5 - high * .5); float w = smoothstep(.5, .72, abs(normalize(vCarN).x));
    vec3 pc = mix(texture2D(uTop, tu).rgb, texture2D(uSides, su).rgb, w); if (vCar.z < -1.4 && vCar.y < .84) { vec2 q = vec2((.56 - vCar.x) / 1.12, (vCar.y - .53) / .28); if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) { vec4 d = texture2D(uTail, q); pc = mix(pc, d.rgb, d.a * smoothstep(-.35, -.6, normalize(vCarN).z)); } } float gy = dot(pc, vec3(.3, .6, .1)); diffuseColor.rgb *= mix(vec3(gy), pc, .93) * .9; }`,
    rich ? `{ float near = clamp(1. - length(vViewPosition) / 11., 0., 1.); vec3 c = floor(vCar * 620.); normal = normalize(normal + (vec3(fh(c), fh(c + 7.), fh(c + 13.)) - .5) * .1 * near); }` : '');
}
// Lower panels and wings: woven carbon up close, satin black further back in time.
export function carbonMaterial({ tier, low }) {
  const m = new THREE.MeshStandardMaterial({ color: tier === 5 && !low ? 0xffffff : 0x0d0d0f, roughness: .74, metalness: 0, vertexColors: true, envMapIntensity: .7 }); if (tier < 5 || low) return m;
  return byPosition(m, {}, '', `{ vec3 an = abs(normalize(vCarN)); vec2 q = (an.y > an.x && an.y > an.z ? vCar.xz : an.x > an.z ? vCar.zy : vCar.xy) * 95.; vec2 i = floor(q), f = fract(q); float over = mod(i.x + i.y, 4.) < 2. ? 1. : 0.; float th = over > .5 ? sin(f.x * 3.1416) : sin(f.y * 3.1416);
    float fade = clamp(1.4 - length(fwidth(q)) * 1.1, 0., 1.); diffuseColor.rgb *= mix(vec3(.02), mix(vec3(.007), vec3(.05), th * (over > .5 ? 1. : .55)), fade); }`);
}

const white = g => { g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv'); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3)); return g; };
const join = (list, mat) => new THREE.Mesh(mergeGeometries(list.map(white)), mat), box = (w, h, d, x, y, z, rx = 0) => new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z);
// An aerofoil section stretched across the car
function blade(width, chord, thick, y, z, tilt, bow = 0) {
  const s = new THREE.Shape(), n = 14, up = [], dn = []; for (let i = 0; i <= n; i++) { const t = i / n, h = thick * 2.6 * (.2969 * Math.sqrt(t) - .126 * t - .3516 * t * t + .2843 * t ** 3 - .1015 * t ** 4) * 1.9, c = -.05 * Math.sin(Math.PI * t); up.push([t * chord, c * chord * 1.6 + h * .5]); dn.push([t * chord, c * chord * 1.6 - h * .8]); }
  up.forEach(([a, b], i) => i ? s.lineTo(a, b) : s.moveTo(a, b)); dn.reverse().forEach(([a, b]) => s.lineTo(a, b)); const g = new THREE.ExtrudeGeometry(s, { depth: width, steps: 8, bevelEnabled: false }).translate(0, 0, -width / 2).rotateY(Math.PI / 2).rotateX(-tilt); const p = g.attributes.position; if (bow) for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + bow * (1 - (p.getX(i) / width * 2) ** 2)); g.translate(0, y, z); g.computeVertexNormals(); return g;
}
const plate = (x, pts, thick = .018) => { const s = new THREE.Shape(pts.map(p => new THREE.Vector2(-p[0], p[1]))); return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2).rotateY(Math.PI / 2).translate(x, 0, 0); };
export function buildWing(kind, carbon, paint) {
  const g = new THREE.Group(), both = f => [f(1), f(-1)];
  switch (kind) {
    case 'duck': g.add(join([blade(1.5, .34, .05, .935, -1.62, .34, .03)], paint)); break;
    case 'lip': g.add(join([blade(1.62, .2, .035, .925, -1.74, .28, .025)], carbon)); break;
    case 'swan': g.add(join([blade(1.86, .34, .05, 1.27, -1.72, .13), blade(1.86, .13, .028, 1.335, -2.03, .5), ...both(s => plate(s * .94, [[-1.62, 1.12], [-1.66, 1.38], [-2.2, 1.42], [-2.2, 1.1]])), ...both(s => plate(s * .42, [[-1.38, .93], [-1.62, .9], [-1.72, 1.12], [-1.82, 1.295], [-1.96, 1.31], [-1.96, 1.27], [-1.86, 1.25], [-1.79, 1.14], [-1.66, 1.02], [-1.5, 1.0]], .022))], carbon)); break;
    case 'tall': g.add(join([blade(1.92, .4, .055, 1.36, -1.7, .2), ...both(s => plate(s * .55, [[-1.45, .92], [-1.75, .88], [-1.98, 1.36], [-1.74, 1.36]], .03))], carbon), join(both(s => plate(s * .97, [[-1.58, 1.18], [-1.64, 1.52], [-2.22, 1.56], [-2.22, 1.14]], .02)), paint)); break;
    case 'twin': g.add(join([blade(1.7, .26, .04, 1.1, -1.75, .12), blade(1.7, .2, .035, 1.24, -1.88, .3), ...both(s => plate(s * .5, [[-1.5, .92], [-1.7, .88], [-2, 1.24], [-1.86, 1.26]], .024))], carbon), join(both(s => plate(s * .86, [[-1.66, .98], [-1.7, 1.32], [-2.14, 1.34], [-2.14, .98]], .02)), paint)); break;
    default: throw new Error('UnknownWing: ' + kind);
  }
  return g;
}
export function buildTrim(carbon, metal, tier) {
  const g = new THREE.Group(), fins = [-.62, -.31, 0, .31, .62].map(x => plate(x, [[-1.5, .12], [-1.5, .24], [-1.96, .3], [-2, .15]], .016)), splitter = new THREE.Shape(); splitter.moveTo(-.98, 1.98); splitter.quadraticCurveTo(-.9, 2.5, -.4, 2.56); splitter.lineTo(.4, 2.56); splitter.quadraticCurveTo(.9, 2.5, .98, 1.98); splitter.lineTo(-.98, 1.98);
  g.add(join([...fins, new THREE.ExtrudeGeometry(splitter, { depth: .022, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, .125, 0), box(1.36, .02, .4, 0, .13, -1.72, -.06), ...[1, -1].map(s => plate(s * 1.07, [[.95, .1], [.95, .15], [-.75, .17], [-.8, .1]], .03))], carbon));
  if (tier > 3) for (const x of [-.36, .36]) { const p = new THREE.Mesh(new THREE.LatheGeometry([[.05, 0], [.05, .13], [.058, .135], [.064, .13], [.064, 0]].map(q => new THREE.Vector2(...q)), 20).rotateX(-Math.PI / 2).translate(x, .36, -1.88), metal); g.add(p); } return g;
}
export function buildRim(kind, face, dark, tier) {
  const g = new THREE.Group(), q = tier === 3 ? 18 : 36, lathe = (p, m) => { const x = white(new THREE.LatheGeometry(p.map(v => new THREE.Vector2(...v)), q).rotateZ(-Math.PI / 2)); x.computeVertexNormals(); return new THREE.Mesh(x, m); }, out = .118, R = .262;
  g.add(lathe([[R, -.12], [R - .012, -.1], [R - .02, .06], [R - .008, out], [R + .004, out + .008], [R + .006, out - .004]], face), lathe([[.0, -.02], [.1, -.02], [R - .02, -.06]], dark));
  const spoke = (w0, w1, a, twist = 0, r0 = .035, r1 = R - .012) => { const s = new THREE.Shape(); s.moveTo(-w0 / 2, r0); s.lineTo(w0 / 2, r0); s.lineTo(w1 / 2 + twist, r1); s.lineTo(-w1 / 2 + twist, r1); const e = new THREE.ExtrudeGeometry(s, { depth: .026, bevelEnabled: tier > 3, bevelSize: .004, bevelThickness: .004, bevelSegments: 1 }).rotateY(Math.PI / 2), p = e.attributes.position; for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) + .068 + .04 * (Math.hypot(p.getY(i), p.getZ(i)) / R) ** 2); return e.rotateX(a); }, list = [];
  const N = { ten: 10, five: 5, mesh: 14, dish: 1 }[kind]; if (!N) throw new Error('UnknownRim: ' + kind); for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2; if (kind === 'five') list.push(spoke(.07, .1, a)); else if (kind === 'ten') list.push(spoke(.026, .03, a)); else if (kind === 'mesh') list.push(spoke(.014, .014, a, .055), spoke(.014, .014, a, -.055)); }
  if (kind === 'dish') { g.add(lathe([[.0, .1], [.06, .098], [.2, .112], [R - .03, .12], [R - .012, .112]], face)); for (let i = 0; i < 12; i++) list.push(new THREE.BoxGeometry(.012, .05, .012).translate(.118, .2, 0).rotateX(i / 12 * 6.283)); }
  list.push(new THREE.CylinderGeometry(.045, .05, .05, 16).rotateZ(-Math.PI / 2).translate(.085, 0, 0)); const m = join(list, kind === 'dish' ? dark : face); m.geometry.computeVertexNormals(); g.add(m); return g;
}
let letters = null;
export function tyreLettering() {
  if (letters) return letters; const c = canvas(1024, 48), g = c.getContext('2d'); g.fillStyle = '#e8c81c'; g.font = `900 44px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const x of [256, 768]) g.fillText('HALDEN', x, 27, 230); g.fillStyle = 'rgba(232,200,28,.8)'; for (const x of [0, 512]) for (const o of [-130, 90]) g.fillRect((x + o + 1024) % 1024, 21, 44, 6);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; const P = [], U = [], I = [], n = 64; for (let i = 0; i <= n; i++) { const a = i / n * 6.28319; for (const [r, x, v] of [[.292, .1435, 0], [.336, .139, 1]]) { P.push(x, Math.cos(a) * r, -Math.sin(a) * r); U.push(i / n, v); } if (i < n) I.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); G.setIndex(I); G.computeVertexNormals(); letters = new THREE.Mesh(G, new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: .8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false })); return letters;
}
