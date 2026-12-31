// Shader tricks, one group per era. Three.js does the basics; these add each era's signature.
import * as THREE from 'three';

const swap = (src, find, put) => { if (!src.includes(find)) throw new Error('ShaderChunkMissing: ' + find); return src.replace(find, put); };

// 1997: corners snap to a coarse grid, textures swim, colours are dithered down to 15 bits.
export function wobble(mat) {
  mat.onBeforeCompile = s => {
    s.vertexShader = swap(s.vertexShader, '#include <common>', '#include <common>\nvarying float vAff;');
    s.vertexShader = swap(s.vertexShader, '#include <project_vertex>', `#include <project_vertex>
      vAff = max(gl_Position.w, 2.5);
      if (gl_Position.w > .1) { vec2 g = vec2(190., 120.); gl_Position.xy = floor(gl_Position.xy / gl_Position.w * g + .5) / g * gl_Position.w; }
      #ifdef USE_MAP
        vMapUv *= vAff;
      #endif`);
    s.fragmentShader = swap(s.fragmentShader, '#include <common>', '#include <common>\nvarying float vAff;');
    s.fragmentShader = swap(s.fragmentShader, '#include <map_fragment>', `#ifdef USE_MAP
      vec4 texel = texture2D(map, vMapUv / vAff); diffuseColor *= texel;
      #endif`);
    s.fragmentShader = swap(s.fragmentShader, '#include <dithering_fragment>', DITHER);
  };
  return mat;
}
const DITHER = `
  { ivec2 q = ivec2(gl_FragCoord.xy) & 3; int k = (q.x ^ q.y) * 4 + q.y * 2 + (q.x & 1);
    float b = fract(float((q.x & 1) * 8 + ((q.x ^ q.y) & 1) * 4 + ((q.x >> 1) & 1) * 2 + (((q.x ^ q.y) >> 1) & 1)) / 16.) - .47;
    gl_FragColor.rgb = floor(gl_FragColor.rgb * 31. + b + .5) / 31.; }`;

const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return vn(p)*.5+vn(p*2.03+7.)*.28+vn(p*4.1+3.)*.22;}`;

// 2011 onwards: scanned asphalt with a rubbered racing line, worn paint and (if wet) standing water.
export function roadSurface(mat, { width, wet, cracks, tint }) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uCracks: { value: cracks }, uW: { value: width }, uWet: { value: wet }, uTint: { value: tint } });
    s.vertexShader = swap(s.vertexShader, '#include <common>', '#include <common>\nattribute float aLine; attribute float aLat; attribute float aRun; varying vec3 vR; varying vec3 vWp;');
    s.vertexShader = swap(s.vertexShader, '#include <begin_vertex>', '#include <begin_vertex>\nvR = vec3(aLat, aLine, aRun); vWp = position;');
    s.fragmentShader = swap(s.fragmentShader, '#include <common>', '#include <common>\nuniform sampler2D uCracks; uniform float uW, uWet; uniform vec3 uTint; varying vec3 vR; varying vec3 vWp; float gPud = 0., gPaint = 0., gRub = 0.;' + NOISE);
    s.fragmentShader = swap(s.fragmentShader, '#include <map_fragment>', `
      vec3 a1 = texture2D(map, vMapUv).rgb, a2 = texture2D(map, vMapUv * .31 + .37).rgb;
      float cr = texture2D(uCracks, vWp.xz * .052).g, big = fb(vWp.xz * .045), mid = fb(vWp.xz * .9);
      vec3 base = (a1 * .6 + a2 * .55) * uTint * (.72 + .5 * big) * (.88 + .24 * mid);
      base *= mix(1., smoothstep(.02, .16, cr), .55 * smoothstep(.45, .7, big));
      gRub = smoothstep(2.6, .2, abs(vR.y)) * (.55 + .45 * vn(vec2(vR.x * 3., vR.z * .05)));
      base *= 1. - .42 * gRub;
      float seam = smoothstep(.05, .0, abs(vR.x - .1)); base *= 1. - seam * .35;
      float edge = uW - .5, wear = smoothstep(.2, .55, fb(vWp.xz * 2.3) + .18);
      gPaint = smoothstep(.09, .06, abs(abs(vR.x) - edge)) * wear;
      base = mix(base, vec3(.62), gPaint * .9);
      gPud = uWet * smoothstep(.47, .56, fb(vWp.xz * .11 + 3.) + .05 * abs(vR.x) / uW);
      base *= mix(1., .5, uWet) * mix(1., .62, gPud);
      diffuseColor.rgb *= base;`);
    s.fragmentShader = swap(s.fragmentShader, '#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      roughnessFactor = mix(roughnessFactor, .62, gRub * .6); roughnessFactor = mix(roughnessFactor, .5, gPaint);
      roughnessFactor = mix(roughnessFactor, .3, uWet * .9); roughnessFactor = mix(roughnessFactor, .03, gPud);`);
    s.fragmentShader = swap(s.fragmentShader, '#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      normal = normalize(mix(normal, nonPerturbedNormal, clamp(gPud + uWet * .35, 0., 1.)));`);
  };
  return mat;
}

