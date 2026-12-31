// How computer drivers think. Everyone shares one brain; the numbers in drivers.js give it a personality.
import { limits } from './dynamics.js';
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrapPi = a => { a = (a + Math.PI) % (2 * Math.PI); return a < 0 ? a + Math.PI : a - Math.PI; };

// Before the race: work out the right speed for every metre of the lap.
export function planPace(car, T, pace, era) {
  const d = car.driver.player ? { pace: 1, brake: 1 } : car.driver, s = car.stats, N = T.N, v = new Float32Array(N);
  if (era.real) {
    const L = limits(s, era, T.def.wet), share = d.pace * d.pace * pace * pace * .84;
    for (let i = 0; i < N; i++) v[i] = Math.min(s.vmax * 1.3, L.corner(Math.max(1e-4, T.line.curv[i]), share, Math.min(0, T.crest[i])), T.crest[i] < 0 ? Math.sqrt(7 / -T.crest[i]) : Infinity); // slow enough to stay on the ground
    for (let turn = 0; turn < 2; turn++) for (let i = N - 1; i >= 0; i--) { const w = v[(i + 1) % N]; v[i] = Math.min(v[i], Math.sqrt(w * w + 2 * L.stop(w) * .78 * d.brake * T.ds)); }
    car.brain = freshBrain(v, pace); return;
  }
  const grip = s.grip * (T.def.wet ? .92 : 1) * d.pace * d.pace * pace * pace * .84;
  for (let i = 0; i < N; i++) v[i] = Math.min(s.vmax * 1.3, Math.sqrt(grip / Math.max(1e-4, T.line.curv[i])));
  const stop = s.brake * .72 * d.brake;
  for (let turn = 0; turn < 2; turn++) for (let i = N - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[(i + 1) % N] ** 2 + 2 * stop * T.ds));
  car.brain = freshBrain(v, pace);
}
const freshBrain = (speed, pace) => ({ speed, side: 0, wob: 0, wobT: 0, itchF: 2, itchB: 2, paceCap: pace < 1 ? .5 + pace * .5 : 1 });

