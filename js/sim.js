// The race itself: physics, contact, weapons, pick-ups, positions. No drawing happens in here.
import { buildTrack } from './tracks.js';
import { carStats, DRIVERS } from './drivers.js';
import { planPace, driveRival } from './rivals.js';

export const STEP = 1 / 60;
const GRAVITY = 22;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrapPi = a => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };
export { clamp, wrapPi };

// Seven gears. Only affects the rev counter and the sound: how fast the car pulls is decided in moveCar.
const GEAR_TOP = [.17, .29, .42, .56, .71, .87, 1.04];
export const REDLINE = 8100, IDLE = 950;

export class Race {
  // entries: one per driver {driver index, parts, ammo:{front,back,nitro}, frontType, backType}
  constructor({ track, era, entries, pace = 1, rng = Math.random }) {
    this.era = era; this.rng = rng;
    this.T = buildTrack(track, era);
     this.time = 0; this.clock = -3.6; this.events = []; this.shots = []; this.finished = [];
    const T = this.T;
    // Enough laps for a race of roughly a minute and a half, whatever the circuit or era.
    this.laps = Math.max(2, Math.min(5, Math.round(95 * era.vmax * .66 / T.len)));
    // carLength/Width are the size used for contact; early eras exaggerate the cars so you can see them.
    this.carL = 4.4 * era.carScale; this.carW = 2 * era.carScale;
    this.cars = entries.map((e, slot) => {
      const d = DRIVERS[e.driver], row = Math.floor(slot / 2), side = slot % 2 ? 1 : -1;
      const gap = this.carL * 1.45, back = (row + 1) * gap + (slot % 2) * gap * .4;
      const i = (T.N - Math.round(back / T.ds)) % T.N, [x, z] = T.point(i, side * T.W * .42), s = carStats(era, e.parts);
      if (d.slow) s.vmax *= d.slow;
      if (d.armour) s.toughness *= 1.5;
      const car = {
        id: slot, driver: d, isPlayer: !!d.player, stats: s, x, z, y: T.y[i], vy: 0, air: false, h: Math.atan2(T.tz[i], T.tx[i]), yaw: 0, vx: 0, vz: 0, speed: 0, slip: 0,
        idx: i, prog: i - T.N, lat: 0, lap: 0, health: 100, spin: 0, wreck: 0, nitro: 0, cool: 0, stuck: 0, safe: 0, draft: 0, off: false, wrongWay: 0,
        ammo: { ...e.ammo }, frontType: e.frontType, backType: e.backType, input: { steer: 0, gas: 0, brake: 0, nitro: false, front: false, back: false },
        lapStart: 0, lapTimes: [], best: Infinity, place: slot + 1, done: false, finishTime: 0, cash: 0, hits: 0, brain: null, wheel: 0, hitFlash: 0, gear: 1, rpm: IDLE, shift: 0,
      };
      if (!d.player) planPace(car, T, pace, era);
      return car;
    });
    this.player = this.cars.find(c => c.isPlayer);
    this.pickups = this.placePickups();
    this.lampsShown = 0;
  }

  placePickups() {
    const kinds = ['cash', 'nitro', 'ammo', 'cash', 'repair', 'cash', 'nitro', 'ammo'], T = this.T;
    return kinds.map((kind, n) => {
      const i = Math.floor(T.N * (.08 + n / kinds.length * .92)) % T.N, lat = ((n * 37) % 7 / 6 - .5) * T.W * 1.2, [x, z] = T.point(i, lat);
      return { kind, i, x, z, y: T.y[i], wait: 0 };
    });
  }

  emit(type, data) { this.events.push({ type, ...data }); }

  step() {
    const dt = STEP; this.time += dt; this.clock += dt;
    const lamps = this.clock < 0 ? Math.min(3, Math.floor(this.clock + 4)) : 4;
    if (lamps !== this.lampsShown) { this.lampsShown = lamps; this.emit(lamps === 4 ? 'go' : 'lamp', { n: lamps }); }
    const racing = this.clock >= 0;
    for (const c of this.cars) {
      if (racing && (!c.isPlayer || c.done || this.autoPlayer)) driveRival(c, this, dt);
      if (!racing) { c.input.gasHeld = c.input.gas; this.settle(c); continue; }
      this.moveCar(c, dt);
    }
    if (racing) { this.contact(); this.moveShots(dt); this.collect(dt); this.rank(); }
  }

