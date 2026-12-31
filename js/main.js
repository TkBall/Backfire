// Menus, the race loop, and the display on top of the race.
import { TRACKS, buildTrack, BOARD } from './tracks.js';
import { ERAS } from './eras.js';
import { DRIVERS, PARTS, PART_COST, WEAPONS, NITRO_COST, POINTS, CARS, COLOURS, dressPlayer } from './drivers.js';
import { THEMES } from './scenery.js';
import { Race, STEP } from './sim.js';
import { Effects } from './effects.js';
import { Input } from './input.js';
import { RecordedSound, loadRecordings } from './recorded.js';
import { RaceSound, wake, hush, applySound, click } from './audio.js';
import { settings, saveSettings, DIFFICULTY, newSeason, loadSeason, saveSeason, buildGrid, singleGrid, settle, standings, seasonOver } from './career.js';

const $ = id => document.getElementById(id), ui = $('ui'), stage = $('stage'), hud = $('hud'), pads = $('pads'), touch = matchMedia('(pointer: coarse)').matches;
const input = new Input(pads), money = n => '$' + n.toLocaleString('en-US'), clock = t => { if (!isFinite(t)) return '–'; const m = Math.floor(t / 60); return m + ':' + (t - m * 60).toFixed(2).padStart(5, '0'); };
const ordinal = n => n + (['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th'), rgb = c => `rgb(${c})`, chip = d => `<i class="chip" style="background:${d.color};border-color:${d.color2}"></i>`;
let season = loadSeason(), game = null, actions = {};

// ── Page plumbing: every screen is a string of HTML plus a list of what its buttons do
function show(html, acts = {}, over = false) { ui.innerHTML = html; ui.className = over ? 'over' : ''; ui.scrollTop = 0; actions = acts; if (!touch) ui.querySelector('[data-focus]')?.focus({ preventScroll: true }); }
ui.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (!b || b.disabled) return; wake(); click(); const [name, ...args] = b.dataset.do.split(':'); if (!actions[name]) throw new Error('UnknownAction: ' + name); actions[name](...args); });
const pressed = v => `aria-pressed="${!!v}"`;

const maps = {};
function minimap(i) { return maps[i] ??= (() => { const d = TRACKS[i], th = THEMES[d.theme], T = buildTrack(d, { k: 1, halfWidth: 7, runoff: 0, relief: 0, bump: 0 }); let p = ''; for (let n = 0; n < T.N; n += 6) p += `${T.x[n].toFixed(0)},${T.z[n].toFixed(0)} `; return `<svg viewBox="0 0 480 270" aria-hidden="true"><rect width="480" height="270" fill="${rgb(th.ground)}"/><polygon points="${p}" fill="none" stroke="${rgb(th.verge)}" stroke-width="30" stroke-linejoin="round"/><polygon points="${p}" fill="none" stroke="${rgb(th.road.map(v => v * .6 | 0))}" stroke-width="19" stroke-linejoin="round"/><rect x="${T.x[0] - 3}" y="${T.z[0] - 10}" width="6" height="20" fill="#fff"/></svg>`; })(); }
const shot = e => `img/era${e}.jpg`;

// ── Title
function title() {
  season = loadSeason(); const on = season && !seasonOver(season);
  show(`<div class="title"><div class="slices" aria-hidden="true">${ERAS.map((e, i) => `<div style="background-image:url(${shot(e.id)});--x:${[50, 50, 50, 50, 50, 50, 50, 50, 50, 50][i]}%"><span>${e.year}</span></div>`).join('')}</div>
  <div class="card"><div><h1>Backfire</h1><p>Race one circuit through ten eras of racing games, with rockets out of both ends.</p></div>
  <div class="row"><button class="go" data-do="${on ? 'resume' : 'fresh'}" data-focus>${on ? `Continue: ${ERAS[season.round].year}` : 'Start a season'}</button>${on ? '<button class="alt" data-do="fresh">New season</button>' : ''}<button class="alt" data-do="single">Single race</button><button class="alt" data-do="rivals">Rivals</button><button class="alt" data-do="options">Settings</button><claude-share></claude-share></div></div></div>`,
  { resume: roundPage, fresh: () => circuitPage(0), single: () => singlePage(0, 0), rivals: rivalsPage, options: () => settingsPage(title) });
}

