// Seven gears, shared by the engine, the rev counter and the sound.
export const GEAR_TOP = [.17, .29, .42, .56, .71, .87, 1.04]; // share of top speed where each gear runs out
export const REDLINE = 8100, IDLE = 950;

export function shiftGears(c, race, dt) {
  const f = Math.abs(c.speed) / c.stats.vmax, gas = c.input.gas > 0 && c.spin <= 0 && c.wreck <= 0; c.shift = Math.max(0, c.shift - dt);
  if (c.shift === 0 && !c.air) {
    const up = c.gear < 7 && gas && f > GEAR_TOP[c.gear - 1] * .985, down = c.gear > 1 && f < GEAR_TOP[c.gear - 2] * .8;
    if (up || down) { if (up) c.gear++; else while (c.gear > 1 && f < GEAR_TOP[c.gear - 2] * .8) c.gear--; // straight to the right gear, even after a sudden stop
      c.shift = up ? .11 : .07; race.emit('shift', { car: c, up, x: c.x, y: c.y, z: c.z }); }
  }
  let goal = Math.max(IDLE, REDLINE * Math.min(1.05, f / GEAR_TOP[c.gear - 1]));
  if (gas && (race.clock < 0 || f < .1)) goal = Math.max(goal, race.clock < 0 ? 5200 + 700 * Math.sin(race.time * 9) : 4200); // revving on the line, slipping the clutch away
  if (gas && c.air) goal = REDLINE; if (c.wreck > 0) goal = 0;
  c.rpm += (goal - c.rpm) * Math.min(1, (goal > c.rpm ? 13 : 9) * dt);
}