  settle(c) { c.y = this.T.heightAt(c.x, c.z, c.idx); this.gearbox(c, STEP); }

  gearbox(c, dt) {
    const f = Math.abs(c.speed) / this.era.vmax, gas = c.input.gas > 0 && c.spin <= 0 && c.wreck <= 0; c.shift = Math.max(0, c.shift - dt);
    if (c.shift === 0 && !c.air) {
      const up = c.gear < 7 && gas && f > GEAR_TOP[c.gear - 1] * .985, down = c.gear > 1 && f < GEAR_TOP[c.gear - 2] * .8;
      if (up || down) { if (up) c.gear++; else while (c.gear > 1 && f < GEAR_TOP[c.gear - 2] * .8) c.gear--; // straight to the right gear, even after a sudden stop
        c.shift = up ? .11 : .07; this.emit('shift', { car: c, up, x: c.x, y: c.y, z: c.z }); }
    }
    let goal = Math.max(IDLE, REDLINE * Math.min(1.05, f / GEAR_TOP[c.gear - 1]));
    if (gas && (this.clock < 0 || f < .1)) goal = Math.max(goal, this.clock < 0 ? 5200 + 700 * Math.sin(this.time * 9) : 4200); // revving on the line, slipping the clutch away
    if (gas && c.air) goal = REDLINE; if (c.wreck > 0) goal = 0;
    c.rpm += (goal - c.rpm) * Math.min(1, (goal > c.rpm ? 13 : 9) * dt);
  }

  moveCar(c, dt) {
    const T = this.T, s = c.stats, I = c.input, era = this.era;
    c.cool = Math.max(0, c.cool - dt); c.safe = Math.max(0, c.safe - dt); c.hitFlash = Math.max(0, c.hitFlash - dt);
    if (c.wreck > 0) { c.wreck -= dt; if (c.wreck <= 0) { this.reset(c); c.health = 60; } }
    const cos = Math.cos(c.h), sin = Math.sin(c.h);
    let vf = c.vx * cos + c.vz * sin, vl = -c.vx * sin + c.vz * cos;
    const helpless = c.spin > 0 || c.wreck > 0;
    c.off = Math.abs(c.lat) > T.W + .4;
    const surface = c.off ? .62 : 1, grip = s.grip * surface * (T.def.wet ? .92 : 1);
    if (c.nitro > 0) c.nitro -= dt;
    if (I.nitro && c.nitro <= 0 && c.ammo.nitro > 0 && !helpless) { c.ammo.nitro--; c.nitro = 1.7; this.emit('nitro', { car: c, x: c.x, y: c.y, z: c.z }); }
    const boost = c.nitro > 0, top = s.vmax * (boost ? 1.24 : 1) * (1 + c.draft * .06) * (c.off ? .55 : 1) * (.9 + .1 * Math.min(1, c.health / 50));
    if (!c.air) {
      const gas = helpless ? 0 : I.gas, brake = helpless ? .35 : I.brake;
      if (gas > 0 && vf < top) vf += gas * s.accel * (boost ? 1.9 : 1) * (1 - Math.pow(clamp(vf / top, 0, 1), 1.7)) * dt;
      if (vf > top) vf -= (vf - top) * (c.off ? 1.7 : .9) * dt;
      if (brake > 0) { if (vf > .6) vf = Math.max(0, vf - brake * s.brake * surface * dt); else if (!helpless) vf = Math.max(-s.vmax * .22, vf - brake * s.accel * .5 * dt); }
      if (gas === 0 && brake === 0) vf -= vf * .35 * dt;
      // Turning: a car can only turn as fast as its tyres allow at this speed.
      const tight = Math.min(Math.abs(vf) * .1 / era.carScale + .15, grip * 1.12 / Math.max(3, Math.abs(vf)));
      const turn = helpless ? 0 : I.steer * tight * Math.sign(vf || 1);
      c.yaw += (turn - c.yaw) * Math.min(1, 10 * dt);
      if (c.spin > 0) { c.spin -= dt; c.yaw = c.spinDir * 9 * Math.max(0, c.spin); vf *= 1 - 1.1 * dt; }
      // Sideways grip: tyres remove sliding, up to their limit.
      const hold = grip * (I.brake > .5 && Math.abs(I.steer) > .5 ? .72 : 1) * dt;
      vl -= clamp(vl, -hold, hold); vl -= vl * 1.2 * dt;
      vf -= Math.sign(vf) * Math.min(Math.abs(vf), Math.abs(vl) * .25 * dt);
    }
    c.slip = vl; c.speed = vf;
    c.vx = vf * cos - vl * sin; c.vz = vf * sin + vl * cos;
    c.h = wrapPi(c.h + c.yaw * dt); c.wheel += vf * dt * 3;
    c.x += c.vx * dt; c.z += c.vz * dt;
    const before = c.idx; c.idx = T.nearest(c.x, c.z, c.idx);
    let moved = c.idx - before; if (moved > T.N / 2) moved -= T.N; if (moved < -T.N / 2) moved += T.N;
    c.prog += moved; c.lat = T.lateral(c.x, c.z, c.idx);
    this.barrier(c); this.ride(c, dt); this.lapCheck(c); this.gearbox(c, dt);
    if (I.front && !helpless) this.fire(c, 'front'); if (I.back && !helpless) this.fire(c, 'back');
    this.findDraft(c, dt); this.rescue(c, dt);
  }

