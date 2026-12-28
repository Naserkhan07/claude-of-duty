import { WEAPON_SKINS } from '../weapons/materials.js';

/**
 * Everything a player can own. `from` says how:
 *   free, shop (price in CP), pass (tier), gun (kills with that gun, for that gun only)
 * Nothing in here is ever sold for money.
 */
const shop = (price) => ({ from: 'shop', price });
const pass = (tier) => ({ from: 'pass', tier });
const gun = (kills) => ({ from: 'gun', kills });
const free = { from: 'free' };

const table = (kind, rows) => Object.fromEntries(rows.map(([id, name, get, text]) => [id, { kind, id, name, text, ...get }]));

export const FINISHES = table('skin', [
  ['default', 0, free, 'Factory finish'],
  ['gold_ops', 0, shop(300), 'Brushed gold, end to end'], ['crimson_carbon', 0, shop(200), 'Red and black weave'], ['arctic_digital', 0, shop(150), 'Blocks of snow grey'],
  ['violet_haze', 0, shop(350), 'Purple and pink marble'], ['emerald_viper', 0, shop(150), 'Deep green scales'], ['obsidian_chrome', 0, shop(250), 'Dark mirror chrome'],
  ['copperhead', 0, shop(220), 'Molten copper bands'], ['toxic', 0, shop(260), 'Acid green squares'], ['black_ice', 0, shop(320), 'Black glass with blue veins'],
  ['sandstorm', 0, pass(5), 'Blown sand'], ['ivory', 0, pass(12), 'Plain bone white'], ['midnight_violet', 0, pass(20), 'Violet on black'],
  ['plasma', 0, pass(30), 'Colour that never stops moving'], ['sunset', 0, pass(40), 'Orange into plum'], ['aurora', 0, pass(50), 'Moving northern light'],
  ['field_drab', 0, gun(10), 'Plain green'], ['city_grid', 0, gun(25), 'Grey squares'], ['dust_stripe', 0, gun(50), 'Sand stripes'], ['full_gold', 0, gun(100), 'Polished gold'], ['dark_current', 0, gun(200), 'Black with moving violet'],
].map(([id, , get, text]) => [id, WEAPON_SKINS[id].name, get, text]));

export const FITS_WORN = table('fit', [
  ['base', 'FIELD KIT', free, 'As issued'], ['ember', 'EMBER', free, 'Rust and ash'], ['void', 'VOID', free, 'Violet night'], ['frost', 'FROST', free, 'Snow cover'],
  ['dunes', 'DUNES', shop(250), 'Pale desert'], ['tigers', 'TIGER STRIPE', shop(300), 'Jungle stripes'], ['harbour', 'HARBOUR', shop(280), 'Navy blue'],
  ['jungle', 'JUNGLE', pass(8), 'Deep green'], ['city', 'CITY BLOCK', pass(17), 'Concrete grey'], ['signal', 'SIGNAL', pass(27), 'Rescue orange'], ['blackout', 'BLACKOUT', pass(37), 'Black on black'], ['bloodline', 'BLOODLINE', pass(45), 'Dark red'],
]);

/** Calling cards are pictures taken in the game: tools/bake-ui.mjs. */
export const CARDS = table('card', [
  ['yard', 'THE YARD', free], ['market', 'MARKET DAY', free], ['armoury', 'ARMOURY', shop(100)], ['docks', 'CONTAINERS', shop(100)], ['drop', 'LONG WAY DOWN', shop(150)],
  ['rust', 'THE TOWER', pass(3)], ['killhouse', 'KILLHOUSE', pass(10)], ['coast', 'COASTLINE', pass(15)], ['convoy', 'CONVOY', pass(23)], ['heavy', 'HEAVY METAL', pass(33)], ['skyline', 'SKYLINE', pass(43)],
]);

