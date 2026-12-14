'use strict';
/* Peta Bara — static data: the map, the terrain rules and the two war-bands.
   Everything original: names, units and the river-crossing story are ours. */

const COLS = 10;
const ROWS = 8;
const MAX_ROUNDS = 12;

/* Terrain legend for MAP_ROWS:
   . plain   F forest (cover, costs 2 to enter)
   H hill    ~ river (impassable)   = bridge
   * ember shrine (plain that empowers whoever starts a turn on it) */
const MAP_ROWS = [
  '..F..~..F.',
  '.F...~.H..',
  '...H.~....',
  '..F..=..F.',
  '.*...=...*',
  '....H~.F..',
  '.H...~....',
  '..F..~..H.',
];

const TERRAIN = {
  '.': { key: 'plain',  name: 'Meadow',       glyph: '',    moveCost: 1, cover: 0, passable: true },
  'F': { key: 'forest', name: 'Pine forest',  glyph: '🌲',  moveCost: 2, cover: 2, passable: true },
  'H': { key: 'hill',   name: 'Hill',         glyph: '⛰️',  moveCost: 2, cover: 1, passable: true },
  '~': { key: 'river',  name: 'River',        glyph: '≈',   moveCost: 99, cover: 0, passable: false },
  '=': { key: 'bridge', name: 'Stone bridge', glyph: '═',   moveCost: 1, cover: 0, passable: true },
  '*': { key: 'shrine', name: 'Ember shrine', glyph: '🔥',  moveCost: 1, cover: 0, passable: true },
};

/* Player war-band: four lantern-bearers, each with one signature ability.
   move = movement points, range = attack range in tiles (Manhattan),
   power = base damage before terrain cover, speed = turn-order priority. */
const PLAYER_UNITS = [
  { id: 'sari',  name: 'Sari the Warden',   icon: '🛡️', role: 'Shield-bearer. Ability: Bulwark — gain a shield that absorbs the next 6 damage.',
    hp: 30, move: 4, range: 1, power: 8,  speed: 5, ability: 'bulwark', x: 1, y: 3 },
  { id: 'bima',  name: 'Bima the Archer',   icon: '🏹', role: 'Longbow. Ability: Ember Arrow — +4 damage and ignores forest cover. Hills extend his range.',
    hp: 20, move: 4, range: 3, power: 7,  speed: 8, ability: 'ember-arrow', x: 0, y: 4 },
  { id: 'laras', name: 'Laras the Mender',  icon: '🕯️', role: 'Lantern-mender. Ability: Rekindle — heal an ally in range for 10 instead of attacking.',
    hp: 20, move: 4, range: 2, power: 5,  speed: 7, ability: 'rekindle', x: 1, y: 5 },
  { id: 'jaka',  name: 'Jaka the Lancer',   icon: '⚔️', role: 'Bridge lancer. Ability: Charge — if he moved 3+ tiles this turn, his strike deals +5.',
    hp: 26, move: 6, range: 1, power: 9,  speed: 9, ability: 'charge', x: 2, y: 4 },
];

/* Enemy war-band: five ash-raiders coming over the bridge. */
const ENEMY_UNITS = [
  { id: 'ash1', name: 'Ash Raider',     icon: '🪓', role: 'Raider with a notched axe.',
    hp: 22, move: 4, range: 1, power: 7, speed: 6, ability: null, x: 8, y: 3 },
  { id: 'ash2', name: 'Cinder Archer',  icon: '🎯', role: 'Shoots from the far bank.',
    hp: 18, move: 4, range: 3, power: 6, speed: 8, ability: null, x: 9, y: 2 },
  { id: 'ash3', name: 'Bridge Brute',   icon: '👹', role: 'Slow, enormous, holds the crossing.',
    hp: 32, move: 3, range: 1, power: 9, speed: 3, ability: null, x: 7, y: 4 },
  { id: 'ash4', name: 'Smoke Skirmisher', icon: '🗡️', role: 'Fast knives, fragile.',
    hp: 18, move: 6, range: 1, power: 6, speed: 10, ability: null, x: 8, y: 5 },
  { id: 'ash5', name: 'Ember Hexer',    icon: '🔮', role: 'Hurls cinders from range 2.',
    hp: 20, move: 4, range: 2, power: 8, speed: 7, ability: null, x: 9, y: 5 },
];

function terrainAt(x, y) {
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return null;
  return TERRAIN[MAP_ROWS[y][x]];
}
