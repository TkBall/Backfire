// Smoke, sparks, fire and dust. Turns race events into particles; each renderer decides how a particle looks.
const MAX = 420;
export class Effects {
  constructor(race) { this.race = race; this.parts = []; this.shake = 0; }
  add(kind, x, y, z, vx, vy, vz, life, size) { if (this.parts.length < MAX) this.parts.push({ kind, x, y, z, vx, vy, vz, life, max: life, size, seed: Math.random() }); }
  burst(kind, e, count, speed, life, size) {
    const s = speed * (this.race.era.k < 1 ? .4 : 1);
    for (let i = 0; i < count; i++) { const a = Math.random() * 6.283, v = s * (.3 + Math.random() * .7); this.add(kind, e.x, e.y, e.z, Math.cos(a) * v, (.3 + Math.random()) * s * .6, Math.sin(a) * v, life * (.5 + Math.random() * .7), size * (.6 + Math.random() * .8)); }
  }
  event(e) {
    const near = c => c && c.isPlayer;
    if (e.type === 'boom') { this.burst('fire', e, 22 * e.power + 6, 11, .55, 2.2); this.burst('smoke', e, 12 * e.power + 3, 5, 1.3, 2.6); this.burst('spark', e, 14 * e.power, 20, .6, .3); if (near(e.victim)) this.shake = 1; }
    if (e.type === 'wreck') { this.burst('fire', e, 34, 13, .9, 2.8); this.burst('smoke', e, 22, 6, 2, 3.4); if (near(e.car)) this.shake = 1.3; }
    if (e.type === 'scrape') { this.burst('spark', e, 6 + e.power * 14, 10, .45, .22); if (near(e.car)) this.shake = Math.max(this.shake, e.power * .8); }
    if (e.type === 'bump') { this.burst('spark', e, 3 + e.power * 8, 8, .35, .2); if (near(e.a) || near(e.b)) this.shake = Math.max(this.shake, e.power * .5); }
    if (e.type === 'land') { this.burst('dust', e, 6 + e.power * 8, 5, .7, 1.4); if (near(e.car)) this.shake = Math.max(this.shake, e.power * .5); }
  }
  update(dt) {
    const small = this.race.era.k < 1;
    for (const c of this.race.cars) {
      if (this.race.clock < 0) continue;
      const bx = c.x - Math.cos(c.h) * this.race.carL * .45, bz = c.z - Math.sin(c.h) * this.race.carL * .45;
      if (c.nitro > 0) this.add('nitro', bx, c.y + .4, bz, c.vx * .86, .2, c.vz * .86, .16, small ? 1.1 : .8);
      if (!c.air && c.off && c.speed > 6 && Math.random() < .5) this.add('dust', bx, c.y + .1, bz, c.vx * .2 + Math.random() - .5, 1.4, c.vz * .2 + Math.random() - .5, .8, 1.3);
      else if (!c.air && c.skid && Math.random() < .6) this.add(this.race.era.id === 3 ? 'dust' : 'tyre', bx, c.y + .1, bz, c.vx * .15, .8, c.vz * .15, .7, 1.2);
      if (this.race.era.id >= 8) { // later eras: steam first, then thick smoke, then flames
        const hot = c.wreck > 0 || c.health < 14, chance = hot ? .6 : c.health < 35 ? .42 : c.health < 60 ? .1 : 0; if (Math.random() < chance) this.add('smoke', bx + (c.x - bx) * .4, c.y + .9, bz + (c.z - bz) * .4, c.vx * .35, 1.5, c.vz * .35, c.health < 35 ? 1.3 : .7, c.health < 35 ? 1.4 : .8); if (hot && Math.random() < .35) this.add('fire', bx + (c.x - bx) * .45, c.y + .7, bz + (c.z - bz) * .45, c.vx * .8, 1.6, c.vz * .8, .3, .8);
      } else if (c.health < 35 && Math.random() < .3) this.add('smoke', c.x, c.y + 1, c.z, c.vx * .3, 1.6, c.vz * .3, 1, 1.2);
      if (this.race.T.def.wet && this.race.era.k > 2 && c.speed > 18 && !c.air && Math.random() < .55) this.add('spray', bx, c.y + .2, bz, c.vx * .45 + Math.random() - .5, 1.8, c.vz * .45 + Math.random() - .5, .55, 1.6);
    }
    for (const s of this.race.shots) if (s.type !== 'mine') this.add('trail', s.x, s.y, s.z, 0, .2, 0, .5, .7);
    for (const p of this.parts) { p.life -= dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.kind === 'spark') p.vy -= 18 * dt; else { p.vx *= 1 - 2 * dt; p.vz *= 1 - 2 * dt; } }
    this.parts = this.parts.filter(p => p.life > 0); this.shake = Math.max(0, this.shake - dt * 2.4);
  }
}