// Ground: two scanned surfaces blended by noise, with a worn gravel edge beside the road.
export function landSurface(mat, { tex2, tint, tint2, edge, scale, soft, cliff, bands, snow }) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uT2: { value: tex2 }, uC1: { value: tint }, uC2: { value: tint2 }, uE: { value: edge }, uCliff: { value: cliff } });
    s.vertexShader = swap(s.vertexShader, '#include <common>', '#include <common>\nattribute float aOut; varying float vOut; varying vec3 vWp; varying vec3 vUp;');
    s.vertexShader = swap(s.vertexShader, '#include <begin_vertex>', '#include <begin_vertex>\nvOut = aOut; vWp = position; vUp = normal;');
    s.fragmentShader = swap(s.fragmentShader, '#include <common>', '#include <common>\nuniform sampler2D uT2; uniform vec3 uC1, uC2, uE; uniform sampler2D uCliff; varying float vOut; varying vec3 vWp; varying vec3 vUp;' + NOISE);
    s.fragmentShader = swap(s.fragmentShader, '#include <map_fragment>', `
      vec2 w = vWp.xz * ${scale.toFixed(3)}; float n = fb(vWp.xz * .028), m = fb(vWp.xz * .35);
      vec3 g1 = texture2D(map, w).rgb * .6 + texture2D(map, w * .23 + .4).rgb * .5, g2 = texture2D(uT2, w * .8).rgb * .6 + texture2D(uT2, w * .19).rgb * .5;
      vec3 g = mix(g1 * uC1, g2 * uC2, smoothstep(.42, .62, n * .7 + m * .35));
      g *= .62 + .6 * fb(vWp.xz * .011 + 5.) + .22 * m;
      float worn = smoothstep(${soft.toFixed(1)}, .0, vOut + (m - .5) * 2.4);
      g = mix(g, uE * (.55 + .75 * dot(texture2D(uT2, w * 1.7).rgb, vec3(.5))), worn);
      ${cliff ? `vec3 up = normalize(vUp); float steep = smoothstep(.93, .8, up.y + (m - .5) * .12) * smoothstep(14., 26., vOut); vec2 side = abs(up.x) > abs(up.z) ? vWp.zy : vWp.xy;
      vec3 rk = texture2D(uCliff, side * .055).rgb * .7 + texture2D(uCliff, side * .013 + .3).rgb * .6; float bed = vWp.y * .32 + fb(vWp.xz * .02) * 3.;
      rk *= mix(vec3(1.), mix(vec3(1.25, .82, .6), vec3(1.05, 1., .9), smoothstep(.3, .7, vn(vec2(bed, 3.)))) * (.75 + .5 * vn(vec2(bed * 2.7, 9.))), ${bands.toFixed(2)}); g = mix(g, rk, steep);` : ''}
      ${snow ? 'float cold = smoothstep(46., 68., vWp.y + (n - .5) * 46. + (m - .5) * 10.) * smoothstep(.62, .84, normalize(vUp).y); g = mix(g, vec3(.8, .84, .9) * (.86 + .2 * m), cold);' : ''}
      diffuseColor.rgb *= g;`);
  };
  return mat;
}