function circuitPage(sel) {
  const seg = Object.entries(DIFFICULTY).map(([k, d]) => `<button data-do="diff:${k}" ${pressed(settings.difficulty === k)}>${d.name}</button>`).join('');
  show(`<div class="page"><header><div><h2>Pick your circuit</h2><p class="sub">You will race this one road ten times. The road never changes. The way it is drawn changes completely.</p></div></header>
  <div class="grid">${TRACKS.map((t, i) => `<button class="pick" data-do="pick:${i}" ${pressed(i === sel)}>${minimap(i)}<b>${t.name}</b><span>${t.blurb}</span></button>`).join('')}</div>
  <div><h3 style="margin-bottom:10px">Rival pace</h3><div class="seg" style="max-width:420px">${seg}</div></div>
  <div class="row push"><button class="go" data-do="next" data-focus>Next: choose your car</button><button class="alt" data-do="back">Back</button></div></div>`,
  { pick: i => keepScroll(() => circuitPage(+i)), diff: k => { settings.difficulty = k; saveSettings(); keepScroll(() => circuitPage(sel)); }, back: title, next: () => carPage({ back: () => circuitPage(sel), go: `Race at ${TRACKS[sel].name}`, note: 'You keep this car for all ten rounds.', done: () => { season = newSeason(sel, settings.car); saveSeason(season); roundPage(); } }) });
}

// ── Your car: four bodies with their own strengths, in any of the colours. The last choice is remembered.
const carPic = ({ shape, colour }) => `img/cars/${shape}${colour}.webp`, carName = ({ shape, colour }) => `${CARS[shape].name}, ${COLOURS[colour][0].toLowerCase()}`;
function carPage(o) {
  const { shape, colour } = settings.car, me = CARS[shape], bar = (n, k) => `<div class="stat">${n}<i style="--w:${Math.round(Math.max(.08, Math.min(1, .55 + ((me.stats[k] ?? 1) - 1) * 4.5)) * 100)}%"></i></div>`, set = car => { settings.car = { ...settings.car, ...car }; saveSettings(); keepScroll(() => carPage(o)); };
  show(`<div class="page"><header><div><h2>Choose your car</h2><p class="sub">${o.note} The four are evenly matched over a lap, but each has to be driven differently.</p></div></header>
  <div class="showroom"><img src="${carPic(settings.car)}" alt="${carName(settings.car)}" width="800" height="400"><div><h3>${me.name}</h3><p class="sub">${me.about}</p><div class="bars">${bar('Top speed', 'vmax')}${bar('Acceleration', 'accel')}${bar('Cornering', 'grip')}${bar('Braking', 'brake')}${bar('Toughness', 'toughness')}</div>
  <div class="paints" role="group" aria-label="Paint colour">${COLOURS.map((c, i) => `<button data-do="paint:${i}" ${pressed(i === colour)} aria-label="${c[0]}" title="${c[0]}" style="background:linear-gradient(135deg,${c[1]} 68%,${c[2]} 68%)"></button>`).join('')}</div></div></div>
  <div class="grid cars">${Object.entries(CARS).map(([k, c]) => `<button class="pick" data-do="body:${k}" ${pressed(k === shape)}><img src="${carPic({ shape: k, colour })}" alt="" width="800" height="400"><b>${c.name}</b></button>`).join('')}</div>
  <p class="note">Your colour and the way the car drives apply in every era. The body shape itself appears from 2002, once games could draw it.</p>
  <div class="row push"><button class="go" data-do="done" data-focus>${o.go}</button><button class="alt" data-do="back">Back</button></div></div>`,
  { body: k => set({ shape: k }), paint: i => set({ colour: +i }), done: o.done, back: o.back });
}
function keepScroll(f) { const y = ui.scrollTop, x = ui.querySelector('.eras')?.scrollLeft; f(); ui.scrollTop = y; const e = ui.querySelector('.eras'); if (e && x !== undefined) e.scrollLeft = x; }

