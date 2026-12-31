// The player and seven rivals. The numbers below ARE the driving styles.
//   pace      how close to the limit they corner        brake     how late they brake (1 = perfect)
//   line      metres they drift from the ideal line     wobble    how often they make small mistakes
//   nerve     how willing they are to pass / squeeze    ram       how much they steer INTO rivals
//   front     how quickly they shoot forwards           rear      how quickly they shoot backwards
//   nitro     how freely they spend nitro               defend    how much they cover the inside line
//   look      body shape (shapes.js), racing number, paint scheme (liveries.js), rear wing, wheels and sponsor for the 2002+ car model
export const DRIVERS = [
  { name: 'You', color: '#e5261f', color2: '#f4f4f0', look: { shape: 'super', number: 27, livery: 'stripes', wing: 'duck', rims: 'star', rimColor: '#8d9198', text: 'BACKFIRE' }, player: true },
  { name: 'Lindqvist', color: '#f2f2f2', color2: '#2566c8', look: { shape: 'longtail', number: 1, livery: 'slash', wing: 'swan', rims: 'ten', rimColor: '#e9ebee', text: 'NITRA' }, style: 'The Metronome', about: 'Perfect lines, lap after lap. Rarely shoots.', pace: .982, brake: 1, line: 0, wobble: .06, nerve: .45, ram: 0, front: .12, rear: .25, nitro: .45, defend: .1 },
  { name: 'Kranz', color: '#2b2b30', color2: '#ffcc00', look: { shape: 'muscle', number: 66, livery: 'hazard', wing: 'tall', rims: 'five', rimColor: '#1a1a1c', text: 'TORQUE AND SONS' }, style: 'The Bulldozer', about: 'Heavily armoured. Would rather go through you than round you.', pace: .955, brake: .97, line: .3, wobble: .2, nerve: .9, ram: 1, front: .4, rear: .3, nitro: .5, defend: .5, armour: 1 },
  { name: 'Falcone', color: '#ff7a00', color2: '#1d1d1d', look: { shape: 'super', number: 8, livery: 'spear', wing: 'lip', rims: 'mesh', rimColor: '#c79a3c', text: 'HALDEN TYRES' }, style: 'The Late Braker', about: 'Dives in impossibly deep. Sometimes it even works.', pace: .985, brake: 1.16, line: -.3, wobble: .45, nerve: 1, ram: .1, front: .3, rear: .2, nitro: .7, defend: .1 },
  { name: 'Doyle', color: '#19a35b', color2: '#f4f4f0', look: { shape: 'rally', number: 13, livery: 'bands', wing: 'duck', rims: 'five', rimColor: '#dfe2e4', text: 'OKTANE 98' }, style: 'The Trigger', about: 'If you are in front of her, you are a target.', pace: .97, brake: .98, line: .2, wobble: .2, nerve: .6, ram: .2, front: 1, rear: .6, nitro: .4, defend: .1 },
  { name: 'Adeyemi', color: '#7a3fc4', color2: '#ffd9f0', look: { shape: 'longtail', number: 21, livery: 'fade', wing: 'swan', rims: 'dish', rimColor: '#24202a', text: 'PIT LANE COFFEE' }, style: 'The Professor', about: 'Sits in your slipstream, then defends with mines.', pace: .982, brake: .99, line: 0, wobble: .08, nerve: .5, ram: 0, front: .2, rear: 1, nitro: .9, defend: 1, mines: true },
  { name: 'Sato', color: '#12a8d8', color2: '#ff3d8b', look: { shape: 'rally', number: 86, livery: 'splash', wing: 'tall', rims: 'mesh', rimColor: '#ff3d8b', text: 'NITRA' }, style: 'The Drifter', about: 'Sideways and quicker through corners than anyone. Slower on the straights.', pace: 1.05, brake: .96, line: .5, wobble: .25, nerve: .7, ram: 0, front: .3, rear: .4, nitro: .5, defend: .2, slow: .965 },
  { name: 'Marlowe', color: '#ffd400', color2: '#d0202c', look: { shape: 'muscle', number: 99, livery: 'checks', wing: 'twin', rims: 'star', rimColor: '#d0202c', text: 'BACKFIRE' }, style: 'The Wildcard', about: 'Nitro first, questions later. Brilliant or in the wall.', pace: .99, brake: 1.07, line: .8, wobble: 1, nerve: 1, ram: .35, front: .6, rear: .6, nitro: 1, defend: 0 },
];