// Photo trees that always turn to face you, lit as if they were round.
// Closer than `near` metres they give way to solid trees (trees3d.js).
export function billboard(mat, lit, near = 0) {
  const vert = `
    vec3 root = vec3(aInst.xyz); vec3 toCam = cameraPosition - root; vec2 f = normalize(toCam.xz + 1e-4); vec3 rt = vec3(f.y, 0., -f.x);
    vec3 transformed = root + rt * position.x * aSize.x * aSize.z + vec3(0., position.y * aSize.y, 0.);
    transformed.xz += rt.xz * sin(uTime * 1.3 + root.x) * .012 * aSize.y * position.y * position.y;`;
  mat.onBeforeCompile = s => {
    s.uniforms.uTime = TIME; s.uniforms.uGlow = GLOW; s.uniforms.uEye = EYE;
    s.vertexShader = swap(s.vertexShader, '#include <common>', '#include <common>\nattribute vec4 aInst; attribute vec3 aSize; attribute vec3 aTint; attribute float aCell; uniform float uTime; uniform vec3 uEye; varying float vFar; varying vec3 vTint; varying vec2 vQ;');
    s.vertexShader = swap(s.vertexShader, '#include <uv_vertex>', `#include <uv_vertex>
      vTint = aTint; vQ = position.xy;
      #ifdef USE_MAP
        vMapUv = vec2((mod(aCell, 5.) + position.x + .5) / 5., (position.y + (aCell < 5. ? 1. : 0.)) * .5 * .996 + .002);
      #endif`);
    s.vertexShader = swap(s.vertexShader, '#include <begin_vertex>', vert + (near ? `\nvFar = smoothstep(${near - 3}., ${near + 3}., distance(root.xz, uEye.xz)); if (vFar <= 0.) transformed = root;` : '\nvFar = 1.;'));
    if (lit) {
      s.vertexShader = swap(s.vertexShader, '#include <beginnormal_vertex>', `vec3 fN = normalize(vec3(cameraPosition.x - aInst.x, 0., cameraPosition.z - aInst.z)); vec3 rN = vec3(fN.z, 0., -fN.x);
        vec3 objectNormal = normalize(rN * position.x * 2.2 * aSize.z + vec3(0., (position.y - .45) * 1.6 + .35, 0.) + fN * .55);`);
    }
    s.fragmentShader = swap(s.fragmentShader, '#include <common>', '#include <common>\nvarying float vFar; varying vec3 vTint; varying vec2 vQ;');
    s.fragmentShader = swap(s.fragmentShader, '#include <map_fragment>', `if (vFar < 1. && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) >= vFar) discard; vec4 tx = texture2D(map, vMapUv); diffuseColor *= vec4(tx.rgb * vTint * (.62 + .5 * vQ.y), tx.a);`);
    if (lit) s.fragmentShader = swap(s.fragmentShader, '#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uGlow;').replace('varying vec2 vQ;', 'varying vec2 vQ; uniform vec3 uGlow;');
  };
  mat.customProgramCacheKey = () => 'billboard' + !!lit + near;
  return mat;
}
export const TIME = { value: 0 }, EYE = { value: new THREE.Vector3() }; // seconds, and where the viewer is
export const GLOW = { value: new THREE.Vector3() }; // light passing through leaves

