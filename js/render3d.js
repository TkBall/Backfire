// Eras 6 to 10: real 3D. This file owns the camera, sky, lights and per-frame updates.
import * as THREE from 'three';
import { seatOf } from './shapes.js';
import { THEMES, makeProbe, fbm } from './scenery.js';
import { SKIES } from './skies.js';
import { Damage } from './damage3d.js';
import { World, loadTextures, col } from './build3d.js';
import { boxCar, modelCar } from './cars3d.js';
import { ParticleCloud, FilmPass, TIME, GLOW, bakedLight, EYE } from './shaders3d.js';
import { canvas, PICKUP_COLOR } from './sprites.js';
import { REDLINE } from './gearbox.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export class WorldRenderer {
  constructor(screen, race, fx, { quality = 'high' } = {}) { Object.assign(this, { screen, race, fx, quality, T: race.T, tier: race.era.id - 5, time: 0, slow: 0, scale: 1 }); this.inside = this.tier === 5; }

  async init(progress = () => {}) {
    const tier = this.tier, low = this.quality === 'low', theme = this.theme = THEMES[this.T.def.theme], sky = this.sky = SKIES[this.T.def.sky];
    const R = this.R = new THREE.WebGLRenderer({ canvas: this.screen, antialias: tier === 3, powerPreference: 'high-performance' });
    if (tier === 3) { R.toneMapping = THREE.NoToneMapping; }
    if (tier >= 4) { R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap; }
    this.S = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(62, 1, .06, 5200);
    progress(.1, 'Loading surfaces'); const tex = this.tex = await loadTextures(tier, theme, sky.file, Math.min(8, R.capabilities.getMaxAnisotropy()), low);
    progress(.4, 'Raising the sky'); await this.makeSky();
    progress(.5, 'Laying the circuit'); await new Promise(r => setTimeout(r)); this.world = new World(this.T, theme, tier, tex, makeProbe(this.T), sky).build(); this.S.add(this.world.group);
    progress(.75, 'Building cars'); await this.makeCars(); this.makeThings(); this.makeLights();
    this.cloud = new ParticleCloud(420, tier); this.S.add(this.cloud.mesh); if (tier >= 3) this.makeSkids(); if (tier >= 4) this.film = new FilmPass(R, this.race.era.id);
    if (tier >= 3) this.damage = new Damage(this.S, this.race, this.cars, tier);
    if (tex.baked) this.S.traverse(o => { for (const m of [o.material].flat()) if (m?.isMeshStandardMaterial) bakedLight(m, tex.baked, [-60, -60, 1164, 681]); });
    this.resize(); this.snapCamera(); progress(.95, 'Warming up'); R.compile(this.S, this.cam); progress(1, 'Ready');
  }

  // ── Sky, haze and reflections
  async makeSky() {
    const { tier, theme, sky, S, R } = this, flat = tier <= 2, haze = flat ? col(theme.horizon) : new THREE.Color(...sky.haze); this.haze = haze;
    const u = { uTop: { value: col(theme.sky) }, uHz: { value: col(theme.horizon) }, uMap: { value: null }, uHaze: { value: haze }, uGain: { value: tier === 3 ? .95 : 1 }, uGround: { value: col(theme.ground, .32) }, uEnv: { value: 0 } };
    if (tier >= 2) { let t = await new THREE.TextureLoader().loadAsync(`tex/sky_${sky.file}.jpg`); if (tier === 2) { const c = canvas(256, 64), g = c.getContext('2d'); g.drawImage(t.image, 0, 0, 256, 64); t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; } else { t.minFilter = THREE.LinearFilter; } t.generateMipmaps = false; t.wrapS = THREE.RepeatWrapping; u.uMap.value = t; }
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: u, vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.); gl_Position.z = gl_Position.w * .99999; }',
      fragmentShader: `varying vec3 vD; uniform vec3 uTop, uHz, uHaze, uGround; uniform sampler2D uMap; uniform float uGain, uEnv;
        void main(){ vec3 d = normalize(vD); vec3 c; float h = d.y;
          ${tier === 1 ? 'float b = floor(clamp(h * 2.2, 0., 1.) * 9.) / 9.; c = mix(uHz, uTop, b);' : `vec2 q = vec2(atan(d.z, d.x) / 6.2831853 + .5, clamp(asin(clamp(h, 0., 1.)) / 1.5707963, .004, .996)); vec3 e = texture2D(uMap, q).rgb; ${tier <= 3 ? 'c = mix(e * e * 1.02, uTop * (.35 + e.b * 1.1), .35); c = mix(uHz, c, smoothstep(.0, .3, h));' : 'vec3 v = e * e; c = v / max(vec3(.012), 1. - v); c = mix(uHaze, c, smoothstep(-.01, .1, h));'}`}
          if (h < 0.) c = mix(uHaze, uGround, uEnv * smoothstep(0., -.08, h)); gl_FragColor = vec4(c * uGain, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    const dome = this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), m); dome.frustumCulled = false; dome.renderOrder = -10; S.add(dome);
    if (tier >= 3) { u.uEnv.value = 1; const p = new THREE.PMREMGenerator(R), e = new THREE.Scene(), d2 = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 24), m); e.add(d2); this.env = p.fromScene(e, .01, .1, 200).texture; S.environment = this.env; S.environmentIntensity = sky.ambient; u.uEnv.value = 0; p.dispose(); }
    S.fog = tier === 1 ? null : tier === 2 ? new THREE.Fog(haze, 110, 380) : new THREE.FogExp2(haze, sky.fog * (tier === 3 ? 1.1 : 1));
  }

  makeLights() {
    const { S, sky, tier, theme } = this, d = V(...sky.sun).normalize(), night = theme.night; this.sunDir = d; GLOW.value.set(...sky.light).multiplyScalar(sky.power * .11 * (night ? .4 : 1)); const sun = this.sun = new THREE.DirectionalLight(new THREE.Color(...sky.light), tier === 1 ? 2.6 : tier === 2 ? 2.1 : tier === 3 ? 2.2 * Math.min(1.1, sky.power / 3.6 + .2) : sky.power); S.add(sun, sun.target); sun.position.copy(d);
    if (tier <= 3) S.add(new THREE.HemisphereLight(tier === 3 ? new THREE.Color(...sky.haze).lerp(new THREE.Color(1, 1, 1), .5) : 0xffffff, col(theme.ground, 1.2), tier === 3 ? 1.5 : 1.7));
    if (tier >= 4) { sun.castShadow = true; const n = this.quality === 'low' ? 1024 : 2048, r = this.shadowR = tier === 5 ? 62 : 72; sun.shadow.mapSize.set(n, n); Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 420 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; }
    if (night && tier >= 4) { const l = this.head = new THREE.SpotLight(0xfff0d8, 26, 140, .5, .8, .75); this.S.add(l, l.target); }
    if (tier === 3) { this.flare = []; const mk = (hue, inner) => { const c = canvas(128, 128), g = c.getContext('2d'), a = g.createRadialGradient(64, 64, inner, 64, 64, 64); a.addColorStop(0, `hsla(${hue},80%,85%,.9)`); a.addColorStop(.25, `hsla(${hue},80%,70%,.28)`); a.addColorStop(1, 'hsla(0,0%,0%,0)'); g.fillStyle = a; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); }; [[1, 1.3, 42], [.6, .12, 160], [.35, .2, 200], [-.25, .16, 20], [-.55, .34, 120], [-.9, .5, 260]].forEach(([at, s, h]) => { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: mk(h, 2), blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false, opacity: at === 1 ? .9 : .28, fog: false })); p.renderOrder = 20; p.scale.setScalar(s); this.cam.add(p); this.flare.push([at, p]); }); this.S.add(this.cam); }
  }

  async makeCars() {
    const { tier, theme } = this, shadowTex = (() => { const c = canvas(64, 64), g = c.getContext('2d'); if (tier <= 2) { g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(12, 4, 40, 56); } else { g.filter = 'none'; for (let i = 0; i < 14; i++) { g.fillStyle = `rgba(0,0,0,${tier >= 4 ? .055 : .06})`; g.beginPath(); g.roundRect(4 + i, 2 + i, 56 - 2 * i, 60 - 2 * i, 12); g.fill(); } } return new THREE.CanvasTexture(c); })();
    this.cars = await Promise.all(this.race.cars.map(async c => {
      const v = tier <= 2 ? boxCar(c.driver, tier, o => this.worldMat(o)) : await modelCar(c.driver, tier, c.isPlayer, theme.night, { low: this.quality === 'low' }), blob = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 5.3).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); blob.renderOrder = 2;
      this.S.add(v.group, blob); return { ...v, c, blob, roll: 0, pitch: 0, dip: 0 };
    })); this.me = this.cars.find(v => v.c.isPlayer); if (tier === 5) this.makeCockpit();
  }
  worldMat(o) { return World.prototype.mat.call({ tier: this.tier }, o); }

  // ── The in-car view: dials, mirror and gloved hands
  makeCockpit() {
    // The seat is further forward or higher in each body shape. Wheel, dial, hands and your eyes all move with it.
    const seat = this.seat = seatOf(this.race.player.driver.look.shape), fy = seat.up + seat.dial, fz = seat.ahead;
    const me = this.me, dial = this.dial = canvas(512, 224); this.dg = dial.getContext('2d'); this.dialTex = new THREE.CanvasTexture(dial); this.dialTex.colorSpace = THREE.SRGBColorSpace; this.dialTex.anisotropy = 4;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(.31, .1356), new THREE.MeshBasicMaterial({ map: this.dialTex, toneMapped: false })); scr.material.color.setScalar(1.15); scr.position.set(0, .808 + fy, 1.09 + fz); scr.rotation.set(-.18, Math.PI, 0, 'YXZ'); me.body.add(scr);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(.35, .165, .03), new THREE.MeshStandardMaterial({ color: 0x0b0b0d, roughness: .75 })); hood.position.set(0, .806 + fy, 1.109 + fz); hood.rotation.x = .18; me.body.add(hood);
    const cloth = new THREE.MeshStandardMaterial({ color: 0x3c3f46, roughness: .82, normalMap: this.tex.groundN, normalScale: new THREE.Vector2(.25, .25) }), suit = new THREE.MeshStandardMaterial({ color: new THREE.Color(this.race.player.driver.color).multiplyScalar(.6), roughness: .86, normalMap: this.tex.groundN, normalScale: new THREE.Vector2(.35, .35) }), trim = new THREE.MeshStandardMaterial({ color: 0xe8e6e0, roughness: .8 });
    const cap = (r, l, m, p, q, parent) => { const g = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 5, 12), m); const a = V(...p), b = V(...q), d = b.clone().sub(a), k = d.length(); g.scale.y = (k + 2 * r) / (l + 2 * r); g.position.copy(a).add(b).multiplyScalar(.5); g.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize()); g.castShadow = g.receiveShadow = true; parent.add(g); return g; };
    for (const s of [-1, 1]) { const h = new THREE.Group(); me.steer.add(h); const x = s * .163; // palm, thumb, four fingers curled over the rim
      cap(.029, .05, cloth, [x + s * .004, .038, -.05], [x + s * .012, -.03, -.052], h); cap(.026, .05, cloth, [x + s * .012, .03, -.062], [x + s * .02, -.035, -.066], h);
      for (let f = 0; f < 4; f++) { const y = .042 - f * .024; cap(.0115, .03, cloth, [x + s * .022, y, -.045], [x + s * .026, y - .003, .004], h); cap(.011, .025, cloth, [x + s * .026, y - .003, .004], [x - s * .006, y - .006, .024], h); }
      cap(.0135, .035, cloth, [x - s * .002, .045, -.052], [x - s * .034, .062, -.026], h); cap(.031, .03, trim, [x + s * .018, -.05, -.08], [x + s * .022, -.062, -.098], h); cap(.036, .16, suit, [x + s * .024, -.07, -.11], [x + s * .1, -.2, -.36], h); }
    const rt = this.mirrorRT = new THREE.WebGLRenderTarget(this.quality === 'low' ? 256 : 512, this.quality === 'low' ? 64 : 128, { type: THREE.HalfFloatType, samples: 2 }); this.mcam = new THREE.PerspectiveCamera(20, 4, .3, 420);
    const mg = new THREE.PlaneGeometry(.29, .056), uv = mg.attributes.uv; for (let i = 0; i < 4; i++) uv.setX(i, 1 - uv.getX(i)); const glass = this.mirror = new THREE.Mesh(mg, new THREE.MeshBasicMaterial({ map: rt.texture, toneMapped: false })), shell = new THREE.Mesh(new THREE.BoxGeometry(.306, .07, .03), new THREE.MeshStandardMaterial({ color: 0x08080a, roughness: .45 })); const mt = new THREE.Group(); mt.add(shell, glass); glass.position.z = .0165;  shell.scale.z = .02; glass.position.z = .001; [shell, glass].forEach((m, i) => { m.material.depthTest = m.material.depthWrite = false; m.material.transparent = true; m.renderOrder = 30 + i; m.castShadow = m.receiveShadow = false; }); this.S.add(mt); this.mirrorMount = mt;
  }
  drawDial(c) {
    const g = this.dg, w = 512, h = 224, kmh = Math.max(0, c.speed * 3.6), gear = c.speed < -.5 ? 'R' : c.speed < .5 ? 'N' : c.gear, rpm = Math.min(1, c.rpm / REDLINE); g.fillStyle = '#05070a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { g.fillStyle = i / 26 < rpm ? (i > 21 ? '#4aa3ff' : i > 15 ? '#ff3a2a' : '#35e07a') : '#171c22'; g.fillRect(16 + i * 18.6, 118, 14, 18); }
    g.fillStyle = '#f4f6f8'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '900 128px "Saira Extra Condensed","Arial Narrow",Arial'; g.fillText(gear, w / 2, 62); g.font = '800 66px "Saira Extra Condensed","Arial Narrow",Arial'; g.fillText(Math.round(kmh), 104, 46); g.fillText('P' + c.place, 408, 46); g.font = '600 26px "Saira Extra Condensed","Arial Narrow",Arial'; g.fillStyle = '#8b98a6'; g.fillText('km/h', 104, 92); g.fillText(`lap ${Math.max(1, Math.min(c.lap, this.race.laps))} of ${this.race.laps}`, 408, 92);
    g.fillStyle = '#171c22'; g.fillRect(16, 146, 480, 14); g.fillStyle = c.health > 50 ? '#35e07a' : c.health > 25 ? '#ffc23a' : '#ff3a2a'; g.fillRect(16, 146, 4.8 * Math.max(0, c.health), 14); this.dialTex.needsUpdate = true;
  }

  makeThings() {
    const { tier, S } = this, mk = o => this.worldMat(o), hot = k => new THREE.MeshBasicMaterial({ color: new THREE.Color(1, .62, .2).multiplyScalar(k) });
    const rocket = c => { const g = new THREE.Group(), n = tier === 1 ? 5 : 12, b = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, 1.1, n).rotateX(Math.PI / 2), mk({ color: 0xe8e8ea, rough: .35, metal: .5 })), t = new THREE.Mesh(new THREE.ConeGeometry(.13, .4, n).rotateX(Math.PI / 2).translate(0, 0, .75), mk({ color: c })), f = new THREE.Mesh(new THREE.ConeGeometry(.12, .7, n).rotateX(-Math.PI / 2).translate(0, 0, -.9), hot(tier >= 4 ? 14 : 1.3)); g.add(b, t, f); for (let i = 0; i < 4; i++) { const w = new THREE.Mesh(new THREE.BoxGeometry(.5, .03, .28), mk({ color: c })); w.rotation.z = i * Math.PI / 4; w.position.z = -.42; g.add(w); } return g; };
    const mine = () => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.CylinderGeometry(.42, .52, .24, tier === 1 ? 7 : 20), mk({ color: 0x1a1b1f, rough: .5, metal: .6 }))); const l = new THREE.Mesh(new THREE.SphereGeometry(.13, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff2010 })); l.position.y = .17; g.add(l); g.userData.lamp = l.material; return g; };
    this.pool = { rocket: [], seeker: [], rear: [], mine: [] }; for (const k in this.pool) for (let i = 0; i < 10; i++) { const m = k === 'mine' ? mine() : rocket(k === 'seeker' ? 0x20b8e8 : 0xe5261f); m.visible = false; m.traverse(o => { if (o.isMesh) o.castShadow = tier >= 4; }); S.add(m); this.pool[k].push(m); }
    this.picks = this.race.pickups.map(p => { const c = canvas(64, 64), g = c.getContext('2d'), hue = PICKUP_COLOR[p.kind]; g.fillStyle = hue; g.fillRect(0, 0, 64, 64); g.strokeStyle = '#fff'; g.lineWidth = 5; g.strokeRect(5, 5, 54, 54); g.fillStyle = '#111'; g.font = '900 40px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText({ cash: '$', nitro: 'N', ammo: '!', repair: '+' }[p.kind], 32, 35); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; if (tier === 2) t.magFilter = THREE.NearestFilter; const m = new THREE.Mesh(tier === 1 ? new THREE.OctahedronGeometry(.85) : new THREE.BoxGeometry(1.15, 1.15, 1.15), mk({ color: tier === 1 ? hue : 0xffffff, map: t, rough: .35, emissive: tier >= 4 ? new THREE.Color(hue).multiplyScalar(.5) : 0, emissiveMap: tier >= 4 ? t : null })); m.position.set(p.x, p.y + 1, p.z); m.castShadow = tier >= 4; S.add(m); return { p, m }; });
  }

  makeSkids() { const n = this.skidN = 900, g = new THREE.BufferGeometry(); this.skidP = new Float32Array(n * 12); g.setAttribute('position', new THREE.BufferAttribute(this.skidP, 3)); const I = []; for (let i = 0; i < n; i++) I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2); g.setIndex(I); const m = this.skids = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true, opacity: .34, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.frustumCulled = false; m.renderOrder = 1; this.S.add(m); this.skidI = 0; }
  layRubber() {
    for (const v of this.cars) { const c = v.c, on = !c.air && !c.off && (c.skid || c.input.brake > .85 && c.speed > 18 || c.input.gas > .9 && c.speed < 9 && this.race.clock > 0); v.trail ??= [null, null]; [-1, 1].forEach((s, k) => { const x = c.x - Math.cos(c.h) * 1.3 - Math.sin(c.h) * s * .95, z = c.z - Math.sin(c.h) * 1.3 + Math.cos(c.h) * s * .95, last = v.trail[k]; if (!on) { v.trail[k] = null; return; } if (last && Math.hypot(x - last[0], z - last[1]) < .55) return; if (last && Math.hypot(x - last[0], z - last[1]) < 6) { const dx = x - last[0], dz = z - last[1], l = Math.hypot(dx, dz), nx = -dz / l * .13, nz = dx / l * .13; this.skidP.set([last[0] - nx, last[2] + .03, last[1] - nz, last[0] + nx, last[2] + .03, last[1] + nz, x - nx, c.y + .03, z - nz, x + nx, c.y + .03, z + nz], this.skidI * 12); this.skidI = (this.skidI + 1) % this.skidN; this.skids.geometry.attributes.position.needsUpdate = true; } v.trail[k] = [x, z, c.y]; }); }
  }

  resize() {
    const W = this.screen.clientWidth || innerWidth, H = this.screen.clientHeight || innerHeight, a = W / H, dpr = Math.min(devicePixelRatio || 1, 2), short = Math.min(W, H) * dpr, want = [0, 270, 240, 540, 820, 1080][this.tier] * (this.quality === 'low' ? .72 : 1), k = Math.min(1, want / short) * (this.tier >= 4 ? this.scale : 1); const w = Math.max(2, Math.round(W * dpr * k)), h = Math.max(2, Math.round(H * dpr * k));
    this.R.setPixelRatio(1); this.R.setSize(w, h, false); this.screen.style.imageRendering = this.tier <= 2 ? 'pixelated' : 'auto'; this.film?.size(w, h, this.quality === 'low' ? 2 : 4); this.cam.aspect = a; this.cam.updateProjectionMatrix();
  }

  // Lowers internal resolution if the device cannot keep up, and never flickers back and forth.
  pace(dt) { if (this.tier < 4 || this.frozen) return; this.slow = damp(this.slow, dt > .024 ? 1 : dt < .0178 ? -.3 : 0, 1.2, Math.min(dt, .1)); if (this.slow > .7 && this.scale > .5) { this.scale = Math.max(.5, this.scale * .86); this.slow = 0; this.resize(); } }

  snapCamera() { const c = this.race.player; this.ch = c.h; this.cy = c.y; }
  event(e) { this.damage?.event(e); }
  toggleView() { this.inside = !this.inside; }

  // True for a rival sitting right between the chase camera and your car.
  blocksView(c) { const dx = c.x - this.cam.position.x, dz = c.z - this.cam.position.z, f = dx * Math.cos(this.ch) + dz * Math.sin(this.ch), l = Math.abs(-dx * Math.sin(this.ch) + dz * Math.cos(this.ch)); return f > -3 && f < 4.4 && l < 1.9; }

  poseCars(dt) {
    const T = this.T; for (const v of this.cars) { const c = v.c, f = 1.4, ahead = T.heightAt(c.x + Math.cos(c.h) * f, c.z + Math.sin(c.h) * f, c.idx), behind = T.heightAt(c.x - Math.cos(c.h) * f, c.z - Math.sin(c.h) * f, c.idx), slope = c.air ? v.slope * .985 : Math.atan2(ahead - behind, 2 * f); v.slope = slope;
      v.pitch = damp(v.pitch, slope, c.air ? 2 : 14, dt); const g = c.yaw * c.speed / this.race.era.grip; v.roll = damp(v.roll, THREE.MathUtils.clamp(-g * .045, -.07, .07), 7, dt); v.dip = damp(v.dip, (c.input.brake > 0 && c.speed > 3 ? .022 : 0) - (c.input.gas > 0 && c.speed < this.race.era.vmax * .6 ? .012 : 0), 7, dt);
      const jit = c.air ? 0 : Math.sin(this.time * 47 + c.id) * .004 * Math.min(1, c.speed / 40) * (c.off ? 5 : 1); v.group.position.set(c.x, c.y + jit, c.z); if (c.body) { v.pitch = c.body.pitch; v.group.rotation.set(-c.body.pitch, Math.PI / 2 - c.h, c.body.roll, 'YXZ'); v.wheels.forEach((w, i) => { w.hub.position.y = .38 + THREE.MathUtils.clamp(c.body.travel[i], -.09, .11); }); }
      else { v.group.rotation.set(-v.pitch, Math.PI / 2 - c.h, 0, 'YXZ'); v.body.rotation.set(v.dip, 0, v.roll); }
      const st = c.body ? c.body.delta : c.input.steer * .32 * (1 - .5 * Math.min(1, c.speed / 60)); v.wheels.forEach((w, i) => { w.spin.rotation.x = c.wheel / 3 / .37 * (w.way ?? 1); if (i < 2) w.hub.rotation.y = -st; }); const gy = T.heightAt(c.x, c.z, c.idx), up = Math.max(0, c.y - gy); v.blob.position.set(c.x, gy + .035, c.z); v.blob.rotation.set(-slope * (c.air ? 0 : 1), Math.PI / 2 - c.h, 0, 'YXZ'); v.blob.material.opacity = Math.max(0, 1 - up * .3); v.blob.scale.setScalar(1 + up * .1);
      if (v.setNear) { const d = Math.hypot(c.x - this.cam.position.x, c.z - this.cam.position.z); if (d < 34) v.setNear(true); else if (d > 40) v.setNear(false); }
      if (v.setDistant) { const d = Math.hypot(c.x - this.cam.position.x, c.z - this.cam.position.z); if (d < 46) v.setDistant(false); else if (d > 54) v.setDistant(true); }
      if (v.disc) { v.heat = damp(v.heat ?? 0, c.input.brake * Math.min(1, Math.abs(c.speed) / 45), c.input.brake > .2 ? 1.6 : .5, dt); v.disc.emissiveIntensity = Math.max(0, v.heat - .18) * (this.tier >= 4 ? 5 : 1); }
      if (v.lamp) v.lamp.emissiveIntensity = c.input.brake > .1 && !this.race.over ? (this.tier >= 4 ? 7 : 1.6) : this.theme.night ? 1.6 : .35; v.group.visible = c.isPlayer || this.inside || !this.blocksView(c); // never let a car sit inside the chase camera
      const lit = !(c.safe > .8 && c.wreck <= 0 && c.spin <= 0 && (this.time * 12 | 0) & 1), away = v.away?.(); v.body.visible = lit && !away; if (v.distant) v.distant.visible = lit && away; if (v.steer) v.steer.rotation.z = damp(v.steer.rotation.z, c.input.steer * .75 * (1 - .45 * Math.min(1, c.speed / 60)), 12, dt); }
  }

  placeCamera(dt) {
    const P = this.race.player, me = this.me, cam = this.cam, sp = Math.min(1.2, Math.abs(P.speed) / this.race.era.vmax), sh = this.fx.shake, r = () => Math.random() - .5, tall = cam.aspect < 1;
    if (this.inside && this.tier === 5) {
      me.body.updateWorldMatrix(true, false); const bob = Math.sin(this.time * 31) * .0016 * sp + (P.off ? r() * .012 : 0); this.lean = damp(this.lean ?? 0, P.yaw * P.speed * .0011, 5, dt); this.surge = damp(this.surge ?? 0, P.input.brake > 0 && P.speed > 4 ? .022 : P.input.gas > 0 ? -.01 : 0, 5, dt);
      const eye = V(this.lean * .5 + r() * sh * .03, .998 + this.seat.up + this.seat.taller + bob + r() * sh * .03, (tall ? .4 : .33) + this.seat.ahead + this.seat.closer + this.surge); me.body.localToWorld(eye); cam.position.copy(eye); this.look = damp(this.look ?? 0, P.input.steer * .16, 4, dt); me.body.getWorldQuaternion(cam.quaternion); cam.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(.15 - this.seat.down, Math.PI - this.look, this.lean * .25, 'YXZ'))); this.setFov((tall ? 72 : 60) + sp * 6 + (P.nitro > 0 ? 7 : 0), dt); this.hangMirror(); return;
    }
    let d = Math.atan2(Math.sin(P.h - this.ch), Math.cos(P.h - this.ch)); if (P.spin <= 0 && P.wreck <= 0) this.ch += d * (1 - Math.exp(-5.2 * dt)); this.cy = damp(this.cy, P.y, P.air ? 5 : 11, dt); const back = (tall ? 8.6 : 6.9) + sp * 1.1, up = tall ? 3.4 : 2.35, c = Math.cos(this.ch), s = Math.sin(this.ch), x = P.x - c * back, z = P.z - s * back, idx = this.T.nearest(x, z, P.idx), floor = this.T.heightAt(x, z, idx);
    cam.position.set(x + r() * sh * .5, Math.max(this.cy + up, floor + 1.2) + r() * sh * .4, z + r() * sh * .5); cam.lookAt(P.x + c * 7, this.cy + (tall ? 1.4 : 1.1), P.z + s * 7); this.setFov((tall ? 74 : 60) + sp * 9 + (P.nitro > 0 ? 9 : 0), dt);
  }
  // Keeps the mirror against the top edge of the picture, whatever the screen shape or zoom.
  hangMirror() {
    const cam = this.cam, m = this.mirrorMount, d = .5, top = Math.tan(cam.fov * Math.PI / 360) * d, high = Math.min(top * 2 * .125, top * 2 * cam.aspect * .4 * .07 / .306), k = high / .07;
    m.scale.setScalar(k); m.quaternion.copy(cam.quaternion); m.position.set(0, top * .97 - high / 2, -d).applyQuaternion(cam.quaternion).add(cam.position);
  }
  setFov(f, dt) { this.cam.fov = damp(this.cam.fov, f, 5, dt); this.cam.updateProjectionMatrix(); }

  render(dt) {
    const { R, S, cam, race, tier } = this, P = race.player; this.time += dt; TIME.value = this.time; this.pace(dt); this.poseCars(dt); this.damage?.update(dt, this.time); this.placeCamera(dt); EYE.value.copy(cam.position); this.dome.position.copy(cam.position); this.world.focus(cam.position);
    this.cloud.update(this.fx.parts, tier <= 2 ? 1 : this.theme.night ? .35 : Math.min(1, .45 + this.sky.power * .12)); if (this.skids) this.layRubber();
    for (const k in this.pool) { let n = 0; for (const s of race.shots) if (s.type === k && n < 10) { const m = this.pool[k][n++]; m.visible = true; m.position.set(s.x, s.y, s.z); m.rotation.y = Math.PI / 2 - s.h; if (k === 'mine') m.userData.lamp.color.setRGB(((this.time * 6 | 0) & 1 ? 1 : .15) * (tier >= 4 ? 8 : 1), .05, .02); } for (; n < 10; n++) this.pool[k][n].visible = false; }
    for (const { p, m } of this.picks) { m.visible = p.wait <= 0; m.rotation.y = this.time * 1.8; m.position.y = p.y + 1 + Math.sin(this.time * 2.4) * .14; }
    race.lampsShown !== this.shown && this.world.lights.forEach((m, i) => { this.shown = race.lampsShown; const go = race.lampsShown === 4, on = go || i < race.lampsShown; m.color.setRGB(...(go ? [.1, 1, .25] : on ? [1, .08, .04] : [.06, .01, .01])).multiplyScalar(on && tier >= 4 ? 8 : 1); });
    if (tier >= 4) { const f = V(P.x + Math.cos(this.ch = this.inside ? P.h : this.ch) * 38, P.y, P.z + Math.sin(this.ch) * 38), q = this.shadowR * 2 / this.sun.shadow.mapSize.x; f.x = Math.round(f.x / q) * q; f.z = Math.round(f.z / q) * q; this.sun.target.position.copy(f); this.sun.position.copy(f).addScaledVector(this.sunDir, 210); }
    if (this.head) { const m = this.me.group; this.head.position.set(0, .8, 2).applyMatrix4(m.matrixWorld); this.head.target.position.set(0, -.6, 30).applyMatrix4(m.matrixWorld); }
    if (this.world.blades) { const u = this.world.blades.material.uniforms, s = this.sky, k = s.power * .16 * (.4 + s.sun[1]); u.uCam.value.copy(cam.position); u.uLight.value.set(s.haze[0] * .75 * s.ambient + s.light[0] * k, s.haze[1] * .75 * s.ambient + s.light[1] * k, s.haze[2] * .75 * s.ambient + s.light[2] * k); }
    if (this.world.sea?.normalMap) this.world.sea.normalMap.offset.set(this.time * .02, this.time * .013); if (this.flare) this.moveFlare();
    if (tier === 5) { if (this.me.inside) this.mirrorMount.visible = this.inside; if (this.inside) { if (((this.frame = (this.frame ?? 0) + 1) & 3) === 1) this.drawDial(P); if (this.frame % (this.quality === 'low' ? 3 : 2) === 1) this.renderMirror(P); } }
    if (this.film) { R.setRenderTarget(this.film.main); R.render(S, cam); this.film.run({ speed: Math.min(1.3, Math.abs(P.speed) / race.era.vmax + (P.nitro > 0 ? .4 : 0)), time: this.time, exposure: this.sky.exposure, hit: P.hitFlash * 4 }); } else R.render(S, cam);
  }
  renderMirror(P) {
    const m = this.mcam, me = this.me, R = this.R, auto = R.shadowMap.autoUpdate; m.position.set(P.x - Math.cos(P.h) * 2.4, P.y + 1.25, P.z - Math.sin(P.h) * 2.4); m.lookAt(P.x - Math.cos(P.h) * 30, P.y + .8 - Math.sin(me.pitch) * 24, P.z - Math.sin(P.h) * 30); me.group.visible = false; if (this.world.blades) this.world.blades.visible = false; R.shadowMap.autoUpdate = false; R.setRenderTarget(this.mirrorRT); R.render(this.S, m); R.setRenderTarget(null); R.shadowMap.autoUpdate = auto; me.group.visible = true; if (this.world.blades) this.world.blades.visible = true;
  }
  moveFlare() { const cam = this.cam; cam.updateMatrixWorld(); const v = this.sunDir.clone().multiplyScalar(100).add(cam.position).applyMatrix4(cam.matrixWorldInverse), on = v.z < 0; const p = on ? V(v.x / -v.z, v.y / -v.z, 0) : null, th = Math.tan(cam.fov * Math.PI / 360) * 1.1, vis = on && Math.abs(p.y) < th && Math.abs(p.x) < th * cam.aspect && this.sky.power > 2; for (const [at, s] of this.flare) { s.visible = vis; if (vis) s.position.set(p.x * at, p.y * at, -1); } }
  dispose() { this.S.traverse(o => { o.geometry?.dispose(); if (o.material) for (const m of [].concat(o.material)) m.dispose(); }); this.film?.free(); this.mirrorRT?.dispose(); this.R.dispose(); this.R.forceContextLoss(); }
}
