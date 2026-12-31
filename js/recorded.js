// Sound for 2002 onwards: recorded and modelled clips, blended live by revs, throttle, speed and distance.
import { RaceSound, ctx } from './audio.js';
import { REDLINE } from './sim.js';

let bank = null; // decoded clips, shared by every race
export async function loadRecordings() {
  if (bank || !ctx) return; const { CLIPS, LOOPS, RPMS } = await import('../snd/recordings.js'), clips = {};
  await Promise.all(Object.entries(CLIPS).map(async ([name, text]) => { clips[name] = await ctx.decodeAudioData(Uint8Array.from(atob(text), c => c.charCodeAt(0)).buffer); }));
  bank = { clips, loops: LOOPS, rpms: RPMS };
}
const LEAD = .1, clamp = (v, a, b) => v < a ? a : v > b ? b : v, glide = (param, v, k = .05) => param.setTargetAtTime(v, ctx.currentTime, k);
const gain = (v, out) => { const g = ctx.createGain(); g.gain.value = v; g.connect(out); return g; }, filter = (type, f, q, out) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(out); return b; };
function loop(name, out, when = ctx.currentTime + .03) { const s = ctx.createBufferSource(); s.buffer = bank.clips[name]; s.loop = true; s.loopStart = LEAD; s.loopEnd = LEAD + bank.loops[name]; s.connect(out); s.start(when, LEAD); return s; }
function space(seconds, bright, out) { // a room or an open street, as an echo pattern
  const n = Math.floor(seconds * ctx.sampleRate), b = ctx.createBuffer(2, n, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let l = 0; for (let i = 0; i < n; i++) { l += ((Math.random() * 2 - 1) - l) * bright; d[i] = l * Math.exp(-5.5 * i / n); } } const v = ctx.createConvolver(); v.buffer = b; v.connect(out); return v;
}

// One car's engine: every recorded speed runs in step, and only the two nearest the current revs are heard.
class Engine {
  constructor(out, rpms, both) { const at = ctx.currentTime + .05; this.mix = gain(0, out); this.set = rpms.map(r => ({ r, on: this.part(`e${r}on`, at), off: both ? this.part(`e${r}off`, at) : null })); }
  part(name, at) { const g = gain(0, this.mix); return { g: g.gain, s: loop(name, g, at) }; }
  run(rpm, load, volume, doppler = 1) {
    const S = this.set, x = clamp(rpm, S[0].r * .5, REDLINE * 1.06); let k = 0; while (k < S.length - 2 && x > S[k + 1].r) k++; const t = clamp(Math.log(x / S[k].r) / Math.log(S[k + 1].r / S[k].r), 0, 1);
    S.forEach((p, i) => { const w = i === k ? 1 - t : i === k + 1 ? t : 0; for (const [v, amount] of [[p.on, p.off ? load : 1], [p.off, 1 - load]]) if (v) { glide(v.g, w * amount, .035); glide(v.s.playbackRate, clamp(x / p.r * doppler, .1, 4), .03); } }); glide(this.mix.gain, volume, .04);
  }
}