// Real blades of grass that follow the camera, standing on the same land as everything else.
export function grassField({ count, size, height, origin, span, colors, clear, tall }) {
  const g = new THREE.InstancedBufferGeometry(), pos = [], n = 5;
  for (let b = 0; b < n; b++) { const a = b * 2.4, r = .02 + .16 * ((b * 7) % n) / n, x = Math.cos(a) * r, z = Math.sin(a) * r, w = .017, h = .6 + .4 * ((b * 3) % n) / n, dx = Math.sin(a * 3) * .13, dz = Math.cos(a * 5) * .13, sx = Math.cos(a * 1.7) * w, sz = Math.sin(a * 1.7) * w; pos.push(x - sx, 0, z - sz, x + sx, 0, z + sz, x + dx, h, z + dz); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); const off = new Float32Array(count * 4); for (let i = 0; i < count; i++) { off[i * 4] = Math.random() * size; off[i * 4 + 1] = Math.random() * size; off[i * 4 + 2] = Math.random(); off[i * 4 + 3] = Math.random(); }
  g.setAttribute('aOff', new THREE.InstancedBufferAttribute(off, 4)); g.instanceCount = count;
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uCam: { value: new THREE.Vector3() }, uSize: { value: size }, uH: { value: null }, uO: { value: origin }, uSpan: { value: span }, uA: { value: colors[0] }, uB: { value: colors[1] }, uLight: { value: new THREE.Vector3(1, 1, 1) }, uClear: { value: clear }, uTall: { value: tall }, uTime: TIME }]),
    vertexShader: `attribute vec4 aOff; uniform vec3 uCam; uniform float uSize, uClear, uTall, uTime; uniform sampler2D uH; uniform vec2 uO, uSpan; varying float vY; varying float vR;
      #include <fog_pars_vertex>
      ${NOISE}
      vec2 land(vec2 p) { vec2 sz = vec2(textureSize(uH, 0)), q = clamp((p - uO) / uSpan, 0., 1.) * (sz - 1.); ivec2 i = ivec2(floor(q)); vec2 f = fract(q); ivec2 mx = ivec2(sz) - 1;
        vec2 a = texelFetch(uH, i, 0).rg, b = texelFetch(uH, min(i + ivec2(1, 0), mx), 0).rg, c = texelFetch(uH, min(i + ivec2(0, 1), mx), 0).rg, d = texelFetch(uH, min(i + ivec2(1), mx), 0).rg; return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
      void main() { vec2 p = aOff.xy + floor((uCam.xz - aOff.xy) / uSize + .5) * uSize; vec2 l = land(p); float dist = distance(p, uCam.xz), patchy = fb(p * .22);
        float s = smoothstep(uSize * .5, uSize * .3, dist) * smoothstep(uClear, uClear + 1.2, l.y + (patchy - .5) * 2.2) * (.5 + aOff.z * .8) * (.35 + patchy * 1.3); vY = position.y; vR = aOff.w;
        vec3 q = position; q.xz *= 1.6; float a = aOff.w * 6.28; q.xz = mat2(cos(a), -sin(a), sin(a), cos(a)) * q.xz; q.y *= uTall * s; q.xz *= step(.02, s) * (1. + dist * .035); q.x += sin(uTime * 2. + p.x * .4 + p.y * .3) * .05 * q.y;
        vec4 mvPosition = viewMatrix * vec4(p.x + q.x, l.x + q.y - .02, p.y + q.z, 1.); gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform vec3 uA, uB, uLight; varying float vY; varying float vR;
      #include <common>
      #include <fog_pars_fragment>
      void main() { vec3 c = mix(uA, uB, vR) * (.28 + .95 * vY); gl_FragColor = vec4(c * uLight, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  m.uniforms.uH.value = height; m.uniforms.uTime = TIME; const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; return mesh;
}

// Smoke, fire and sparks: one draw call of camera-facing squares.
export class ParticleCloud {
  constructor(max, look) {
    this.max = max; this.look = look; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.p = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); g.setAttribute('aP', this.p); g.setAttribute('aC', this.c); this.g = g;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: { uLook: { value: look } },
      vertexShader: 'attribute vec4 aP, aC; varying vec2 vU; varying vec4 vC; void main(){ vU = position.xy + .5; vec4 m = viewMatrix * vec4(aP.xyz, 1.); vC = aC * smoothstep(1.5, 6., -m.z); m.xy += position.xy * aP.w; gl_Position = projectionMatrix * m; }',
      fragmentShader: `varying vec2 vU; varying vec4 vC; uniform float uLook; ${NOISE}
        void main(){ vec2 q = vU - .5; float d = length(q) * 2., a;
          if (uLook < 1.5) { a = step(abs(q.x) + abs(q.y), .5); if (vC.a > .01 && mod(floor(gl_FragCoord.x) + floor(gl_FragCoord.y), 2.) > .5) discard; }
          else if (uLook < 2.5) { vec2 z = floor(vU * 12.) / 12. - .46; a = step(length(z) * 2. + vn(vU * 6.) * .4, 1.) * .8; }
          else { float n = fb(vU * 3.2 + vC.b * 9.); a = smoothstep(1., .1, d + (n - .5) * .9); }
          if (a < .01) discard; vec3 col = vC.rgb; float al = abs(vC.a); if (dot(vC, vec4(1.)) < .003) discard; gl_FragColor = vec4(col * a * (al > 0. ? al : 1.), a * al);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  update(parts, light) {
    const L = this.look, bright = L >= 4 ? 2.6 : .55, puffy = L === 1 ? .55 : L === 2 ? .7 : 1; let n = 0;
    for (const p of parts) {
      if (n >= this.max) break; const f = 1 - p.life / p.max; let r, g, b, a, s = p.size * puffy;
      switch (p.kind) {
        case 'fire': r = bright * (1 - f * .6); g = bright * .55 * (1 - f) ** 1.4; b = bright * .16 * (1 - f) ** 3; a = 0; s *= .7 + f * 1.1; r *= 1 - f; break;
        case 'nitro': r = bright * .1 * (1 - f); g = bright * .3 * (1 - f); b = bright * .8 * (1 - f); a = 0; break;
        case 'spark': r = bright * (1 - f * .5); g = bright * .7 * (1 - f); b = bright * .25 * (1 - f); a = 0; s *= .5; break;
        case 'trail': r = g = b = .62 * light; a = .4 * (1 - f); s *= .6 + f * 1.6; break;
        case 'spray': r = g = b = .75 * light; a = .3 * (1 - f); s *= .8 + f * 2.2; break;
        case 'dust': r = .62 * light; g = .5 * light; b = .36 * light; a = .45 * (1 - f); s *= .8 + f * 1.8; break;
        case 'tyre': r = g = b = .7 * light; a = .32 * (1 - f); s *= .8 + f * 2; break;
        default: r = g = b = .16 * light; a = .6 * (1 - f); s *= .8 + f * 1.6;
      }
      this.p.array.set([p.x, Math.max(p.y, 0) + s * .2, p.z, s], n * 4); this.c.array.set([r, g, b, a], n * 4); n++;
    }
    this.g.instanceCount = n; this.p.needsUpdate = this.c.needsUpdate = true;
  }
}