export function driveRival(c, race, dt) {
  const T = race.T, era = race.era, I = c.input;
  if (!c.brain) planPace(c, T, 1, era);
  const B = c.brain, d = c.driver.player ? { line: 0, wobble: 0, nerve: .6, ram: 0, front: 0, rear: 0, nitro: .4, defend: 0 } : c.driver;
  I.front = I.back = I.nitro = false;
  const v = Math.max(c.speed, 2), look = Math.max(2, Math.round((race.carL * .9 + v * .3) / T.ds)), room = T.W - race.carW * .6;

  // Small human errors, re-rolled every second or so.
  B.wobT -= dt; if (B.wobT <= 0) { B.wobT = .6 + race.rng() * 1.4; B.wob = (race.rng() - .5) * d.wobble * T.W * .55; B.slack = 1 - race.rng() * d.wobble * .07; }

  // Traffic: pick a side to pass on, or lean on them.
  let want = 0, lift = 1;
  const line = T.line.off[(c.idx + look) % T.N] + d.line * T.W * .1 + B.wob;
  for (const o of race.cars) {
    if (o === c) continue;
    let gap = o.prog - c.prog; gap = ((gap + T.N * 1.5) % T.N - T.N / 2) * T.ds;
    const closing = v - o.speed, apart = o.lat - c.lat;
    if (gap > 0 && gap < race.carL * 1.6 + Math.max(0, closing) * 1.1 + v * .25 * d.nerve && Math.abs(apart) < race.carW * 1.5) {
      if (d.ram && !o.done && race.rng() < d.ram * .9 && gap < race.carL * 2.5) { want += apart * d.ram * .7; continue; }
      const right = room - o.lat, left = room + o.lat, side = right > left ? 1 : -1;
      want += (o.lat + side * race.carW * 1.55 - line) * 1;
      if (gap < race.carL * 1.35 && closing > 0 && Math.abs(apart) < race.carW * .8) lift = Math.min(lift, .35 + .5 * d.nerve);
    } else if (Math.abs(gap) < race.carL * 1.05 && Math.abs(apart) < race.carW * 1.7) {
      want += d.ram ? Math.sign(apart) * d.ram * T.W * .4 : -Math.sign(apart) * race.carW * (.9 - d.nerve * .5);
    } else if (d.defend && gap < 0 && gap > -race.carL * 4 && o.speed > v * .98) want += clamp(o.lat - line, -1, 1) * d.defend * T.W * .3;
  }
  for (const s of race.shots) if (s.type === 'mine') {
    const gap = ((s.idx - c.idx) % T.N + T.N) % T.N * T.ds, lat = T.lateral(s.x, s.z, s.idx);
    if (gap < v * .8 && Math.abs(lat - c.lat) < race.carW * 1.3 && s.owner !== c && d.wobble < .9) want += (lat > 0 ? -1 : 1) * race.carW * 1.5;
  }
  B.side += (clamp(want, -T.W, T.W) - B.side) * Math.min(1, 4 * dt);
  const lat = clamp(line + B.side, -room, room), [px, pz] = T.point(c.idx + look, lat);

  const err = wrapPi(Math.atan2(pz - c.z, px - c.x) - c.h);
  const tight = race.turnLimit(c, v), dist = Math.hypot(px - c.x, pz - c.z);
  I.steer = clamp(2 * v * Math.sin(err) / dist / tight, -1, 1);

  // Off the ideal line the corner is tighter, so take a little speed off.
  const goal = B.speed[(c.idx + Math.round(v * .06 / T.ds)) % T.N] * (B.slack || 1) * lift * (Math.abs(err) > .5 ? .6 : 1);
  if (v > goal * 1.03) { I.gas = 0; I.brake = clamp((v - goal) / (era.vmax * .06), .2, 1); } else { I.gas = v > goal ? .4 : B.paceCap; I.brake = 0; }
  // With real tyres, power and turning share the same grip: ease off while the wheel is near full lock or wheels are on the grass.
  if (era.real) { if (I.gas) I.gas = Math.min(I.gas, 1 - clamp((Math.abs(I.steer) - .72) * 3.2, 0, .85)); if (c.off) { I.gas = Math.min(I.gas, .45); I.steer = clamp(I.steer, -.55, .55); } }
  if (c.stuck > .8) { I.gas = 0; I.brake = 1; I.steer = -I.steer; }

  // Nitro: only when the road ahead is open.
  if (c.ammo.nitro > 0 && c.nitro <= 0 && race.clock > 1) {
    let open = true; for (let m = 0; m < v * 2; m += T.ds * 3) if (B.speed[(c.idx + Math.round(m / T.ds)) % T.N] < c.stats.vmax * 1.02) { open = false; break; }
    if (open && race.rng() < d.nitro * dt * 1.2) I.nitro = true;
  }
  aim(c, race, d, B, dt);
}

function aim(c, race, d, B, dt) {
  if (race.clock < 5) return;
  B.itchF -= dt; B.itchB -= dt;
  const cos = Math.cos(c.h), sin = Math.sin(c.h), reach = race.era.vmax * .75;
  for (const o of race.cars) {
    if (o === c || o.wreck > 0 || o.safe > 0 || o.done) continue;
    const dx = o.x - c.x, dz = o.z - c.z, f = dx * cos + dz * sin, l = Math.abs(-dx * sin + dz * cos);
    if (l > race.carW * .7 + Math.abs(f) * .025) continue;
    if (f > race.carL && f < reach && B.itchF <= 0 && d.front > 0) { B.itchF = 1.2 + (1.1 - d.front) * 9 * race.rng() + 2; if (race.rng() < .3 + d.front * .7) c.input.front = true; }
    if (f < -race.carL && f > -reach * .8 && B.itchB <= 0 && d.rear > 0) { B.itchB = 1.5 + (1.1 - d.rear) * 9 * race.rng() + 2; if (race.rng() < .3 + d.rear * .7) c.input.back = true; }
  }
}
