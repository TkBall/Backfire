// The championship: money, parts, points, and what is saved between visits.
import { DRIVERS, freshParts, POINTS, PRIZES } from './drivers.js';
import { ERAS } from './eras.js';

const KEY = 'backfire.season.v1', SET = 'backfire.settings.v1';
const read = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* private browsing: play on without saving */ } };

export const DIFFICULTY = { relaxed: { name: 'Relaxed', pace: .83 }, fair: { name: 'Fair', pace: .91 }, fierce: { name: 'Fierce', pace: .99 } };
export const settings = Object.assign({ difficulty: 'fair', help: true, autoGas: matchMedia('(pointer: coarse)').matches, thumbs: 'stick', meter: false, sound: true, music: true, quality: matchMedia('(pointer: coarse)').matches ? 'low' : 'high', car: { shape: 'super', colour: 0 } }, read(SET));
export const saveSettings = () => write(SET, settings);

export const newSeason = (circuit, car) => ({ circuit, car: { ...car }, round: 0, cash: 1500, parts: freshParts(), ammo: { front: 4, back: 4, nitro: 2 }, frontType: 'rocket', backType: 'rear', points: DRIVERS.map(() => 0), wins: DRIVERS.map(() => 0), places: [] });
export function loadSeason() { const s = read(KEY); if (s) s.car ??= { shape: 'super', colour: 0 }; return s; } // seasons saved before cars could be chosen
export const saveSeason = s => write(KEY, s);

// Rivals spend money too. Each improves the parts that suit their style.
const TASTE = [null, ['tyres', 'engine', 'brakes', 'turbo', 'armour'], ['armour', 'engine', 'turbo', 'tyres', 'brakes'], ['brakes', 'turbo', 'engine', 'tyres', 'armour'], ['engine', 'tyres', 'turbo', 'armour', 'brakes'], ['turbo', 'tyres', 'engine', 'brakes', 'armour'], ['tyres', 'brakes', 'engine', 'turbo', 'armour'], ['turbo', 'engine', 'armour', 'tyres', 'brakes']];
export function rivalParts(driver, round) { const p = freshParts(); let left = Math.round(round * 1.35); for (let n = 0; left > 0 && n < 20; n++) { const id = TASTE[driver][[0, 1, 0, 2, 1, 3, 2, 0, 4, 3, 1, 2, 4, 3, 4, 0, 1, 2, 3, 4][n]]; if (p[id] < 4) { p[id]++; left--; } } return p; }

export function buildGrid(season) {
  // Reverse grid: the championship leader starts at the back. Round one is a set order with you sixth.
  const first = [1, 6, 4, 2, 5, 0, 3, 7], order = season.round === 0 ? first : [...first].sort((a, b) => season.points[a] - season.points[b]);
  return order.map(d => d === 0 ? { driver: 0, parts: season.parts, ammo: { ...season.ammo }, frontType: season.frontType, backType: season.backType }
    : { driver: d, parts: rivalParts(d, season.round), ammo: { front: 3 + (season.round >> 1), back: 3 + (season.round >> 1), nitro: 2 + (season.round >> 2) }, frontType: season.round > 4 && d % 2 ? 'seeker' : 'rocket', backType: DRIVERS[d].mines || season.round > 3 && d % 3 === 0 ? 'mine' : 'rear' });
}
export function singleGrid() { const parts = { engine: 2, turbo: 2, tyres: 2, brakes: 2, armour: 2 }; return [3, 6, 1, 7, 2, 0, 5, 4].map(d => ({ driver: d, parts, ammo: { front: 5, back: 5, nitro: 3 }, frontType: d === 0 || d === 4 ? 'seeker' : 'rocket', backType: DRIVERS[d].mines || d === 0 ? 'mine' : 'rear' })); }

// Applies a finished race to the season and returns what the player earned.
export function settle(season, race) {
  const order = race.results(), me = race.player, prize = PRIZES[me.place - 1];
  order.forEach((c, i) => { const d = DRIVERS.indexOf(c.driver); season.points[d] += POINTS[i]; if (i === 0) season.wins[d]++; });
  season.cash += prize + me.cash; season.ammo = { front: Math.max(3, me.ammo.front), back: Math.max(3, me.ammo.back), nitro: Math.max(1, me.ammo.nitro) };
  season.places.push(me.place); season.round++; saveSeason(season); return { prize, found: me.cash };
}
export const standings = s => DRIVERS.map((d, i) => ({ d, i, points: s.points[i], wins: s.wins[i] })).sort((a, b) => b.points - a.points || b.wins - a.wins);
export const seasonOver = s => s.round >= ERAS.length;
