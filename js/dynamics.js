// Realistic car physics for 2002 onwards: four tyres, springs, weight shift, gears, engine power and downforce.
// Friendly on purpose: traction control and anti-lock brakes are built in, and `aid` helps catch slides.
// Axes on the car: forward (f) and right (r). Turning right is positive. `pitch` is nose-up, `roll` is right side down.
import { REDLINE, GEAR_TOP } from './gearbox.js';

const MASS = 1350, G = 9.81, POWER = 640e3;           // kg, m/s2, watts
const FRONT = 1.49, REAR = 1.31, HALF = .86, CG = .40; // where the wheels are, and how high the weight sits (m)
const TURN_INERTIA = 2000, PITCH_INERTIA = 1700, ROLL_INERTIA = 480;
const SPRING = 95e3, DAMPER = 6200, BAR = 38e3, TRAVEL = .11; // N/m, Ns/m, N/m, m
const MU = 1.72, WET = .84, DOWNFORCE = 2.3;          // tyre grip, grip in the wet, N per (m/s)2
const PEAK = .125;                                    // tyre slip angle that gives most grip (radians, about 7 degrees)
const SUB = 4;                                        // small steps per game step, so the springs stay stable
const WHEELS = [[FRONT, -HALF], [FRONT, HALF], [-REAR, -HALF], [-REAR, HALF]];
const STATIC = [REAR, REAR, FRONT, FRONT].map(d => MASS * G * d / (FRONT + REAR) / 2);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;

export const freshBody = () => ({ pitch: 0, dPitch: 0, roll: 0, dRoll: 0, travel: [0, 0, 0, 0], load: [...STATIC], delta: 0, steer: 0, kicked: false });

// Shape of tyre grip: builds to a peak, then fades a little once the tyre is really sliding.
const tyre = slip => { const x = Math.abs(slip) / PEAK; return Math.sign(slip) * (x < 1 ? 1.5 * x - .5 * x ** 3 : Math.max(.8, 1 - .09 * (x - 1))); };
const muOf = (stats, era, wet) => MU * stats.grip / era.grip * (wet ? WET : 1);

// What this car can do at the limit. Rivals plan their laps from these, so they obey the same rules as you.
export function limits(stats, era, wet) {
  const mu = muOf(stats, era, wet), side = v => mu * (G + DOWNFORCE * v * v / MASS) * .9;
  return {
    side,
    corner: (curv, share, crest) => { const lift = mu * .9 * share * (DOWNFORCE / MASS + crest); return curv <= lift * 1.02 ? Infinity : Math.sqrt(mu * .9 * share * G / (curv - lift)); },
    stop: v => Math.min(side(v), brakeForce(stats, era) / MASS) * .8 + drag(stats) * v * v / MASS,
  };
}
const brakeForce = (s, era) => MASS * 17 * s.brake / (era.accel * 1.75), drag = s => POWER * .9 / s.vmax ** 3;

// Engine pull at the wheels. Torque is fat in the middle, so the right gear matters.
function pull(c, vf, power) {
  const s = c.stats, top = GEAR_TOP[c.gear - 1] * s.vmax, revs = clamp(c.rpm / REDLINE, .12, 1.05);
  if (c.shift > 0 || revs > 1.03 && c.nitro <= 0) return 0;
  const torque = 1.12 - .75 * (revs - .72) ** 2 - (revs > .93 ? (revs - .93) * 1.6 : 0);
  return power * torque / Math.max(top, Math.abs(vf) * .96);
}