  barrier(c) {
    const T = this.T, lim = T.wall - this.carW * .5, over = Math.abs(c.lat) - lim;
    if (over <= 0) return;
    const sg = Math.sign(c.lat), nx = -T.tz[c.idx] * sg, nz = T.tx[c.idx] * sg;
    c.x -= nx * over; c.z -= nz * over; c.lat = lim * sg;
    const vn = c.vx * nx + c.vz * nz;
    if (vn > 0) {
      c.vx -= nx * vn * 1.35; c.vz -= nz * vn * 1.35;
      const bite = clamp(vn / this.era.vmax, 0, 1); c.vx *= 1 - bite * .55; c.vz *= 1 - bite * .55;
      // Nudge the nose back along the wall so nobody sticks to it.
      const along = Math.atan2(T.tz[c.idx], T.tx[c.idx]), d = wrapPi(along - c.h);
      if (Math.abs(d) < 1.7) c.h = wrapPi(c.h + d * .1);
      if (bite > .07) { this.emit('scrape', { car: c, x: c.x + nx * this.carW / 2, y: c.y + .5, z: c.z + nz * this.carW / 2, power: bite }); this.hurt(c, bite * 16, null); }
    }
  }

  ride(c, dt) {
    const ground = this.T.heightAt(c.x, c.z, c.idx);
    if (c.air) {
      c.vy -= GRAVITY * dt; c.y += c.vy * dt;
      if (c.y <= ground) { const v = -c.vy; c.y = ground; c.air = false; c.vy = 0; if (v > 3) this.emit('land', { car: c, x: c.x, y: c.y, z: c.z, power: Math.min(1, v / 12) }); }
      return;
    }
    const rise = (ground - c.y) / dt;
    if (rise < c.vy - GRAVITY * dt - .9 && c.vy > .8) { c.air = true; c.y += c.vy * dt; return; }
    c.vy = clamp(rise, -40, 14); c.y = ground;
  }

  lapCheck(c) {
    const lap = Math.floor(c.prog / this.T.N) + 1;
    if (lap <= c.lap) return;
    if (c.lap > 0) { const t = this.clock - c.lapStart; c.lapTimes.push(t); c.best = Math.min(c.best, t); this.emit('lap', { car: c, time: t, lap: c.lap }); }
    c.lap = lap; c.lapStart = this.clock;
    if (lap > this.laps && !c.done) { c.done = true; c.finishTime = this.clock; this.finished.push(c); c.place = this.finished.length; this.emit('finish', { car: c, place: c.place }); }
  }

