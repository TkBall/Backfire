// Keyboard, touch buttons and gamepad all end up as the same five numbers.
import { settings } from './career.js';
import { clamp, wrapPi } from './sim.js';
const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', Space: 'front', KeyB: 'back', ShiftLeft: 'nitro', ShiftRight: 'nitro' };
// Steering help: how far to turn the wheel just to follow the bend in the road. You still choose the line and the speed.
export function guide(race, c) {
  const T = race.T, v = Math.max(3, c.speed), j = (c.idx + Math.round((1 + v * .16) / T.ds)) % T.N, limit = Math.min(v * .1 / race.era.carScale + .15, c.stats.grip * 1.12 / v);
  return clamp((v * T.curv[j] + wrapPi(Math.atan2(T.tz[j], T.tx[j]) - c.h) * 1.8) / limit, -.8, .8);
}
export class Input {
  constructor(pads) {
    this.down = new Set(); this.touch = new Set(); this.steer = 0; this.active = false;
    addEventListener('keydown', e => { const k = KEYS[e.code]; if (!k || !this.active) return; e.preventDefault(); this.down.add(k); });
    addEventListener('keyup', e => { const k = KEYS[e.code]; if (k) this.down.delete(k); }); addEventListener('blur', () => { this.down.clear(); this.touch.clear(); });
    // Fingers can slide from one button to the next, so check where every finger is on each move.
    const live = new Map(), sync = () => { this.touch = new Set(live.values()); for (const b of pads.querySelectorAll('[data-pad]')) b.classList.toggle('on', this.touch.has(b.dataset.pad)); }, at = e => document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-pad]')?.dataset.pad;
    pads.addEventListener('pointerdown', e => { const p = at(e); if (!p) return; e.preventDefault(); live.set(e.pointerId, p); sync(); });
    addEventListener('pointermove', e => { if (!live.has(e.pointerId)) return; const p = at(e); if (p) live.set(e.pointerId, p); sync(); }); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (live.delete(e.pointerId)) sync(); });
    pads.addEventListener('contextmenu', e => e.preventDefault());
  }
  apply(race, dt) {
    const c = race.player, I = c.input, on = k => this.down.has(k) || this.touch.has(k), pad = [...(navigator.getGamepads?.() ?? [])].find(Boolean), b = i => pad?.buttons[i]?.value ?? 0;
    let s = (on('right') ? 1 : 0) - (on('left') ? 1 : 0), gas = on('gas') ? 1 : 0, brake = on('brake') ? 1 : 0; if (pad) { const x = pad.axes[0] ?? 0; if (Math.abs(x) > .12) s = Math.sign(x) * (Math.abs(x) - .12) / .88; if (b(14) > .5) s = -1; if (b(15) > .5) s = 1; gas = Math.max(gas, b(7)); brake = Math.max(brake, b(6)); }
    if (settings.autoGas && !brake) gas = 1;
    // Overhead eras respond instantly. Behind-the-car eras wind the wheel on gently and let go of it quickly.
    const small = race.era.id <= 4, on3d = 6.4 - 2.2 * clamp(c.speed / race.era.vmax, 0, 1);
    let goal = s; if (settings.help && c.speed > 4) { const a = guide(race, c); goal = s ? clamp(a * .5 + s * .85, -1, 1) : a * .85; }
    const quick = (small ? 13 : Math.abs(goal) < Math.abs(this.steer) || goal * this.steer < 0 ? 8 : on3d) * dt; this.steer += clamp(goal - this.steer, -quick, quick);
    I.steer = small ? this.steer : Math.sign(this.steer) * Math.abs(this.steer) ** 1.25; I.gas = gas; I.brake = brake; I.nitro = on('nitro') || b(1) > .5 || b(5) > .5; I.front = on('front') || b(0) > .5; I.back = on('back') || b(2) > .5;
  }
}