export class RecordedSound extends RaceSound {
  build() {
    this.cabin = 0; this.load = 0; this.scraping = 0; const out = this.out;
    // Outside: a little echo off the barriers. Inside: engine dulled by the bulkhead, with a boomy cabin around it.
    this.street = gain(.2, out); this.streetIn = space(.9, .35, this.street); this.room = gain(0, out); this.roomIn = space(.16, .16, this.room);
    this.engTone = filter('lowpass', 9000, .6, out); this.engTone.connect(this.streetIn); this.engTone.connect(this.roomIn); this.boom = filter('peaking', 125, 1.1, this.engTone); this.boom.gain.value = 0; this.mine = new Engine(this.boom, bank.rpms, true);
    this.others = [0, 1].map(() => { const pan = ctx.createStereoPanner(); pan.connect(out); pan.connect(this.streetIn); const tone = filter('lowpass', 5000, .5, pan); return { pan, tone, eng: new Engine(tone, [1700, 3900, 6600], false) }; });
    const bed = name => { const g = gain(0, out); return { g: g.gain, s: loop(name, g) }; }; this.squeal = bed('squeal'); this.gravel = bed('gravel'); this.scrapeBed = bed('scrape'); this.road = bed('road'); this.wind = bed('wind');
  }
  play(name, volume = 1, { rate = 1, delay = 0, muffle = 0, pan = 0 } = {}) {
    if (volume < .01) return; const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(); s.buffer = bank.clips[name]; s.playbackRate.value = rate * (.95 + Math.random() * .1); g.gain.value = volume; p.pan.value = pan; p.connect(this.out); p.connect(this.streetIn);
    g.connect(filter('lowpass', Math.max(500, 15000 * (1 - muffle) * (this.cabin ? .45 : 1)), .5, p)); s.connect(g); s.start(ctx.currentTime + delay);
  }
  side(x, z) { const P = this.race.player, dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz) + 3; return clamp((-dx * Math.sin(P.h) + dz * Math.cos(P.h)) / d * .9, -.9, .9); }
  event(e) {
    if (!ctx || !this.race) return; const P = this.race.player, d = e.x === undefined ? 0 : Math.hypot(e.x - P.x, e.z - P.z), near = 1 / (1 + (d / 16) ** 1.5), own = e.car === P, at = { delay: d / 340, muffle: clamp(d / 220, 0, .9), pan: d > 2 ? this.side(e.x, e.z) : 0 }, any = a => a[Math.random() * a.length | 0];
    switch (e.type) {
      case 'boom': case 'wreck': this.play(e.type === 'wreck' || e.power > .8 ? 'boom1' : 'boom2', 1.5 * Math.max(near, .05), at); break;
      case 'fire': e.kind === 'mine' ? this.play('drop', .8 * near, at) : this.play('launch', 1.1 * near, at); break;
      case 'bump': this.play(any(['hit1', 'hit2', 'hit3']), (.25 + .9 * e.power) * near, at); break;
      case 'scrape': if (own) { this.scraping = Math.max(this.scraping, .35 + e.power); if (e.power > .12) this.play(any(['hit1', 'hit2', 'hit3']), .3 + e.power, { pan: this.side(e.x, e.z) }); } break;
      case 'land': if (own) this.play('land', .5 + e.power * .7); break;
      case 'shift': if (own && !this.race.over) this.play('shift', this.cabin ? .5 : .28, { rate: e.up ? 1.08 : .92 }); break;
      case 'nitro': if (own) this.play('launch', .7, { rate: 1.5 }); break;
      default: super.event(e);
    }
  }
  update(inside) {
    if (!ctx || !this.race) return; const R = this.race, P = R.player, vm = R.era.vmax, f = Math.abs(P.speed) / vm, revs = P.rpm / REDLINE, dead = P.wreck > 0;
    if (!!inside !== !!this.cabin) { this.cabin = inside ? 1 : 0; glide(this.engTone.frequency, inside ? 2300 : 9000, .15); glide(this.boom.gain, inside ? 5 : 0, .15); glide(this.room.gain, inside ? .8 : 0, .15); glide(this.street.gain, inside ? .06 : .2, .15); }
    const pull = P.input.gas > 0 && P.shift === 0 && !dead ? 1 : 0; if (this.load > .7 && !pull && P.shift === 0 && P.rpm > 5000) for (let i = 0, t = .06; i < 2 + Math.random() * 3; i++, t += .05 + Math.random() * .11) this.play('pop' + (1 + (Math.random() * 3 | 0)), .3 + Math.random() * .35, { delay: t, muffle: this.cabin ? .5 : 0 });
    this.load += (pull - this.load) * .35; this.flutter = (this.flutter ?? 0) * .9 + (Math.random() - .5) * (.0035 + (P.off ? .012 : 0)); // real revs are never perfectly still
    this.mine.run(P.rpm * (1 + this.flutter), this.load, dead ? 0 : (.42 + .5 * revs) * (.62 + .38 * this.load) * (P.shift > 0 ? .45 : 1) * (P.nitro > 0 ? 1.12 : 1));
    const list = R.cars.filter(c => c !== P && c.wreck <= 0).map(c => ({ c, d: Math.hypot(c.x - P.x, c.z - P.z) })).sort((a, b) => a.d - b.d);
    this.others.forEach((o, i) => { const n = list[i]; if (!n) return o.eng.run(2000, 1, 0); const { c, d } = n, closing = ((c.vx - P.vx) * (c.x - P.x) + (c.vz - P.vz) * (c.z - P.z)) / (d + 1); o.eng.run(c.rpm * (i ? .97 : 1.03), 1, .6 / (1 + (d / 11) ** 1.6) * (.5 + .5 * c.rpm / REDLINE) * (c.input.gas > 0 ? 1 : .6), 340 / (340 + clamp(closing, -90, 90))); glide(o.pan.pan, this.side(c.x, c.z), .08); glide(o.tone.frequency, clamp(6500 / (1 + d / 40), 700, 6500) * (this.cabin ? .4 : 1), .1); });
    const ground = !P.air && !dead, slide = ground && !P.off ? clamp((Math.abs(P.slip) - vm * .032) / (vm * .1) + (P.input.brake > .85 && f > .3 ? .16 : 0), 0, 1) : 0, wet = R.T.def.wet;
    glide(this.squeal.g, slide * (wet ? .12 : .5) * (this.cabin ? .7 : 1), .06); glide(this.squeal.s.playbackRate, .86 + f * .3 + slide * .08, .08); glide(this.gravel.g, ground && P.off ? clamp(f * 2.4, 0, .85) : 0, .05); glide(this.gravel.s.playbackRate, .8 + f, .1);
    glide(this.scrapeBed.g, this.scraping, .03); this.scraping *= .86; glide(this.road.g, ground ? f * (this.cabin ? .55 : .25) * (wet ? 1.4 : 1) : 0, .08); glide(this.road.s.playbackRate, .6 + f * .6, .1); glide(this.wind.g, f * f * (this.cabin ? .5 : .42), .1); glide(this.wind.s.playbackRate, .7 + f * .7, .2);
  }
  stop() { if (this.out && this.race) for (const v of [...this.mine.set, ...this.others.flatMap(o => o.eng.set)].flatMap(p => [p.on, p.off]).concat(this.squeal, this.gravel, this.scrapeBed, this.road, this.wind)) v?.s.stop(ctx.currentTime + 1.4); super.stop(); }
}