// The film look: glow, tone curve, colour grade, speed blur, vignette and grain.
export class FilmPass {
  constructor(renderer, era) {
    this.r = renderer; this.era = era; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.scene = new THREE.Scene(); this.scene.add(this.quad); this.quad.frustumCulled = false;
    const vs = 'varying vec2 vU; void main(){ vU = uv; gl_Position = vec4(position.xy, 0., 1.); }', M = (u, fs) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: vs, fragmentShader: 'varying vec2 vU;' + fs, depthTest: false, depthWrite: false, toneMapped: false });
    this.down = M({ t: { value: null }, px: { value: new THREE.Vector2() }, cut: { value: 0 } }, 'uniform sampler2D t; uniform vec2 px; uniform float cut; void main(){ vec3 c = vec3(0.); for (int x=-1;x<=1;x++) for (int y=-1;y<=1;y++) c += min(texture2D(t, vU + vec2(x,y) * px * 1.4).rgb, vec3(30.)); c /= 9.; if (cut > 0.) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(cut, cut * 2.2, l); } gl_FragColor = vec4(c, 1.); }');
    this.up = M({ t: { value: null }, px: { value: new THREE.Vector2() } }, 'uniform sampler2D t; uniform vec2 px; void main(){ vec3 c = texture2D(t, vU).rgb * 4.; c += texture2D(t, vU + px * vec2(1.,1.)).rgb + texture2D(t, vU + px * vec2(-1.,1.)).rgb + texture2D(t, vU + px * vec2(1.,-1.)).rgb + texture2D(t, vU - px).rgb; c += 2. * (texture2D(t, vU + px * vec2(1.4,0.)).rgb + texture2D(t, vU - px * vec2(1.4,0.)).rgb + texture2D(t, vU + px * vec2(0.,1.4)).rgb + texture2D(t, vU - px * vec2(0.,1.4)).rgb); gl_FragColor = vec4(c / 16., 1.); }'); this.up.blending = THREE.AdditiveBlending; this.up.transparent = true;
    this.mix = M({ t: { value: null }, b: { value: null }, speed: { value: 0 }, time: { value: 0 }, exposure: { value: 1 }, hit: { value: 0 }, aspect: { value: 1.7 } }, `uniform sampler2D t, b; uniform float speed, time, exposure, hit, aspect;
      vec3 aces(vec3 v){ v = mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777) * v; v = (v * (v + .0245786) - .000090537) / (v * (.983729 * v + .4329510) + .238081); return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602) * v, 0., 1.); }
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
      void main(){ vec2 c = vU - vec2(.5, .56); float r2 = dot(c * vec2(aspect, 1.), c * vec2(aspect, 1.)); vec3 col = vec3(0.); float amt = speed * ${era === 9 ? '.085' : '.022'} * smoothstep(.02, .55, r2), j = h(vU * 731. + time);
        const int S = ${era === 9 ? 9 : 5}; for (int i = 0; i < S; i++) col += min(texture2D(t, vU - c * amt * (float(i) + j) / float(S)).rgb, vec3(40.)); col /= float(S);
        vec3 bl = texture2D(b, vU).rgb; col += bl * ${era === 9 ? '.5' : '.1'}; col *= exposure;
        ${era === 9 ? `col = aces(col * 1.35); float l = dot(col, vec3(.3,.6,.1)); col = mix(vec3(l), col, .72); col = mix(col * vec3(.86,1.,1.1), col * vec3(1.12,1.01,.84), smoothstep(.12, .7, l)); col = smoothstep(vec3(-.015), vec3(.98), col);` : `col = aces(col * 1.12);`}
        col *= 1. - ${era === 9 ? '.62' : '.3'} * smoothstep(.18, .95, r2); col = mix(col, vec3(.75,.06,.02), hit * .13 * smoothstep(.12, .6, r2));
        col = pow(col, vec3(1. / 2.2)); col += (h(vU * 911. + time * 1.7) - .5) * ${era === 9 ? '.035' : '.016'}; gl_FragColor = vec4(col, 1.); }`);
  }
  size(w, h, samples) {
    this.free(); const o = { type: THREE.HalfFloatType, depthBuffer: false }; this.w = w; this.h = h; this.main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples }); this.chain = []; for (let i = 1; i <= 5; i++) { const W = Math.max(2, w >> i + 1), H = Math.max(2, h >> i + 1); this.chain.push(new THREE.WebGLRenderTarget(W, H, o)); }
    this.mix.uniforms.aspect.value = w / h;
  }
  blit(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }
  run({ speed, time, exposure, hit }) {
    let src = this.main; this.r.autoClear = false;
    for (const c of this.chain) { this.down.uniforms.t.value = src.texture; this.down.uniforms.px.value.set(1 / src.width, 1 / src.height); this.down.uniforms.cut.value = src === this.main ? 1.1 : 0; this.blit(this.down, c); src = c; }
    for (let i = this.chain.length - 1; i > 0; i--) { const a = this.chain[i], b = this.chain[i - 1]; this.up.uniforms.t.value = a.texture; this.up.uniforms.px.value.set(1 / a.width, 1 / a.height); this.blit(this.up, b); }
    const u = this.mix.uniforms; u.t.value = this.main.texture; u.b.value = this.chain[0].texture; u.speed.value = speed; u.time.value = time % 10; u.exposure.value = exposure; u.hit.value = hit; this.blit(this.mix, null); this.r.autoClear = true;
  }
  free() { this.main?.dispose(); this.chain?.forEach(c => c.dispose()); }
}

