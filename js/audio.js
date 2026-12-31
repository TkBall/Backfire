// All sound is generated live: square-wave beeps for 1974, layered engines and wind for today.
import { settings } from './career.js';
let ctx = null, master, musicBus, noiseBuf, timer = null;
export { ctx, master };
export function wake() {
  if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ctx = new A(); master = ctx.createGain(); const lim = ctx.createDynamicsCompressor(); master.connect(lim); lim.connect(ctx.destination); musicBus = ctx.createGain(); musicBus.connect(master); noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  ctx.resume(); applySound();
}
export function applySound() { if (!ctx) return; master.gain.setTargetAtTime(settings.sound ? .55 : 0, ctx.currentTime, .03); musicBus.gain.setTargetAtTime(settings.music ? .3 : 0, ctx.currentTime, .05); }
export function hush() { if (ctx) master.gain.setTargetAtTime(0, ctx.currentTime, .03); }

export const osc = (type, f, out) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(out); o.start(); return o; }, gain = (v, out) => { const g = ctx.createGain(); g.gain.value = v; g.connect(out); return g; }, filt = (type, f, q, out) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(out); return b; }, noise = out => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.connect(out); s.start(0, Math.random()); return s; };

export class RaceSound {
  constructor(race) {
    if (!ctx) return; this.race = race; this.era = race.era.id; this.out = gain(1, master); this.build(); if (this.era >= 2 && this.era <= 9) this.music();
  }
  build() {
    const id = this.era;
    const voice = vol => { const pan = ctx.createStereoPanner(); pan.connect(this.out); const g = gain(0, pan), lp = filt('lowpass', id <= 2 ? 9000 : 900, .8, g), o = id === 1 ? [['square', 1, .5]] : id === 2 ? [['square', 1, .35], ['square', 1.5, .2]] : id <= 5 ? [['sawtooth', 1, .4], ['square', .5, .3]] : [['sawtooth', 1, .34], ['sawtooth', 1.505, .2], ['square', .5, .3], ['triangle', 2.01, .22], ['sawtooth', 3.02, .08]]; return { g, lp, pan, vol, o: o.map(([t, m, v]) => ({ m, n: osc(t, 40, gain(v, lp)) })) }; };
    this.mine = voice(id <= 2 ? .1 : .3); this.near = voice(id <= 2 ? .035 : .16); this.skid = gain(0, this.out); noise(filt('bandpass', id >= 6 ? 1500 : 2600, id >= 6 ? 3 : 9, this.skid)); this.wind = gain(0, this.out); noise(filt('bandpass', id === 10 ? 420 : 800, .5, this.wind));
  }
  note(f, t, len, type, vol, bus = this.out, slide = 0) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * slide), t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(g); g.connect(bus); o.start(t); o.stop(t + len + .02); }
  puff(t, len, vol, f0, f1, q = .7, bus = this.out) { const s = ctx.createBufferSource(), g = ctx.createGain(), b = ctx.createBiquadFilter(); s.buffer = noiseBuf; b.type = 'lowpass'; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(f1, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + len); s.connect(b); b.connect(g); g.connect(bus); s.start(t, Math.random()); s.stop(t + len + .02); }
  event(e) {
    if (!ctx || !this.race) return; const t = ctx.currentTime, P = this.race.player, d = e.x === undefined ? 0 : Math.hypot(e.x - P.x, e.z - P.z), v = Math.max(0, 1 - d / (this.race.era.vmax * 1.4)), own = e.car === P, old = this.era <= 2;
    switch (e.type) {
      case 'lamp': if (e.n) this.note(old ? 440 : 520, t, .22, old ? 'square' : 'triangle', .3); break;
      case 'go': this.note(old ? 880 : 1040, t, .6, old ? 'square' : 'triangle', .35); break;
      case 'fire': if (e.kind === 'mine') { this.note(180, t, .16, 'square', .2 * v, this.out, .5); break; } if (old) this.note(900, t, .3, 'square', .18 * v, this.out, .2); else { this.puff(t, .5, .5 * v, 4200, 400); this.note(320, t, .35, 'sawtooth', .16 * v, this.out, .35); } break;
      case 'boom': case 'wreck': if (old) this.puff(t, .5, .4 * v, 3000, 200, 6); else { this.puff(t, 1.3, .95 * v, 2600, 60); this.note(120, t, .7, 'sine', .8 * v, this.out, .3); } break;
      case 'bump': this.puff(t, .16, .5 * v * e.power + .05 * v, 1400, 200); if (!old) this.note(95, t, .16, 'triangle', .4 * v * e.power, this.out, .5); break;
      case 'scrape': if (own) this.puff(t, .3, .55 * e.power + .08, 5200, 900, 2); break; case 'land': if (own) { this.puff(t, .22, .4 * e.power + .06, 700, 90); } break;
      case 'nitro': if (own) this.puff(t, 1.6, .4, 900, 3800, 3); break;
      case 'pickup': if (own) [660, 880, 1320].forEach((f, i) => this.note(f, t + i * .06, .12, old ? 'square' : 'triangle', .2)); break;
      case 'lap': if (own) [784, 1046].forEach((f, i) => this.note(f, t + i * .1, .18, old ? 'square' : 'triangle', .18)); break;
      case 'finish': if (own) [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.note(f, t + i * .12, .3, old ? 'square' : 'triangle', .25)); break;
    }
  }
  update() {
    if (!ctx || !this.race) return; const R = this.race, P = R.player, t = ctx.currentTime, id = this.era, vm = R.era.vmax, set = (p, v, k = .04) => p.setTargetAtTime(v, t, k);
    const run = (V, c, v, pan) => { const f = Math.min(1.3, Math.abs(c.speed) / vm), g = f * 6.2, rev = id <= 5 ? .25 + f * .75 : g < 1 ? .3 + g * .7 : .5 + (g % 1) * .5, base = id === 1 ? 34 + rev * 70 : id === 2 ? 50 + rev * 130 : id <= 5 ? 46 + rev * 120 : 52 + rev * 168, load = c.input.gas > 0 ? 1 : .55, idle = R.clock < 0 ? .35 + (P.input.gas ? .5 : 0) : 0, hz = base * (1 + idle * .5); V.o.forEach(o => set(o.n.frequency, hz * o.m)); set(V.g.gain, V.vol * v * (.55 + .45 * load)); if (id > 2) set(V.lp.frequency, (id === 10 ? 420 : 700) + rev * load * (id === 10 ? 1500 : 3000)); set(V.pan.pan, pan); };
    run(this.mine, P, P.wreck > 0 ? .1 : 1, 0); let n = null, bd = 1e9; for (const c of R.cars) if (c !== P) { const d = Math.hypot(c.x - P.x, c.z - P.z); if (d < bd) { bd = d; n = c; } } if (n) { const s = (-(n.x - P.x) * Math.sin(P.h) + (n.z - P.z) * Math.cos(P.h)) / (bd + 2); run(this.near, n, Math.max(0, 1 - bd / (vm * .9)) ** 2, id <= 3 ? 0 : Math.max(-1, Math.min(1, s))); }
    const sl = Math.min(1, Math.max(0, Math.abs(P.slip) - vm * .035) / (vm * .11)); set(this.skid.gain, P.air || P.wreck > 0 ? 0 : sl * (id <= 2 ? .04 : .2) + (P.off && P.speed > 4 ? .06 : 0)); set(this.wind.gain, id >= 6 ? (Math.abs(P.speed) / vm) ** 2 * (id === 10 ? .22 : .1) : 0);
  }
  music() {
    const id = this.era, chip = id <= 5, bpm = [0, 0, 132, 138, 126, 140, 134, 142, 128, 132][id], step = 60 / bpm / 4, roots = [[45, 41, 48, 43], [40, 43, 45, 38], [38, 41, 36, 43]][id % 3], hz = m => 440 * 2 ** ((m - 69) / 12), mel = [0, 7, 12, 15, 12, 7, 10, 12, 0, 7, 12, 19, 17, 15, 12, 10], hook = [12, -1, 12, 15, -1, 12, 10, -1, 7, -1, 10, 12, -1, -1, -1, -1]; let n = 0, at = ctx.currentTime + .1; const bus = this.mus = gain(.8, musicBus);
    timer = setInterval(() => { while (at < ctx.currentTime + .25) { const s = n % 16, bar = (n >> 4) % 4, r = roots[bar], sec = (n >> 6) % 4;
      if (s % 2 === 0) this.note(hz(r - 12 + (s % 8 === 6 ? 7 : 0)), at, step * 1.7, chip ? 'triangle' : 'sawtooth', chip ? .5 : .2, bus); if (sec > 0 || id > 5) this.note(hz(r + 12 + mel[(s + bar * 3) % 16]), at, step * 1.1, chip ? 'square' : 'triangle', chip ? .07 : .12, bus); const k = hook[(s + (bar & 1 ? 8 : 0)) % 16]; if (sec >= 2 && k >= 0) this.note(hz(r + 24 + k), at, step * 2.4, chip ? 'square' : 'sawtooth', chip ? .09 : .055, bus);
      if (s % 8 === 0) this.note(130, at, .14, 'sine', .75, bus, .3); if (s % 8 === 4) this.puff(at, .13, chip ? .22 : .32, 5200, 1400, 1, bus); if (s % 2 === 0) this.puff(at, .035, .07, 12000, 8000, 1, bus); at += step; n++; } }, 90);
  }
  stop() { if (!ctx || !this.out) return; clearInterval(timer); const o = this.out, m = this.mus; o.gain.setTargetAtTime(0, ctx.currentTime, .15); m?.gain.setTargetAtTime(0, ctx.currentTime, .3); setTimeout(() => { o.disconnect(); m?.disconnect(); }, 1500); this.race = null; }
}
export function click() { if (!ctx) return; const t = ctx.currentTime, o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'square'; o.frequency.value = 620; g.gain.setValueAtTime(.06, t); g.gain.exponentialRampToValueAtTime(.0005, t + .06); o.connect(g); g.connect(master); o.start(t); o.stop(t + .08); }