export function drive(c, race, dt) {
  const T = race.T, era = race.era, s = c.stats, B = c.body, I = c.input, helpless = c.spin > 0 || c.wreck > 0, wet = T.def.wet, mu0 = muOf(s, era, wet), h = dt / SUB, aid = c.aid;
  const boost = c.nitro > 0, power = POWER * s.accel / era.accel * (boost ? 1.5 : 1) * (.8 + .2 * Math.min(1, c.health / 50));
  if (c.spin > 0) { if (!B.kicked) { c.yaw += c.spinDir * 5.5; B.kicked = true; } c.spin -= dt; } else B.kicked = false;
  const speed = Math.max(4, Math.hypot(c.vx, c.vz)), reach = limits(s, era, wet).side(speed);
  c.turnLimit = Math.min(reach / speed, speed * .13);
  B.steer += clamp((helpless ? 0 : I.steer) - B.steer, -9 * dt, 9 * dt);
  let scrub = 0, touching = 0, offRoad = 0;

  for (let n = 0; n < SUB; n++) {
    const cos = Math.cos(c.h), sin = Math.sin(c.h), vf = c.vx * cos + c.vz * sin, vl = -c.vx * sin + c.vz * cos;
    // Full lock is only ever as much as the front tyres can use at this speed. `aid` steers into a slide for you.
    const lock = Math.min(.52, (FRONT + REAR) * reach / (speed * speed) * 1.02 + PEAK * .32 * Math.abs(B.steer)), drift = vf > 5 ? Math.atan2(vl - c.yaw * REAR, vf) : 0;
    const catching = vf > 5 && !helpless ? Math.sign(drift) * Math.max(0, Math.abs(drift) - PEAK * .8) * (.35 + .5 * aid) : 0; // turn the wheels towards where the car is really going
    B.delta = clamp(B.steer * lock + catching, -.6, .6);

    // Springs: how squashed each corner is decides how hard that tyre is pressed into the road.
    const squash = [], load = []; let up = 0, tip = 0, lean = 0, slope = 0, cross = 0;
    for (let i = 0; i < 4; i++) {
      const [px, py] = WHEELS[i], x = c.x + cos * px - sin * py, z = c.z + sin * px + cos * py, g = T.surface(x, z, c.idx), wasAt = B.travel[i], at = g.y - (c.y + B.pitch * px - B.roll * py);
      squash.push(at); B.ground ??= []; B.ground[i] = g; load.push(at < -STATIC[i] / SPRING ? 0 : STATIC[i] + SPRING * at + DAMPER * clamp((at - wasAt) / h, -3, 3) + (at > TRAVEL ? SPRING * 6 * (at - TRAVEL) : 0));
    }
    for (const a of [0, 2]) { const t = BAR * (squash[a + 1] - squash[a]) / 2; if (load[a] > 0 && load[a + 1] > 0) { load[a + 1] += t; load[a] -= t; } }
    B.travel = squash;

    // Tyres
    let F = 0, R = 0, spinning = 0; scrub = 0; touching = 0; offRoad = 0; const total = load.reduce((a, b) => a + Math.max(0, b), 0) || 1;
    const gas = helpless ? 0 : I.gas, brake = helpless ? .3 : I.brake, reverse = brake > 0 && vf < .8 && !helpless;
    const push = gas > 0 ? gas * pull(c, vf, power) : vf > 2 && !helpless ? -(700 + 2600 * c.rpm / REDLINE) : 0, stop = brake > 0 && !reverse ? brake * brakeForce(s, era) : 0;
    for (let i = 0; i < 4; i++) {
      const N = Math.max(0, load[i]); if (N === 0) continue; const [px, py] = WHEELS[i], g = B.ground[i]; touching++; if (g.grass) offRoad++;
      const d = i < 2 ? B.delta : 0, cd = Math.cos(d), sd = Math.sin(d), wf = vf - c.yaw * py, wr = vl + c.yaw * px, along = wf * cd + wr * sd, over = -wf * sd + wr * cd;
      const mu = mu0 * g.mu * (1 - .06 * (N / STATIC[i] - 1)), most = Math.max(0, mu * N);
      // Wheels never lock or spin up fully: electronics hold each one just under its limit.
      let fx = push * (i < 2 ? .16 : .34) + (reverse ? -MASS * 1.1 * brake : 0) - Math.sign(along) * stop * (N / total) * (i < 2 ? 1.06 : .94); const cap = most * (gas > 0 ? .8 : .9); if (Math.abs(fx) > cap) { spinning = 1; fx = Math.sign(fx) * cap; }
      if (Math.abs(along) < .5 && !gas && !reverse) fx = clamp(-along * MASS / 4 / h, -cap, cap);
      const slip = Math.atan2(over, Math.max(3, Math.abs(along))), room = Math.sqrt(Math.max(0, most * most - fx * fx)); let fy = -tyre(slip) * room; fy = clamp(fy, -Math.abs(over) * MASS / 4 / h, Math.abs(over) * MASS / 4 / h);
      fx -= Math.sign(along) * Math.min(Math.abs(along) * 300, N * (g.grass ? .16 : .012));
      const f = fx * cd - fy * sd, r = fx * sd + fy * cd; F += f; R += r; c.yaw += (px * r - py * f) / TURN_INERTIA * h; scrub = Math.max(scrub, Math.abs(slip) / PEAK * Math.min(1, speed / 12));
      up += N; tip += px * N; lean -= py * N; slope += (i < 2 ? 1 : -1) * g.y / 2 / (FRONT + REAR); cross += (py > 0 ? 1 : -1) * g.y / 2 / (2 * HALF);
    }
    // Body: air, hills, weight shift
    const air = drag(s) * (1 - .38 * c.draft) * vf * Math.abs(vf), down = DOWNFORCE * vf * vf, hill = MASS * G * Math.min(1, touching / 2);
    const af = (F - air - hill * slope) / MASS, ar = (R - hill * cross) / MASS;
    c.vx += (cos * af - sin * ar) * h; c.vz += (sin * af + cos * ar) * h;
    c.vy += ((up - down) / MASS - G) * h; c.y += c.vy * h;
    B.dPitch += ((tip + F * CG) / PITCH_INERTIA - B.dPitch * .4) * h; B.pitch += B.dPitch * h;
    B.dRoll += ((lean - R * CG) / ROLL_INERTIA - B.dRoll * .4) * h; B.roll += B.dRoll * h;
    B.pitch = clamp(B.pitch, -.6, .6); B.roll = clamp(B.roll, -.5, .5);
    // Stability help: gently pulls the turning speed back to what the driver asked for.
    if (touching > 2 && !helpless && vf > 6) c.yaw += (B.steer * c.turnLimit - c.yaw) * (.5 + 2.6 * aid) * h; else if (touching === 0) c.yaw *= 1 - .3 * h; if (touching && helpless) c.yaw *= 1 - 1.4 * h;
    c.h += c.yaw * h; c.x += c.vx * h; c.z += c.vz * h;
    B.spinning = spinning;
  }
  // If a hard landing or a wall pushed the body through the road, lift it out.
  const floor = T.heightAt(c.x, c.z, c.idx); if (c.y < floor - .16) { c.y = floor - .16; c.vy = Math.max(0, c.vy); }
  const cos = Math.cos(c.h), sin = Math.sin(c.h); c.speed = c.vx * cos + c.vz * sin; c.slip = -c.vx * sin + c.vz * cos; c.scrub = scrub;
  c.off = offRoad >= 2; const flying = touching === 0;
  if (c.air && !flying) { const hit = Math.min(1, Math.max(0, c.fall ?? 0) / 7); if (hit > .22) race.emit('land', { car: c, x: c.x, y: c.y, z: c.z, power: hit }); }
  c.fall = flying ? -c.vy : 0; c.air = flying; c.skid = !flying && !c.off && (scrub > 1.25 || B.spinning && c.speed < 14 && I.gas > 0);
}