const M = (bg, fg, d, o = '') => `<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M32 2 58 14v22c0 13-12 21-26 26C18 57 6 49 6 36V14z" fill="${bg}" stroke="${fg}" stroke-width="2.4"/><path d="${d}" fill="${fg}"/>${o}</svg>`;
const EM = [
  ['chevron', 'THREE UP', free, M('#26323b', '#f1f5f7', 'M16 26l16-10 16 10v7L32 23 16 33zM16 38l16-10 16 10v7L32 35 16 45zM32 40l10 6-10 6-10-6z')],
  ['star', 'LONE STAR', free, M('#1d3557', '#ffc23a', 'M32 13l5.300 11.700 12.700 1.500-9.400 8.700 2.500 12.600L32 41.200l-11.100 6.300 2.500-12.600-9.400-8.700 12.700-1.500z')],
  ['bolt', 'LIVE WIRE', free, M('#2b2140', '#ffe45c', 'M36 10 18 36h11l-4 18 21-28H34z')],
  ['sight', 'ON TARGET', shop(80), M('#3b1512', '#ff6b57', 'M30 11h4v12h-4zM30 41h4v12h-4zM11 30h12v4H11zM41 30h12v4H41z', '<circle cx="32" cy="32" r="13" fill="none" stroke="#ff6b57" stroke-width="3.500"/><circle cx="32" cy="32" r="3" fill="#ff6b57"/>')],
  ['crown', 'LAST ONE', shop(120), M('#3a2a08', '#ffc23a', 'M14 44V22l9 9 9-15 9 15 9-9v22zM14 47h36v5H14z')],
  ['peak', 'HIGH GROUND', shop(80), M('#17323a', '#dff3f7', 'M10 46 27 18l8 13 5-7 14 22z')],
  ['flame', 'BURN NOTICE', pass(2), M('#3d1608', '#ff9a3d', 'M33 9c3 10 14 14 14 28a15 15 0 01-30 0c0-7 4-11 7-15 1 5 3 7 5 7 1-7-1-13 4-20z')],
  ['anchor', 'DEEP WATER', pass(7), M('#0f2c44', '#8fd0ff', 'M30 22h4v26c6-1 10-5 11-10l-4 1 6-9 5 9-4-1c-1 9-8 15-16 15s-15-6-16-15l-4 1 5-9 6 9-4-1c1 5 5 9 11 10zM22 25h20v4H22z', '<circle cx="32" cy="16" r="5" fill="none" stroke="#8fd0ff" stroke-width="3.500"/>')],
  ['dagger', 'CLOSE WORK', pass(14), M('#22272b', '#d5dde2', 'M32 9l5 9v20H27V18zM20 39h24v5H20zM29.500 45h5v10h-5z')],
  ['eye', 'WATCHFUL', pass(18), M('#1b2f22', '#8be39a', 'M9 32c10-15 36-15 46 0-10 15-36 15-46 0z', '<circle cx="32" cy="32" r="8" fill="#1b2f22"/><circle cx="32" cy="32" r="3.500" fill="#8be39a"/>')],
  ['spade', 'DEALT IN', pass(25), M('#e9e4d6', '#17191b', 'M32 11c4 8 17 14 17 24 0 8-9 10-14 5 0 5 2 9 5 12H24c3-3 5-7 5-12-5 5-14 3-14-5 0-10 13-16 17-24z')],
  ['sun', 'NEW DAY', pass(35), M('#5a2413', '#ffd27a', 'M30 9h4v9h-4zM30 46h4v9h-4zM9 30h9v4H9zM46 30h9v4h-9zM15 17l3-3 6 6-3 3zM40 43l3-3 6 6-3 3zM15 47l6-6 3 3-6 6zM40 21l6-6 3 3-6 6z', '<circle cx="32" cy="32" r="10" fill="#ffd27a"/>')],
  ['fang', 'BITE BACK', pass(47), M('#2a0f1c', '#ff86b0', 'M13 20h38l-5 7-4 19-6-17h-8l-6 17-4-19z')],
];
export const EMBLEMS = table('emblem', EM);
for (const [id, , , svg] of EM) { EMBLEMS[id].svg = svg; delete EMBLEMS[id].text; }

export const KINDS = { skin: FINISHES, fit: FITS_WORN, card: CARDS, emblem: EMBLEMS };
export const KIND_NAME = { skin: 'Weapon finish', fit: 'Outfit', card: 'Calling card', emblem: 'Emblem' };

/** A bundle costs three quarters of whatever in it is not owned yet. */
export const BUNDLES = [
  { id: 'gilded', name: 'GILDED', text: 'Gold for every gun, a crown to match', items: [['skin', 'gold_ops'], ['emblem', 'crown'], ['card', 'armoury']] },
  { id: 'cold_water', name: 'COLD WATER', text: 'Navy kit and black ice', items: [['fit', 'harbour'], ['skin', 'black_ice'], ['card', 'docks']] },
  { id: 'green_line', name: 'GREEN LINE', text: 'Tiger stripe and viper scales', items: [['fit', 'tigers'], ['skin', 'emerald_viper'], ['emblem', 'sight']] },
];

export const TIERS = 50;
export const TIER_XP = 350;
/** One reward a tier: an item where there is one, CP otherwise. */
export const PASS = Array.from({ length: TIERS }, (_, i) => {
  const t = i + 1;
  for (const [kind, list] of Object.entries(KINDS)) for (const it of Object.values(list)) if (it.tier === t) return { t, kind, id: it.id };
  return { t, cp: t % 3 === 0 ? 100 : 50 };
});