function singlePage(era, tr) {
  show(`<div class="page"><header><div><h2>Single race</h2><p class="sub">Any circuit, any era, with a mid-range car. Nothing here affects your season.</p></div></header>
  <div class="eras">${ERAS.map((e, i) => `<button data-do="era:${i}" ${pressed(i === era)}><img src="${shot(e.id)}" alt=""><b>${e.year}</b><small>${e.name}</small></button>`).join('')}</div>
  <div class="grid">${TRACKS.map((t, i) => `<button class="pick" data-do="pick:${i}" ${pressed(i === tr)}>${minimap(i)}<b>${t.name}</b><span>${t.blurb}</span></button>`).join('')}</div>
  <div class="row push"><button class="go" data-do="start" data-focus>${TRACKS[tr].name}, ${ERAS[era].year}</button><button class="alt" data-do="car">Car: ${carName(settings.car)}</button><button class="alt" data-do="back">Back</button></div></div>`,
  { car: () => { const here = () => singlePage(era, tr); carPage({ back: here, done: here, go: 'Use this car', note: 'For single races. Your season keeps the car it started with.' }); }, era: i => keepScroll(() => singlePage(+i, tr)), pick: i => keepScroll(() => singlePage(era, +i)), back: title, start: () => { dressPlayer(settings.car); briefing(era, tr, singleGrid(), () => singlePage(era, tr)); } });
}

// ── Season hub: where you are in history, the table, and the way to the garage
function table(rows) { return `<table class="table"><thead><tr><th></th><th>Driver</th><th class="n">Wins</th><th class="n">Points</th></tr></thead>${rows.map((r, n) => `<tr class="${r.i ? '' : 'me'}"><td>${n + 1}</td><td>${chip(r.d)}${r.d.name}</td><td class="n">${r.wins}</td><td class="n">${r.points}</td></tr>`).join('')}</table>`; }
function timeline() { return `<div class="eras">${ERAS.map((e, i) => `<div class="${i === season.round ? 'now' : i > season.round ? 'todo' : ''}"><img src="${shot(e.id)}" alt=""><b>${e.year}</b><small>${i < season.round ? 'Finished ' + ordinal(season.places[i]) : i === season.round ? 'Up next' : e.name}</small></div>`).join('')}</div>`; }
function roundPage() {
  dressPlayer(season.car);
  if (seasonOver(season)) return championPage(); const e = ERAS[season.round], rank = standings(season).findIndex(r => !r.i) + 1;
  show(`<div class="page"><header><div><h2>Round ${season.round + 1}: ${e.year}</h2><p class="sub">${TRACKS[season.circuit].name}. ${e.view}.${season.round ? ` You are ${ordinal(rank)} in the championship.` : ' You start sixth on the grid.'}</p></div><div class="cash">${money(season.cash)}</div></header>${timeline()}
  <div class="row"><button class="go" data-do="race" data-focus>Race ${e.year}</button><button class="alt" data-do="garage">Garage</button><button class="alt" data-do="home">Title</button></div>
  <div class="two">${table(standings(season))}<div><h3 style="margin-bottom:8px">How the grid works</h3><p class="sub">The championship leader starts at the back and the last driver starts at the front. Points for each finish are ${POINTS.join(', ')}.</p></div></div></div>`,
  { race: () => briefing(season.round, season.circuit, buildGrid(season), roundPage, true), garage: garagePage, home: title }); ui.querySelector('.now')?.scrollIntoView({ inline: 'center', block: 'nearest' });
}

