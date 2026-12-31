// Keyboard, touch and gamepad all end up as the same six inputs. From 2002 onwards steering, throttle and brake are proportional on touch and gamepad.
import { settings } from './career.js';
import { clamp, wrapPi } from './sim.js';
const KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', ArrowUp: 'gas', KeyW: 'gas', ArrowDown: 'brake', KeyS: 'brake', Space: 'front', KeyB: 'back', ShiftLeft: 'nitro', ShiftRight: 'nitro' };
// Steering help: how far to turn the wheel just to follow the bend in the road. You still choose the line and the speed.
export function guide(race, c) {
  const T = race.T, v = Math.max(3, c.speed), j = (c.idx + Math.round((1 + v * .16) / T.ds)) % T.N, limit = race.turnLimit(c, v);
  return clamp((v * T.curv[j] + wrapPi(Math.atan2(T.tz[j], T.tx[j]) - c.h) * 1.8) / limit, -.8, .8);
}
const REST = .34, REACH = 52; // where the lever rests (share of its height), and how far the stick travels in pixels
// The stick appears wherever the left thumb lands. The lever reads the height of the right thumb: above its line is throttle, below is brake.
class Thumbs {
  constructor(pads) {
    this.x = 0; this.level = 0; this.held = false; this.stickId = this.leverId = null; const zone = pads.querySelector('.stick'), ring = pads.querySelector('.ring'), nub = ring.firstElementChild, lever = this.lever = pads.querySelector('.lever'); this.bar = lever.querySelector('i'); let ox = 0;
    const steer = e => { const d = clamp((e.clientX - ox) / REACH, -1, 1); this.x = Math.abs(d) < .07 ? 0 : Math.sign(d) * (Math.abs(d) - .07) / .93; nub.style.transform = `translateX(${d * 33}px)`; }, home = () => { this.stickId = null; this.x = 0; ring.classList.remove('on'); ring.style.cssText = ''; nub.style.transform = ''; };
    zone.addEventListener('pointerdown', e => { if (this.stickId !== null) return; e.preventDefault(); this.stickId = e.pointerId; const b = zone.getBoundingClientRect(); ox = clamp(e.clientX, b.left + 66, b.right - 66); ring.style.left = ox - b.left - 62 + 'px'; ring.style.bottom = clamp(b.bottom - e.clientY - 62, 6, b.height - 126) + 'px'; ring.classList.add('on'); steer(e); });
    const press = e => { const b = lever.getBoundingClientRect(), h = clamp((b.bottom - e.clientY) / b.height, 0, 1); this.set(h > REST ? clamp((h - REST - .03) / (.86 - REST), 0, 1) : -clamp((REST - h - .03) / (REST - .1), 0, 1)); };
    lever.addEventListener('pointerdown', e => { if (this.leverId !== null) return; e.preventDefault(); this.leverId = e.pointerId; this.held = true; press(e); });
    addEventListener('pointermove', e => { if (e.pointerId === this.stickId) steer(e); else if (e.pointerId === this.leverId) press(e); });
    const lift = e => { if (e.pointerId === this.stickId) home(); else if (e.pointerId === this.leverId) { this.leverId = null; this.held = false; this.since = 0; } }; for (const t of ['pointerup', 'pointercancel']) addEventListener(t, lift); this.reset = () => { home(); this.leverId = null; this.held = false; this.set(0); };
  }
  set(v) { this.level = v; this.lever.classList.toggle('stop', v < 0); Object.assign(this.bar.style, v < 0 ? { bottom: 'auto', top: (1 - REST) * 100 + '%', height: -v * REST * 100 + '%' } : { top: 'auto', bottom: REST * 100 + '%', height: v * (1 - REST) * 100 + '%' }); }
  // Lifting the thumb to fire must not cut the power: the throttle holds while a button is pressed and for a moment after.
  settle(dt, firing) { if (this.held || !this.level) return; if (this.level < 0) return this.set(0); this.since = firing ? 0 : (this.since ?? 0) + dt; if (this.since > .45) this.set(Math.max(0, this.level - dt * 4)); }
}
export class Input {
  constructor(pads) {
    this.down = new Set(); this.touch = new Set(); this.steer = 0; this.active = false; this.thumbs = new Thumbs(pads); this.analogue = false;
    addEventListener('keydown', e => { const k = KEYS[e.code]; if (!k || !this.active) return; e.preventDefault(); this.down.add(k); });
    addEventListener('keyup', e => { const k = KEYS[e.code]; if (k) this.down.delete(k); }); addEventListener('blur', () => { this.reset(); });
    // Fingers can slide from one button to the next, so check where every finger is on each move.
    const live = new Map(), sync = () => { this.touch = new Set(live.values()); for (const b of pads.querySelectorAll('[data-pad]')) b.classList.toggle('on', this.touch.has(b.dataset.pad)); }, at = e => document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-pad]')?.dataset.pad;
    pads.addEventListener('pointerdown', e => { const p = at(e); if (!p) return; e.preventDefault(); live.set(e.pointerId, p); sync(); });
    addEventListener('pointermove', e => { if (!live.has(e.pointerId)) return; const p = at(e); if (p) live.set(e.pointerId, p); sync(); }); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (live.delete(e.pointerId)) sync(); });
    pads.addEventListener('contextmenu', e => e.preventDefault());
  }
  reset() { this.down.clear(); this.touch.clear(); this.steer = 0; this.thumbs.reset(); }
  apply(race, dt) {
    const c = race.player, I = c.input, on = k => this.down.has(k) || this.touch.has(k), pad = [...(navigator.getGamepads?.() ?? [])].find(Boolean), b = i => pad?.buttons[i]?.value ?? 0;
    let s = (on('right') ? 1 : 0) - (on('left') ? 1 : 0), gas = on('gas') ? 1 : 0, brake = on('brake') ? 1 : 0; if (pad) { const x = pad.axes[0] ?? 0; if (Math.abs(x) > .12) s = Math.sign(x) * (Math.abs(x) - .12) / .88; if (b(14) > .5) s = -1; if (b(15) > .5) s = 1; gas = Math.max(gas, b(7)); brake = Math.max(brake, b(6)); }
    const later = race.era.id >= 8, thumbs = this.analogue ? this.thumbs : null; if (thumbs) { if (thumbs.x) s = thumbs.x; thumbs.settle(dt, this.touch.size > 0); if (thumbs.level > 0) gas = Math.max(gas, thumbs.level); else brake = Math.max(brake, -thumbs.level); }
    if (settings.autoGas && !brake && !thumbs && !(later && pad)) gas = 1; // your own throttle always wins over the automatic one
    // Overhead eras respond instantly. Behind-the-car eras wind the wheel on gently and let go of it quickly.
    const small = race.era.id <= 4, on3d = 6.4 - 2.2 * clamp(c.speed / race.era.vmax, 0, 1);
    let goal = s; if (settings.help && c.speed > 4) { const a = guide(race, c); goal = clamp(a * (.85 - .35 * Math.abs(s)) + s * .85, -1, 1); }
    const quick = (small ? 13 : Math.abs(goal) < Math.abs(this.steer) || goal * this.steer < 0 ? 8 : thumbs?.x || later && pad && s ? 7 : on3d) * dt; this.steer += clamp(goal - this.steer, -quick, quick);
    I.steer = small ? this.steer : Math.sign(this.steer) * Math.abs(this.steer) ** 1.25; I.gas = gas; I.brake = brake; I.nitro = on('nitro') || b(1) > .5 || b(5) > .5; I.front = on('front') || b(0) > .5; I.back = on('back') || b(2) > .5;
  }
}