  findDraft(c, dt) {
    let on = 0; const reach = this.carL * 5.5;
    for (const o of this.cars) if (o !== c && !o.air && o.speed > this.era.vmax * .5) {
      const dx = o.x - c.x, dz = o.z - c.z, f = dx * Math.cos(c.h) + dz * Math.sin(c.h), l = Math.abs(-dx * Math.sin(c.h) + dz * Math.cos(c.h));
      if (f > this.carL * .8 && f < reach && l < this.carW * .8) on = 1;
    }
    c.draft += (on - c.draft) * Math.min(1, 1.6 * dt);
  }

  rescue(c, dt) {
    const T = this.T, facing = Math.cos(c.h) * T.tx[c.idx] + Math.sin(c.h) * T.tz[c.idx];
    c.wrongWay = facing < -.3 && c.speed > 3 ? c.wrongWay + dt : 0;
    if (c.isPlayer && !c.done) return;
    c.stuck = Math.abs(c.speed) < 2.2 && c.wreck <= 0 ? c.stuck + dt : 0;
    if (c.stuck > 2 || c.wrongWay > 2.5) this.reset(c);
  }

  reset(c) {
    const T = this.T, [x, z] = T.point(c.idx, clamp(c.lat, -T.W * .5, T.W * .5));
    Object.assign(c, { x, z, y: T.y[c.idx], h: Math.atan2(T.tz[c.idx], T.tx[c.idx]), yaw: 0, vx: 0, vz: 0, vy: 0, speed: 0, air: false, spin: 0, stuck: 0, wrongWay: 0, safe: 2 });
    this.emit('reset', { car: c });
  }