// Light worked out ahead of time in Blender: how much sky, and how much sunlight bounced off buildings, reaches each spot.
// `map` is a view from above; walls read it just in front of themselves and brighten as they rise clear of the street.
export function bakedLight(mat, map, box) {
  if (mat.userData.baked) return; mat.userData.baked = true; const before = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    before.call(mat, s, r); Object.assign(s.uniforms, { uBaked: { value: map }, uBox: { value: new THREE.Vector4(...box) } });
    s.fragmentShader = swap(s.fragmentShader, '#include <common>', '#include <common>\nuniform sampler2D uBaked; uniform vec4 uBox;');
    s.fragmentShader = swap(s.fragmentShader, '#include <lights_fragment_maps>', `#include <lights_fragment_maps>
      { vec3 wp = cameraPosition - vViewPosition * mat3(viewMatrix), wn = nonPerturbedNormal * mat3(viewMatrix); vec2 q = (wp.xz + wn.xz * 2.2 - uBox.xy) / (uBox.zw - uBox.xy);
        vec3 b = texture2D(uBaked, vec2(q.x, 1. - q.y)).rgb; b = mix(b * b * 1.5, vec3(1.), smoothstep(0., 24., wp.y) * .85); if (min(q.x, q.y) < 0. || max(q.x, q.y) > 1.) b = vec3(1.);
        #if defined( RE_IndirectDiffuse )
          irradiance *= b; iblIrradiance *= b;
        #endif
        #if defined( RE_IndirectSpecular )
          radiance *= mix(vec3(1.), b, .7);
        #endif
      }`);
  }; const key = mat.customProgramCacheKey; mat.customProgramCacheKey = () => key.call(mat) + before.toString() + 'baked'; mat.needsUpdate = true;
}