function garagePage() {
  const s = season, W = k => { const w = WEAPONS[k], key = w.slot === 'front' ? 'frontType' : 'backType'; return `<button data-do="equip:${key}:${k}" ${pressed(s[key] === k)}><b>${w.name}</b>${w.does}<br>${money(w.cost)} each</button>`; }, buy = (cost, act, stop) => `<button class="buy" data-do="${act}" ${stop || s.cash < cost ? 'disabled' : ''}>${stop || money(cost)}</button>`;
  const ammo = (slot, name) => { const w = WEAPONS[s[slot + 'Type']]; return `<div class="part"><div><h3>${name}: ${s.ammo[slot]} of 9</h3><p>Buy one ${w.name.toLowerCase()}</p></div>${buy(w.cost, 'ammo:' + slot, s.ammo[slot] >= 9 && 'Full')}</div>`; };
  show(`<div class="page"><header><h2>Garage</h2><img class="mine" src="${carPic(s.car)}" alt="Your car: ${carName(s.car)}" width="800" height="400"><div class="cash">${money(s.cash)}</div></header><div class="garage">
  <section>${PARTS.map(p => { const l = s.parts[p.id]; return `<div class="part"><div><h3>${p.name}</h3><p>${p.does}</p><div class="pips" aria-label="Level ${l} of 4">${[0, 1, 2, 3].map(i => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</div></div>${buy(PART_COST[l], 'part:' + p.id, l >= 4 && 'Maxed')}</div>`; }).join('')}</section>
  <section><h3>Fire forwards</h3><div class="choice">${W('rocket')}${W('seeker')}</div>${ammo('front', 'Loaded')}<h3 style="margin-top:22px">Fire backwards</h3><div class="choice">${W('rear')}${W('mine')}</div>${ammo('back', 'Loaded')}<div class="part" style="margin-top:12px"><div><h3>Nitro: ${s.ammo.nitro} of 6</h3><p>A short, violent shove</p></div>${buy(NITRO_COST, 'nitro', s.ammo.nitro >= 6 && 'Full')}</div></section></div>
  <div class="row push"><button class="go" data-do="done" data-focus>Done</button></div></div>`,
  { part: id => { s.cash -= PART_COST[s.parts[id]]; s.parts[id]++; saveSeason(s); keepScroll(garagePage); }, equip: (k, v) => { s[k] = v; saveSeason(s); keepScroll(garagePage); }, ammo: slot => { s.cash -= WEAPONS[s[slot + 'Type']].cost; s.ammo[slot]++; saveSeason(s); keepScroll(garagePage); }, nitro: () => { s.cash -= NITRO_COST; s.ammo.nitro++; saveSeason(s); keepScroll(garagePage); }, done: roundPage });
}

function rivalsPage() {
  const bar = (n, v) => `<div class="stat">${n}<i style="--w:${Math.round(Math.max(.05, Math.min(1, v)) * 100)}%"></i></div>`;
  show(`<div class="page"><header><h2>Your rivals</h2></header><ul class="riv">${DRIVERS.slice(1).map(d => `<li style="--c:${d.color}"><h3>${d.name}</h3><em>${d.style}</em><p>${d.about}</p>${bar('Cornering', (d.pace - .93) / .12)}${bar('Late braking', (d.brake - .92) / .24)}${bar('Aggression', Math.max(d.ram, d.nerve * .7))}${bar('Shoots', (d.front + d.rear) / 1.6)}${bar('Mistakes', d.wobble)}</li>`).join('')}</ul><div class="row push"><button class="go" data-do="back" data-focus>Back</button></div></div>`, { back: title });
}

// Thumb stick and throttle lever from 2002 onwards, unless the player prefers buttons.
function thumbMode() { input.analogue = touch && settings.thumbs === 'stick' && game?.era.id >= 8; for (const e of [pads, document.body]) e.classList.toggle('analogue', input.analogue); $('meter').hidden = !(settings.meter && game?.running); }
function settingsPage(back, over = false) {
  const seg = (key, opts) => `<div class="seg">${opts.map(([v, n]) => `<button data-do="set:${key}:${v}" ${pressed(String(settings[key]) === String(v))}>${n}</button>`).join('')}</div>`, onoff = [[true, 'On'], [false, 'Off']], item = (n, p, c) => `<div class="set"><div><h3>${n}</h3><p>${p}</p></div>${c}</div>`;
  show(`<div class="page" style="max-width:760px"><header><h2>Settings</h2></header><div>${item('Rival pace', 'Takes effect from the next race', seg('difficulty', Object.entries(DIFFICULTY).map(([k, d]) => [k, d.name])))}${item('Steering help', 'Follows the road gently, and helps you catch slides from 2002 onwards', seg('help', onoff))}${touch ? item('Touch controls, 2002 onwards', 'Stick and lever: steer with your left thumb, push the right-hand lever up to accelerate and down to brake', seg('thumbs', [['stick', 'Stick and lever'], ['pads', 'Buttons']])) : ''}${item('Automatic throttle', touch ? 'Accelerates for you unless you brake. Not used with the stick and lever' : 'Accelerates for you unless you brake', seg('autoGas', onoff))}${item('Sound', 'Engines, weapons and everything else', seg('sound', onoff))}${item('Music', 'Plays in the eras from 1982 to 2011', seg('music', onoff))}${item('Detail', 'Choose lighter if the last two eras run slowly. Takes effect from the next race', seg('quality', [['high', 'Full'], ['low', 'Lighter']]))}${item('Show frame rate', 'Pictures drawn per second. 60 is smooth, under 30 feels slow. The slowest picture shows up stutters: 17 ms is perfect', seg('meter', onoff))}</div>
  <p class="sub">Keyboard: arrows or WASD to drive, Space fires forwards, B fires backwards, Shift for nitro, C changes camera in the 3D eras, P pauses. A gamepad works too.</p>
  <p class="note">Car model for 2002 onwards: “Car Concept” by Eric Chadwick, © Darmstadt Graphics Group, CC BY 4.0, changed: simplified, reshaped, repainted, new wings, wheels and bodywork. Sounds for 2002 onwards built from CC0 recordings on OpenGameArt, including work by qubodup and Black Lodge Games. Skies and road surfaces from Poly Haven and ambientCG (CC0). Trees grown with EZ-Tree by Daniel Greenheck (MIT). Drawn with three.js (MIT).</p>
  <div class="row push"><button class="go" data-do="back" data-focus>Back</button></div></div>`,
  { set: (k, v) => { settings[k] = v === 'true' ? true : v === 'false' ? false : v; saveSettings(); applySound(); pads.classList.toggle('auto', settings.autoGas); thumbMode(); keepScroll(() => settingsPage(back, over)); }, back }, over);
}

// ── Before the race: tell the story while everything loads behind it
async function briefing(eraIdx, trackIdx, entries, quit, forSeason = false) {
  const era = ERAS[eraIdx]; const keys = touch && era.id >= 8 && settings.thumbs === 'stick' ? '<span><b>Left thumb</b> steers: the stick appears where you touch. <b>Right thumb</b> works the lever: up to accelerate, down to brake. The further you push, the more you get.</span>' : touch ? '<span><b>Left thumb</b> steers. <b>Right thumb</b> brakes, boosts and fires. The red buttons shoot forwards and backwards.</span>' : '<span><b>Arrows or WASD</b> drive</span><span><b>Space</b> fires forwards</span><span><b>B</b> fires backwards</span><span><b>Shift</b> nitro</span>' + (era.id > 5 ? '<span><b>C</b> camera</span>' : '');
  show(`<div class="brief" style="background-image:url(${shot(era.id)})"><div class="panel"><div class="year">${era.year}</div><h2>${era.name}</h2><p>${era.note}</p><p class="keys">${keys}</p><div class="bar"><i id="load"></i></div><p class="note" id="loadmsg">Loading ${TRACKS[trackIdx].name}</p><div class="row"><button class="go" id="gobtn" data-do="go" disabled style="opacity:.45">Loading</button><button class="alt" data-do="quit">Back</button></div></div></div>`,
  { go: () => { if (game?.ready) beginRace(); }, quit: () => { endGame(); quit(); } });
  endGame(); const mine = game = { era, quit, forSeason, trackIdx, eraIdx, entries, ready: false }; const step = (f, m) => { const b = $('load'); if (b && game === mine) { b.style.width = f * 100 + '%'; $('loadmsg').textContent = m; } };
  try {
    const race = mine.race = new Race({ track: TRACKS[trackIdx], era, entries, pace: DIFFICULTY[settings.difficulty].pace, aids: settings.help }); mine.fx = new Effects(race); stage.innerHTML = ''; const c = mine.canvas = document.createElement('canvas'); stage.append(c); layout(); await document.fonts?.load?.('900 40px "Saira Extra Condensed"').catch(() => {});
    if (era.renderer === 'world') { const { WorldRenderer } = await import('./render3d.js'); mine.view = new WorldRenderer(c, race, mine.fx, { quality: settings.quality }); } else { const m = await import('./render2d.js'); mine.view = new { board: m.BoardRenderer, scroll: m.ScrollRenderer, floor: m.FloorRenderer }[era.renderer](c, race, mine.fx); }
    if (era.id >= 8) { step(.04, 'Tuning the engines'); wake(); await loadRecordings(); }
    await mine.view.init(step); if (game !== mine) { mine.view.dispose(); return; } layout(); mine.view.render(STEP); mine.ready = true; step(1, 'Ready when you are'); const b = $('gobtn'); b.disabled = false; b.style.opacity = 1; b.textContent = 'Go racing'; if (!touch) b.focus({ preventScroll: true });
  } catch (err) { if (game === mine) $('loadmsg').textContent = 'This era could not load: ' + err.message; throw err; }
}

// Early single-screen eras get side bars, like a hand-held console, so thumbs never cover the road.
function layout() {
  if (!game?.canvas) return; const W = innerWidth, H = innerHeight, board = game.era.renderer === 'board', tall = H > W; let l = 0, r = 0, t = 0, b = 0;
  if (board && !tall) { l = r = touch ? Math.min(150, W * .19) : Math.max(0, Math.min(150, W * .12)); b = touch ? 0 : 54; t = touch ? 0 : 10; } else if (touch && tall) { b = board ? 250 : 235; t = board ? 76 : 0; } else if (board) { t = 92; b = 60; }
  Object.assign(stage.style, { left: l + 'px', right: r + 'px', top: t + 'px', bottom: b + 'px' }); hud.classList.toggle('side', board && !tall); pads.classList.toggle('side', board && !tall); const dpr = Math.min(devicePixelRatio || 1, 2);
  if (game.era.renderer !== 'world') { game.canvas.width = Math.max(2, (W - l - r) * dpr | 0); game.canvas.height = Math.max(2, (H - t - b) * dpr | 0); } game.view?.buf !== undefined || game.view?.R ? game.view.resize() : 0;
}
addEventListener('resize', layout);

function beginRace() {
  show(''); const g = game, R = g.race; wake(); g.sound = new (g.era.id >= 8 ? RecordedSound : RaceSound)(R); g.running = true; g.paused = false; g.last = performance.now(); g.acc = 0; g.hudT = 0; input.active = true; input.reset(); thumbMode(); hud.hidden = false; hud.className = 'e' + g.era.id + (hud.classList.contains('side') ? ' side' : ''); pads.hidden = !touch; pads.classList.toggle('auto', settings.autoGas); $('h-time').textContent = '';
  $('h-list').innerHTML = R.cars.map(() => '<li><i></i><span></span></li>').join(''); const m = $('h-map'); if (g.era.id > 3) { let p = ''; for (let n = 0; n < R.T.N; n += 6) p += `${(R.T.x[n] / R.T.k).toFixed(0)},${(R.T.z[n] / R.T.k).toFixed(0)} `; m.setAttribute('viewBox', `0 0 ${BOARD.w} ${BOARD.h}`); m.innerHTML = `<polygon points="${p}" fill="none" stroke="#000" stroke-opacity=".55" stroke-width="22"/><polygon points="${p}" fill="none" stroke="#fff" stroke-width="9"/>` + R.cars.map(c => `<circle r="${c.isPlayer ? 15 : 11}" fill="${c.driver.color}" stroke="${c.isPlayer ? '#fff' : '#000'}" stroke-width="4"/>`).join(''); g.dots = [...m.querySelectorAll('circle')]; } else { m.innerHTML = ''; g.dots = null; }
  layout(); requestAnimationFrame(loop);
}

// Frame rate over each second, and the longest wait between two pictures (17 ms is perfect; a much bigger number is a stutter). The last figure is how sharp the picture is being drawn to keep up.
let frames = 0, since = 0, last = 0, worst = 0; function meter(now) { frames++; if (last) worst = Math.max(worst, now - last); last = now; if (now - since < 1000) return; const s = since && now - since < 4000 ? `${Math.round(frames * 1000 / (now - since))} fps, slowest ${Math.round(worst)} ms${game.view.scale < 1 ? `, picture at ${Math.round(game.view.scale * 100)}%` : ''}` : ''; if (s) $('meter').textContent = s; since = now; frames = 0; worst = 0; }

function loop(now) {
  const g = game; if (!g?.running) return; requestAnimationFrame(loop); if (g.paused) { g.last = now; return; } const dt = Math.min(.1, (now - g.last) / 1000); g.last = now; g.acc += dt; let n = 0;
  while (g.acc >= STEP && n++ < 6) { g.acc -= STEP; if (!g.race.player.done) input.apply(g.race, STEP); g.race.step(); for (const e of g.race.events) { g.fx.event(e); g.view.event?.(e); g.sound.event(e); announce(e, g.race); } g.race.events = []; g.fx.update(STEP); } if (n > 6) g.acc = 0;
  if (settings.meter) meter(now); g.sound.update(g.view.inside); g.view.render(Math.max(dt, .001)); g.hudT -= dt; if (g.hudT <= 0) { g.hudT = .1; drawHud(g.race); } if (g.dots) g.race.cars.forEach((c, i) => { g.dots[i].setAttribute('cx', c.x / g.race.T.k); g.dots[i].setAttribute('cy', c.z / g.race.T.k); });
  if (g.over !== undefined && (g.over -= dt) <= 0) finish();
}

let msgTimer = 0; function say(text, secs = 1.4) { const m = $('h-msg'); m.textContent = text; m.classList.add('on'); clearTimeout(msgTimer); msgTimer = setTimeout(() => m.classList.remove('on'), secs * 1000); }
function announce(e, R) {
  const P = R.player; switch (e.type) {
    case 'lamp': if (e.n) say(String(4 - e.n), .9); break; case 'go': say('Go!', .9); break;
    case 'boom': if (e.victim === P && e.by !== P) say(`Hit by ${e.by.driver.name}`); else if (e.by === P && e.victim) say(e.victim === P ? 'Your own mine!' : `You got ${e.victim.driver.name}!`); break;
    case 'wreck': if (e.car === P) say('Wrecked!', 1.8); break; case 'pickup': if (e.car === P) say({ cash: '+$150', nitro: '+1 nitro', ammo: '+1 front, +1 rear', repair: 'Repaired' }[e.kind], .9); break;
    case 'lap': if (e.car === P && e.lap < R.laps) say(e.lap === R.laps - 1 ? 'Final lap' : clock(e.time)); break; case 'finish': if (e.car === P) { say(`Finished ${ordinal(e.place)}`, 3); game.over = 2.8; } break;
  }
}
const arrow = up => `<svg viewBox="0 0 24 24"><path d="${up ? 'M12 3 5 11h4v9h6v-9h4z' : 'm12 21 7-8h-4V4H9v9H5z'}"/></svg>`;
function drawHud(R) {
  const P = R.player; $('h-pos').innerHTML = `<b>${P.place}</b><span>/${R.cars.length}</span>`; $('h-lap').textContent = `Lap ${Math.max(1, Math.min(P.lap, R.laps))}/${R.laps}`; $('h-time').innerHTML = R.clock > 0 ? `${clock(R.clock - P.lapStart)}<br>${isFinite(P.best) ? 'Best ' + clock(P.best) : ''}` : '';
  const li = $('h-list').children; [...R.cars].sort((a, b) => a.place - b.place).forEach((c, i) => { li[i].className = c.isPlayer ? 'me' : ''; li[i].firstChild.style.cssText = `--c:${c.driver.color};--d:${c.driver.color2}`; li[i].lastChild.textContent = c.driver.name; });
  $('h-speed').innerHTML = `<b>${Math.round(Math.max(0, P.speed) * (R.era.vmax < 30 ? 7 : R.era.vmax < 50 ? 5 : R.era.vmax < 60 ? 4.4 : 3.6))}</b> km/h`; const h = $('h-health'); h.firstChild.style.width = Math.max(0, P.health) + '%'; h.style.setProperty('--h', P.health > 50 ? '#35e07a' : P.health > 25 ? '#ffc23a' : '#ff3a2a');
  $('h-ammo').innerHTML = `<span>${arrow(1)}${P.ammo.front}</span><span>${arrow(0)}${P.ammo.back}</span><span>N ${P.ammo.nitro}</span>`; for (const i of pads.querySelectorAll('[data-n]')) i.textContent = P.ammo[i.dataset.n]; if (P.wrongWay > 1) say('Wrong way', .4);
}

function pause() { if (!game?.running || game.paused || game.race.player.done) return; game.paused = true; hush(); input.reset(); show(`<div class="page" style="max-width:520px;justify-content:center"><h2>Paused</h2><button class="go" data-do="on" data-focus>Carry on</button><button class="alt" data-do="again">Restart race</button><button class="alt" data-do="opt">Settings</button><button class="alt" data-do="quit">Leave race</button></div>`, { on: resume, again: () => { const { eraIdx, trackIdx, entries, quit, forSeason } = game; briefing(eraIdx, trackIdx, entries, quit, forSeason); }, opt: () => settingsPage(() => { game.paused = false; pause(); }, true), quit: () => { const q = game.quit; endGame(); q(); } }, true); }
function resume() { show(''); game.paused = false; applySound(); }
$('h-pause').onclick = pause; document.addEventListener('visibilitychange', () => document.hidden && pause());
addEventListener('keydown', e => { if (e.code === 'KeyP' || e.code === 'Escape') { if (game?.paused) resume(); else pause(); } if (e.code === 'KeyC' && game?.running) game.view.toggleView?.(); });

function finish() {
  const g = game, R = g.race; g.running = false; input.active = false; hud.hidden = pads.hidden = true; let n = 0; while (R.finished.length < R.cars.length && n++ < 60 * 45) { R.step(); R.events = []; } // let the others reach the line
  const P = R.player, order = R.results(), pay = g.forSeason ? settle(season, R) : null, first = order[0].finishTime, fast = Math.min(...order.map(c => c.best)), last = g.quit, idx = [g.eraIdx, g.trackIdx, g.entries]; g.sound.stop();
  show(`<div class="page"><header><div><div class="big">${ordinal(P.place)}</div><h2 style="margin-top:14px">${TRACKS[g.trackIdx].name}, ${g.era.year}</h2></div>${pay ? `<div style="text-align:right"><div class="cash">+${money(pay.prize + pay.found)}</div><p class="sub">${money(pay.prize)} prize${pay.found ? `, ${money(pay.found)} picked up` : ''}</p></div>` : ''}</header>
  <div class="two"><table class="table"><thead><tr><th></th><th>Driver</th><th class="n">Best lap</th><th class="n">${'Time'}</th></tr></thead>${order.map((c, i) => `<tr class="${c.isPlayer ? 'me' : ''}"><td>${i + 1}</td><td>${chip(c.driver)}${c.driver.name}</td><td class="n">${c.best === fast ? '<b>' + clock(c.best) + '</b>' : clock(c.best)}</td><td class="n">${c.done ? (i ? '+' + (c.finishTime - first).toFixed(2) : clock(c.finishTime)) : 'Not classified'}</td></tr>`).join('')}</table>
  ${pay ? `<div><h3 style="margin-bottom:6px">Championship</h3>${table(standings(season))}</div>` : `<div><p class="sub">Try the same circuit in another era and see how your lap time holds up.</p></div>`}</div>
  <div class="row push">${pay ? `<button class="go" data-do="next" data-focus>${seasonOver(season) ? 'See the final table' : 'On to ' + ERAS[season.round].year}</button><button class="alt" data-do="garage" ${seasonOver(season) ? 'hidden' : ''}>Garage</button>` : '<button class="go" data-do="again" data-focus>Race again</button><button class="alt" data-do="next">Change race</button>'}</div></div>`, { next: () => { endGame(); last(); }, garage: () => { endGame(); garagePage(); }, again: () => briefing(...idx, last) });
}

function championPage() {
  const t = standings(season), rank = t.findIndex(r => !r.i) + 1, best = Math.min(...season.places);
  show(`<div class="page"><header><div><h2>${rank === 1 ? 'Champion of every era' : `Season over: ${ordinal(rank)}`}</h2><p class="sub">${rank === 1 ? `Ten rounds at ${TRACKS[season.circuit].name}, from white dots to photographed skies, and nobody scored more than you.` : `${t[0].d.name} takes the title with ${t[0].points} points. Your best finish was ${ordinal(best)}.`}</p></div></header>${timeline()}<div class="two">${table(t)}<div class="row"><button class="go" data-do="fresh" data-focus>New season</button><button class="alt" data-do="home">Title</button></div></div></div>`, { fresh: () => circuitPage((season.circuit + 1) % TRACKS.length), home: title });
}

function endGame() { $('meter').hidden = true; if (!game) return; game.running = false; game.sound?.stop(); input.active = false; hud.hidden = pads.hidden = true; if (game.ready) game.view.dispose(); stage.innerHTML = ''; game = null; }

window.backfire = { get game() { return game; }, briefing, singleGrid, beginRace, finish }; // handy when testing from the console
title();