// The cars you can choose. `stats` multiply the parts you have bought; anything not listed is unchanged. Rivals do not use them.
export const CARS = {
  super: { name: 'Supercar', about: 'Good at everything. The best place to start.', wing: 'duck', stats: {} },
  muscle: { name: 'Muscle car', about: 'Explodes out of slow corners and shrugs off hits. Hard work in fast bends.', wing: 'twin', stats: { accel: 1.1, grip: .97, toughness: 1.12 } },
  longtail: { name: 'Long-tail', about: 'The fastest on a long straight, but slow to get there and fragile.', wing: 'swan', stats: { vmax: 1.04, accel: .92, toughness: .92 } },
  rally: { name: 'Rally car', about: 'Glued to the road and quick to stop. Runs out of speed on the straights.', wing: 'tall', stats: { grip: 1.032, brake: 1.05, vmax: .967, accel: .975 } },
};
// Kept well apart from the rivals' colours, so you can always find yourself: [name, main, second].
export const COLOURS = [['Red', '#e5261f', '#f4f4f0'], ['Blue', '#1a46dc', '#f4f4f0'], ['Lime', '#a4ea1e', '#16181a'], ['Pink', '#ff4a9e', '#ffffff'], ['Burgundy', '#6e1426', '#f0d9a8'], ['Mint', '#96e6c6', '#12352f']];
// Puts the player's choice on the first driver, which every era draws from.
export function dressPlayer({ shape, colour }) { const c = CARS[shape], p = COLOURS[colour]; if (!c || !p) throw new Error('UnknownCar: ' + shape + ', ' + colour); Object.assign(DRIVERS[0], { color: p[1], color2: p[2], look: { ...DRIVERS[0].look, shape, wing: c.wing } }); }

export const PARTS = [
  { id: 'engine', name: 'Engine', does: 'Faster acceleration' },
  { id: 'turbo', name: 'Turbo', does: 'Higher top speed' },
  { id: 'tyres', name: 'Tyres', does: 'More grip in corners' },
  { id: 'brakes', name: 'Brakes', does: 'Shorter stopping distance' },
  { id: 'armour', name: 'Armour', does: 'Less damage from hits' },
];
export const PART_COST = [800, 1300, 2000, 3000];

export const WEAPONS = {
  rocket: { name: 'Rocket', slot: 'front', cost: 150, does: 'Flies straight ahead' },
  seeker: { name: 'Seeker', slot: 'front', cost: 350, does: 'Follows the road to the car ahead' },
  rear: { name: 'Rear rocket', slot: 'back', cost: 150, does: 'Fires out of the back' },
  mine: { name: 'Mine', slot: 'back', cost: 200, does: 'Drops and waits for someone' },
};
export const NITRO_COST = 250;
export const PRIZES = [3200, 2400, 1900, 1500, 1200, 1000, 800, 700];
export const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];

export function carStats(era, parts, car = 'super') {
  const k = CARS[car].stats;
  const u = id => { if (!(id in parts)) throw new Error('MissingPart: ' + id); return parts[id]; };
  return {
    accel: era.accel * (1 + u('engine') * .08) * (k.accel ?? 1),
    vmax: era.vmax * (1 + u('turbo') * .025) * (k.vmax ?? 1),
    grip: era.grip * (1 + u('tyres') * .045) * (k.grip ?? 1),
    brake: era.accel * 1.75 * (1 + u('brakes') * .07) * (k.brake ?? 1),
    toughness: (1 + u('armour') * .22) * (k.toughness ?? 1),
  };
}
export const freshParts = () => ({ engine: 0, turbo: 0, tyres: 0, brakes: 0, armour: 0 });