  contact() {
    const r = this.carW * .56, off = this.carL * .27, cs = this.cars;
    for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length; b++) {
      const A = cs[a], B = cs[b], gx = B.x - A.x, gz = B.z - A.z;
      if (gx * gx + gz * gz > this.carL ** 2 * 1.3 || Math.abs(A.y - B.y) > 1.8) continue;
      for (const sa of [-off, off]) for (const sb of [-off, off]) {
        const dx = B.x + Math.cos(B.h) * sb - A.x - Math.cos(A.h) * sa, dz = B.z + Math.sin(B.h) * sb - A.z - Math.sin(A.h) * sa, d = Math.hypot(dx, dz) || .01, pen = 2 * r - d;
        if (pen <= 0) continue;
        const nx = dx / d, nz = dz / d, wa = B.driver.armour ? .62 : .5, wb = A.driver.armour ? .62 : .5;
        A.x -= nx * pen * wa; A.z -= nz * pen * wa; B.x += nx * pen * wb; B.z += nz * pen * wb;
        const rel = (A.vx - B.vx) * nx + (A.vz - B.vz) * nz;
        if (rel <= 0) continue;
        const j = rel * .62; A.vx -= nx * j * wa * 1.6; A.vz -= nz * j * wa * 1.6; B.vx += nx * j * wb * 1.6; B.vz += nz * j * wb * 1.6;
        if (rel > this.era.vmax * .06) { this.emit('bump', { x: (A.x + B.x) / 2, y: A.y + .6, z: (A.z + B.z) / 2, power: Math.min(1, rel / 18), a: A, b: B }); this.hurt(A, rel * .22, B); this.hurt(B, rel * .22, A); }
      }
    }
  }

  fire(c, slot) {
    if (c.cool > 0 || c.ammo[slot] <= 0 || c.done || this.clock < 1.5) return;
    c.ammo[slot]--; c.cool = .45;
    const type = slot === 'front' ? c.frontType : c.backType, dir = slot === 'front' ? 1 : -1, v = this.era.vmax, reach = this.carL * .75;
    const cx = Math.cos(c.h), sz = Math.sin(c.h), speed = type === 'mine' ? 0 : dir > 0 ? Math.max(c.speed, 0) + v * .55 : -v * .55;
    this.shots.push({ type, owner: c, x: c.x + cx * reach * dir, z: c.z + sz * reach * dir, y: c.y + .55, vx: cx * speed, vz: sz * speed, h: Math.atan2(sz * dir, cx * dir), idx: c.idx, life: type === 'mine' ? 45 : 2.6, age: 0 });
    this.emit('fire', { car: c, slot, kind: type, x: c.x, y: c.y, z: c.z });
  }

  moveShots(dt) {
    const T = this.T;
    for (const s of this.shots) {
      s.age += dt; s.life -= dt;
      if (s.type === 'seeker') this.steerSeeker(s, dt);
      s.x += s.vx * dt; s.z += s.vz * dt; s.idx = T.nearest(s.x, s.z, s.idx);
      s.y = T.heightAt(s.x, s.z, s.idx) + (s.type === 'mine' ? .15 : .55);
      if (Math.abs(T.lateral(s.x, s.z, s.idx)) > T.wall) { s.life = 0; this.emit('boom', { x: s.x, y: s.y, z: s.z, power: .5 }); continue; }
      const r = this.carW * (s.type === 'mine' ? .8 : .72);
      for (const c of this.cars) {
        if (c === s.owner && s.age < (s.type === 'mine' ? 1.4 : .5) || c.wreck > 0 || Math.abs(c.y - s.y) > 2) continue;
        const f = (s.x - c.x) * Math.cos(c.h) + (s.z - c.z) * Math.sin(c.h), l = -(s.x - c.x) * Math.sin(c.h) + (s.z - c.z) * Math.cos(c.h);
        if (Math.abs(f) < this.carL * .5 + r * .5 && Math.abs(l) < r) { this.strike(c, s); s.life = 0; break; }
      }
    }
    this.shots = this.shots.filter(s => s.life > 0);
  }

  steerSeeker(s, dt) {
    const T = this.T; let goal = null, bd = Infinity;
    for (const c of this.cars) if (c !== s.owner && c.wreck <= 0) {
      const ahead = ((c.idx - s.idx) % T.N + T.N) % T.N * T.ds; if (ahead < this.era.vmax * 1.6 && ahead < bd) { bd = ahead; goal = c; }
    }
    const v = Math.hypot(s.vx, s.vz), [px, pz] = goal && bd < this.era.vmax * .5 ? [goal.x, goal.z] : T.point(s.idx + Math.round(v * .22 / T.ds) + 2, 0);
    s.h = wrapPi(s.h + clamp(wrapPi(Math.atan2(pz - s.z, px - s.x) - s.h), -5.5 * dt, 5.5 * dt)); s.vx = Math.cos(s.h) * v; s.vz = Math.sin(s.h) * v;
  }

  strike(c, s) {
    this.emit('boom', { x: s.x, y: s.y, z: s.z, power: 1, victim: c, by: s.owner });
    if (c.safe > 0) return;
    c.vx *= .42; c.vz *= .42; c.spin = .95; c.spinDir = this.rng() < .5 ? -1 : 1; c.hits++; c.safe = 1.6; if (!c.air) { c.air = true; c.vy = 4 + 2 * (this.era.k > 1); }
    this.hurt(c, 34, s.owner);
  }

  hurt(c, amount, by) {
    if (c.wreck > 0 || c.done) return;
    c.health -= amount / c.stats.toughness; if (amount > 5) c.hitFlash = .25;
    if (c.health > 0) return;
    c.health = 0; c.wreck = 2.2; c.spin = 0; this.emit('wreck', { car: c, by, x: c.x, y: c.y, z: c.z });
  }

  collect(dt) {
    for (const p of this.pickups) {
      if (p.wait > 0) { p.wait -= dt; continue; }
      for (const c of this.cars) if ((c.x - p.x) ** 2 + (c.z - p.z) ** 2 < (this.carW * 1.05) ** 2 && Math.abs(c.y - p.y) < 2) {
        p.wait = 14;
        if (p.kind === 'cash') c.cash += 150; if (p.kind === 'nitro') c.ammo.nitro++; if (p.kind === 'repair') c.health = Math.min(100, c.health + 40);
        if (p.kind === 'ammo') { c.ammo.front++; c.ammo.back++; }
        this.emit('pickup', { car: c, kind: p.kind, x: p.x, y: p.y, z: p.z }); break;
      }
    }
  }

  rank() {
    const live = this.cars.filter(c => !c.done).sort((a, b) => b.prog - a.prog);
    live.forEach((c, i) => { c.place = this.finished.length + i + 1; });
  }

  // Final order: finishers first, then everyone else by distance covered.
  results() { return [...this.cars].sort((a, b) => a.place - b.place); }
}
