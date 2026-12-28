/**
 * The operators. Every one is an original character: a set of parts from
 * public/models/soldiers.owm, a colour per kind of part, and a camouflage.
 *
 * Colours are plain sRGB hex. `camo` paints the parts listed in `on`.
 */
const OP = ['jacket', 'trouserL', 'trouserR', 'bootL', 'bootR', 'gloveL', 'gloveR', 'face', 'eyes', 'balaclava'];
const VEST = [39, 41, 43, 45, 47, 49, 51, 53, 55, 57, 59, 61, 65, 67, 69].map((n) => `vest${n}`);
const POUCH = ['pouch1', 'pouch2', 'pouch3', 'pouch4', 'mag1', 'mag2', 'mag3', 'mag4'];
const FULL = [...OP, ...VEST, ...POUCH];
const SUIT = ['suit', 'gloveL', 'gloveR'];
const FLECK = ['fleck_jacket', 'fleck_trousers', 'fleck_boots', 'gloveL', 'gloveR'];
export const KIT = { OP, VEST, POUCH, FULL, SUIT, FLECK };

/** Which tint a part takes. */
export function slotOf(part) {
  if (/^(jacket|trouser)/.test(part)) return 'cloth';
  if (/^vest/.test(part)) return 'vest';
  if (/^pouch/.test(part)) return 'pouch';
  if (/^boot/.test(part)) return 'boots';
  if (/^glove/.test(part)) return 'gloves';
  return part;
}

export const CAMO = {
  arid: { kind: 0, scale: 1.5, c: ['#8f7d5f', '#6d5a40', '#a3967a', '#4e4433'] },
  forest: { kind: 0, scale: 1.4, c: ['#4d5338', '#2f3a26', '#6b6143', '#1f211b'] },
  pixel: { kind: 1, scale: 1.7, c: ['#5d6152', '#3c4236', '#83826c', '#262a24'] },
  urban: { kind: 1, scale: 1.7, c: ['#6b6f73', '#44484d', '#8f9396', '#25282b'] },
  winter: { kind: 0, scale: 1.2, c: ['#c9ced0', '#8f989d', '#dfe3e4', '#5a6266'] },
  tiger: { kind: 2, scale: 1.5, c: ['#5f6444', '#23271c', '#837d58', '#15170f'] },
  night: { kind: 2, scale: 1.4, c: ['#23262b', '#14161a', '#343941', '#0c0d0f'] },
  rust: { kind: 1, scale: 1.7, c: ['#6d4a34', '#3f2d24', '#8d6a4c', '#211a17'] },
  navy: { kind: 1, scale: 1.7, c: ['#2f4560', '#1a2838', '#5b7690', '#0f1720'] },
  crimson: { kind: 2, scale: 1.4, c: ['#6a1a1c', '#2a0d0f', '#943034', '#120708'] },
  hivis: { kind: 1, scale: 1.7, c: ['#c4561c', '#7a3512', '#e07a35', '#33221a'] },
  violet: { kind: 2, scale: 1.3, c: ['#5a3a86', '#1d1430', '#c05bb8', '#0f0a18'] },
};

const HAZ = ['harness', 'arm_device', 'arm_strap', 'gauge', 'tank', 'pocket9', 'pocket17', 'pocket27', 'pocket29', 'pocket31'];
const HEAD = ['face', 'eyes', 'balaclava'];
const LIGHT = [...OP, 'vest39', 'vest45', 'vest57', 'vest59', 'vest61', ...POUCH]; // belts and webbing, no plates
const all = (hex) => ({ vest: hex, pouch: hex });

export const ROSTER = {
  // ---- line units ----
  rook: { name: 'ROOK', role: 'Assault lead', arms: 'rolled', parts: [...FULL, 'helmet', 'nvg'], camo: 'arid', tint: { gloves: '#5c4e3b', vest: '#6f6046', pouch: '#75664b', boots: '#7a6246', helmet: '#c9b48c', balaclava: '#3b362e' } },
  marsh: { name: 'MARSH', role: 'Recon', parts: [...FULL, 'helmet', 'scarf'], camo: 'forest', tint: { vest: '#444a33', pouch: '#4a5037', boots: '#3c3428', helmet: '#9aa57c', balaclava: '#2f3326', scarf: '#56603f' } },
  frost: { name: 'WINTERBORN', role: 'Mountain trooper', parts: [...FULL, 'helmet', 'goggles', 'pack'], camo: 'winter', tint: { vest: '#a9aeb0', pouch: '#9aa0a2', boots: '#5d5c58', helmet: '#e8ecec', balaclava: '#d3d7d8', goggles: '#d9822b', pack: '#b9bfc1' } },
  p9: { name: 'P-9', role: 'Grid unit', parts: [...FULL, 'helmet', 'visor'], camo: 'urban', tint: { vest: '#3a3e44', pouch: '#3f4349', boots: '#26272a', helmet: '#8a9097', balaclava: '#2c2e32' } },
  bramble: { name: 'BRAMBLE', role: 'Trooper', parts: [...FLECK, 'fleck_vest', 'fleck_head'], weapon: 'ak' },
  geiger: { name: 'GEIGER', role: 'Hazard specialist', parts: [...SUIT, 'gasmask', 'filter1', 'filter2', ...HAZ], weapon: 'ak' },
  // ---- shadows ----
  onyx: { name: 'ONYX', role: 'Breacher', parts: [...FULL, 'helmet', 'nvg'], scale: 1.05, tint: { cloth: '#2b2d31', ...all('#202226'), boots: '#1c1c1e', balaclava: '#1b1c1e' } },
  gravel: { name: 'GRAVEL', role: 'Night raider', parts: [...FULL, 'skullmask', 'headset', 'scarf'], scale: 1.03, tint: { cloth: '#33373a', vest: '#2b2d2c', pouch: '#303330', boots: '#1d1d1d', balaclava: '#151515', scarf: '#4c5a42', headset: '#2c2f2c' } },
  hollow: { name: 'HOLLOW', role: 'Infiltrator', parts: [...LIGHT, 'skullprint', 'hood'], camo: 'night', weapon: 'ak', tint: { ...all('#1f2024'), boots: '#151516', balaclava: '#131314', hood: '#4a4c52' } },
  undertow: { name: 'UNDERTOW', role: 'Combat diver', parts: [...LIGHT, 'gasmask', 'tank'], tint: { cloth: '#16232b', ...all('#1c2a31'), boots: '#101416', balaclava: '#0f1518', gasmask: '#4c565c' } },
  static: { name: 'STATIC', role: 'Signals', parts: [...FULL, 'cap', 'headset', 'shades', 'radiopack'], camo: 'pixel', tint: { vest: '#50533f', pouch: '#565944', boots: '#4b3f30', balaclava: '#33352a', cap: '#595d47', headset: '#50533f', radiopack: '#4e523e' } },
  // ---- irregulars ----
  vex: { name: 'VEX', role: 'Irregular', parts: [...FULL, 'bandana', 'shades'], camo: 'tiger', weapon: 'ak', tint: { vest: '#5c4a35', pouch: '#5a4b38', boots: '#5a4532', balaclava: '#23211d', bandana: '#7a2a22' } },
  dune: { name: 'DUNE', role: 'Desert scout', parts: [...LIGHT, 'scarf', 'goggles', 'bandana', 'beanie'], weapon: 'ak', tint: { cloth: '#8d7a58', ...all('#6a563b'), boots: '#6f573b', balaclava: '#5b4b35', scarf: '#a58f66', bandana: '#a58f66', beanie: '#9c8660', goggles: '#c98a2b' } },
  redline: { name: 'REDLINE', role: 'Getaway driver', parts: [...OP, 'shades', 'cap', 'vest59'], weapon: 'ak', tint: { cloth: '#8f1d1d', vest: '#1c1c1e', boots: '#d8d4cc', balaclava: '#161617', cap: '#8f1d1d' } },
  bomber: { name: 'KESTREL', role: 'Pilot', parts: [...LIGHT, 'headset', 'shades', 'scarf'], scale: 0.97, tint: { cloth: '#4e5a34', ...all('#57452f'), boots: '#2a221a', balaclava: '#22211f', headset: '#8a8f86', scarf: '#d8d2c2' } },
  cinder: { name: 'CINDER', role: 'Demolitions', parts: [...FULL, 'gasmask', 'hood', 'filter1'], camo: 'rust', weapon: 'ak', tint: { vest: '#3a2a22', pouch: '#46332a', boots: '#2b211b', balaclava: '#1d1714', hood: '#8a6248', gasmask: '#5f5a55' } },
  drizzle: { name: 'DRIZZLE', role: 'Tracker', parts: [...SUIT, ...HEAD, 'bandana', 'pocket9', 'pocket27', 'pocket29', 'pocket31', 'harness'], tint: { suit: '#55585e', balaclava: '#17181a', bandana: '#26282b', pocket9: '#5a5d63', pocket27: '#5a5d63', pocket29: '#5a5d63', pocket31: '#5a5d63' } },
  // ---- specialists ----
  thicket: { name: 'THICKET', role: 'Sniper', parts: [...FULL, 'ghillie', 'hood'], camo: 'forest', tint: { ...all('#474a30'), boots: '#3a3326', balaclava: '#2e311f', ghillie: '#6f7443', hood: '#b9c08c' } },
  drift: { name: 'DRIFT', role: 'Arctic sniper', parts: [...FULL, 'ghillie', 'hood', 'goggles'], camo: 'winter', tint: { ...all('#aeb3b5'), boots: '#77766f', balaclava: '#cfd3d4', ghillie: '#dfe4e5', hood: '#ffffff', goggles: '#4a90c2' } },
  bulwark: { name: 'BULWARK', role: 'Heavy', parts: [...FULL, 'armour', 'heavyhelm'], scale: 1.09, tint: { cloth: '#33363a', ...all('#2b2e31'), boots: '#1b1c1d', balaclava: '#161718', armour: '#4c5258', heavyhelm: '#4c5258' } },
  crucible: { name: 'CRUCIBLE', role: 'Siege heavy', parts: [...FULL, 'armour', 'heavyhelm', 'pack'], camo: 'rust', scale: 1.09, tint: { ...all('#3b2c23'), boots: '#241c17', balaclava: '#1b1512', armour: '#8a5230', heavyhelm: '#9c5c34', pack: '#4a382c' } },
  mule: { name: 'MULE', role: 'Field engineer', parts: [...FULL, 'beanie', 'pack', 'headset'], camo: 'arid', scale: 1.04, tint: { ...all('#6b5b41'), boots: '#5e4a34', balaclava: '#4a4032', beanie: '#4b5238', pack: '#66583f', headset: '#5c5440' } },
  neon: { name: 'NEON JACK', role: 'Night runner', parts: [...LIGHT, 'visor', 'beanie', 'headset'], camo: 'violet', tint: { ...all('#241c34'), boots: '#15111d', balaclava: '#120e1a', visor: '#ff3fc4', beanie: '#3a2360', headset: '#5a3a86' } },
  saffron: { name: 'SAFFRON', role: 'Marksman', parts: [...FULL, 'cap', 'bandana', 'shades'], camo: 'pixel', scale: 0.97, tint: { ...all('#4a4d3c'), boots: '#443a2c', balaclava: '#2b2c24', cap: '#c08a2c', bandana: '#c08a2c' } },
  bone: { name: 'OSSUARY', role: 'Enforcer', parts: [...FULL, 'skullmask', 'helmet'], camo: 'night', scale: 1.05, tint: { ...all('#1d1e21'), boots: '#121213', balaclava: '#0e0e0f', helmet: '#4c4f55' } },
  lantern: { name: 'LANTERN', role: 'Tunnel rat', parts: [...FLECK, 'fleck_vest', ...HEAD, 'helmet', 'nvg', 'bandana'], tint: { balaclava: '#2a241e', helmet: '#8a6d50', bandana: '#4a3a2c' } },
  // ---- second wave ----
  halberd: { name: 'HALBERD', role: 'Raid officer', parts: [...FULL, 'beret', 'headset'], camo: 'forest', tint: { ...all('#3f4530'), boots: '#2c261d', balaclava: '#23261c', beret: '#7d2323', headset: '#2f3327' } },
  juniper: { name: 'JUNIPER', role: 'Forward observer', arms: 'rolled', skin: '#a06c4f', parts: [...FULL, 'boonie', 'headset', 'radiopack'], camo: 'arid', scale: 0.98, tint: { ...all('#6d5f45'), boots: '#6a543a', balaclava: '#40382b', boonie: '#a08d68', headset: '#57503e', radiopack: '#635a43' } },
  updraft: { name: 'UPDRAFT', role: 'Air assault', parts: [...FULL, 'racer', 'jets'], camo: 'urban', tint: { ...all('#34383d'), boots: '#1f2022', balaclava: '#1b1c1e', racer: '#c9ccd0', jets: '#d2691e' } },
  lattice: { name: 'LATTICE', role: 'Exo test pilot', parts: [...LIGHT, 'visor', 'exo', 'beanie'], tint: { cloth: '#3c4148', ...all('#23262a'), boots: '#18191b', balaclava: '#17181a', visor: '#3ddc84', exo: '#d6a21a', beanie: '#23262a' } },
  arclight: { name: 'ARCLIGHT', role: 'Breach welder', parts: [...FULL, 'weldmask', 'bandolier'], tint: { cloth: '#4a5568', ...all('#4a3524'), boots: '#33251a', balaclava: '#1e1a17', weldmask: '#8b8f94', bandolier: '#5a3d26' } },
  cobalt: { name: 'COBALT', role: 'Line guard', parts: [...FULL, 'platemask', 'pauldrons', 'exo'], camo: 'navy', scale: 1.05, tint: { ...all('#1d2937'), boots: '#141a21', balaclava: '#0f151c', platemask: '#5a7fae', pauldrons: '#48688f', exo: '#8fa3b8' } },
  fathom: { name: 'FATHOM', role: 'Salvage diver', parts: [...SUIT, 'bellhelm', 'tank', 'harness'], scale: 1.05, tint: { suit: '#c9b48a', bellhelm: '#b5732e' } },
  magpie: { name: 'MAGPIE', role: 'Rooftop runner', parts: [...LIGHT, 'respirator', 'hood', 'pack'], camo: 'violet', scale: 0.96, tint: { ...all('#2a2436'), boots: '#d9d4e2', balaclava: '#16121d', respirator: '#3a3d44', hood: '#a48bd6', pack: '#d14f8f' } },
  // ---- lone hands ----
  wicker: { name: 'WICKER', role: 'Blade scout', parts: [...LIGHT, 'sedge', 'blades', 'bandana'], weapon: 'ak', tint: { cloth: '#2f3230', ...all('#3a2c20'), boots: '#211a14', balaclava: '#141414', sedge: '#b79a5c', blades: '#33201a', bandana: '#6e1f1f' } },
  drover: { name: 'DROVER', role: 'Frontier marshal', parts: [...LIGHT, 'ranger', 'bandana', 'coat', 'bandolier'], weapon: 'ak', scale: 1.02, tint: { cloth: '#5b4a35', ...all('#4a3422'), boots: '#3a2616', balaclava: '#241c15', ranger: '#6b4a2c', bandana: '#8d2f22', coat: '#5a3f28', bandolier: '#3d2716' } },
  quarantine: { name: 'QUARANTINE', role: 'Field surgeon', parts: [...LIGHT, 'beak', 'ranger', 'coat'], tint: { cloth: '#26262a', ...all('#2b2019'), boots: '#17130f', balaclava: '#121114', beak: '#7a6a52', ranger: '#1d1c20', coat: '#232328' } },
  tine: { name: 'TINE', role: 'Ridge hunter', parts: [...FULL, 'skullmask', 'antlers', 'cloak'], camo: 'forest', weapon: 'ak', tint: { ...all('#43412b'), boots: '#2e271b', balaclava: '#1d1d15', antlers: '#cbbd9d', cloak: '#4d5134' } },
  reed: { name: 'REED', role: 'Marsh tracker', parts: [...FULL, 'boonie', 'scarf', 'shades'], camo: 'tiger', weapon: 'ak', tint: { ...all('#474a30'), boots: '#3a3324', balaclava: '#26281b', boonie: '#6d7248', scarf: '#5b5f3c' } },
  sable: { name: 'SABLE', role: 'Defector', parts: [...LIGHT, 'beret', 'shades', 'coat'], weapon: 'ak', tint: { cloth: '#3d4046', ...all('#1d1c1e'), boots: '#121212', balaclava: '#19191b', beret: '#4f5a3a', coat: '#8f7c5a' } },
  tally: { name: 'TALLY', role: 'Codebreaker', parts: [...FULL, 'barmask', 'hood', 'headset'], camo: 'night', tint: { ...all('#1c2126'), boots: '#111315', balaclava: '#0d0f11', barmask: '#28d07a', hood: '#4d565e', headset: '#2b3238' } },
  hairpin: { name: 'HAIRPIN', role: 'Getaway rider', parts: [...OP, 'racer', 'vest59', 'spikes'], weapon: 'ak', tint: { cloth: '#1e1f22', vest: '#141416', boots: '#17181a', balaclava: '#111112', racer: '#c8281e' } },
  kickstart: { name: 'KICKSTART', role: 'Stunt rider', parts: [...LIGHT, 'racer', 'crest', 'pauldrons'], weapon: 'ak', tint: { cloth: '#e0b020', ...all('#24221d'), boots: '#1a1916', balaclava: '#141312', racer: '#23252a', crest: '#f0c22a', pauldrons: '#2c2e33' } },
  ashfall: { name: 'ASHFALL', role: 'Night watch', parts: [...FULL, 'platemask', 'hood', 'cloak'], camo: 'night', tint: { ...all('#232326'), boots: '#141415', balaclava: '#0e0e10', platemask: '#b9b6ad', hood: '#55565c', cloak: '#2b2c31' } },
  pilgrim: { name: 'PILGRIM', role: 'Snow walker', parts: [...LIGHT, 'sedge', 'cloak', 'respirator'], camo: 'winter', tint: { ...all('#8d9294'), boots: '#5a5853', balaclava: '#3a3f42', sedge: '#cfc6ad', cloak: '#c6cccf', respirator: '#4a5054' } },
  tripwire: { name: 'TRIPWIRE', role: 'Saboteur', parts: [...FULL, 'barmask', 'crest', 'spikes', 'bandolier'], camo: 'crimson', weapon: 'ak', tint: { ...all('#2a1416'), boots: '#1a0f10', balaclava: '#120a0b', barmask: '#ff3b30', crest: '#a81e1e', bandolier: '#2b1a14' } },
  kiln: { name: 'KILN', role: 'Ash raider', parts: [...FULL, 'gasmask', 'filter2', 'cloak', 'spikes'], camo: 'rust', weapon: 'ak', tint: { ...all('#3b2a20'), boots: '#271d16', balaclava: '#1b1511', gasmask: '#6b5a4a', cloak: '#6e4028' } },
  // ---- heavies ----
  palisade: { name: 'PALISADE', role: 'Riot heavy', parts: [...FULL, 'platemask', 'armour', 'helmet'], scale: 1.08, tint: { cloth: '#23282e', ...all('#1e2226'), boots: '#141517', balaclava: '#0f1113', platemask: '#30363d', armour: '#2f3a46', helmet: '#59636e' } },
  slag: { name: 'SLAG', role: 'Foundry heavy', parts: [...FULL, 'weldmask', 'armour', 'tank'], camo: 'hivis', scale: 1.09, weapon: 'ak', tint: { ...all('#3a2b22'), boots: '#231b15', balaclava: '#171310', weldmask: '#3e4146', armour: '#a8521c' } },
  gantry: { name: 'GANTRY', role: 'Dock heavy', parts: [...FULL, 'heavyhelm', 'exo', 'pauldrons', 'bandolier'], scale: 1.08, tint: { cloth: '#4a4d42', ...all('#3b3a30'), boots: '#26241e', balaclava: '#181814', heavyhelm: '#c79a1c', exo: '#d0a11e', pauldrons: '#b58a1a', bandolier: '#3a3226' } },
};

/** Who turns up: the player's side, and everyone else. */
export const SIDES = [
  ['rook', 'marsh', 'frost', 'p9', 'static', 'mule', 'bomber', 'saffron', 'lantern', 'halberd', 'juniper', 'updraft', 'lattice', 'arclight', 'cobalt', 'fathom', 'magpie'],
  ['vex', 'onyx', 'bramble', 'geiger', 'gravel', 'hollow', 'dune', 'cinder', 'redline', 'bone', 'drizzle', 'thicket', 'undertow', 'wicker', 'drover', 'quarantine', 'tine', 'reed', 'sable', 'tally', 'hairpin', 'kickstart', 'ashfall', 'pilgrim', 'tripwire', 'kiln'],
];

/** Names the rest of the game has always used for its enemies. */
export const ALIAS = { vanguard: 'rook', irregular: 'vex', breacher: 'onyx', heavy: 'bulwark' };

/** Outfits recolour whichever operator wears them. */
export const OUTFITS = {
  base: null,
  ember: { camo: 'rust', tint: { vest: '#3a2a22', pouch: '#46332a', helmet: '#b4683c', boots: '#33261f', suit: '#ffb58c', fleck_vest: '#ffb090', balaclava: '#241b17' } },
  void: { camo: 'violet', tint: { vest: '#2a2238', pouch: '#332a45', helmet: '#7f64b4', boots: '#1d1826', suit: '#b9a0ff', fleck_vest: '#b9a0ff', balaclava: '#1c1726' } },
  frost: { camo: 'winter', tint: { vest: '#a9aeb0', pouch: '#9aa0a2', helmet: '#e8ecec', boots: '#6a6965', suit: '#ffffff', fleck_vest: '#ffffff', balaclava: '#d3d7d8' } },
  dunes: { camo: 'arid', tint: { vest: '#7a6a4c', pouch: '#83724f', helmet: '#cdb88f', boots: '#75603f', suit: '#e8d3a6', fleck_vest: '#e8d3a6', balaclava: '#5a4d38' } },
  tigers: { camo: 'tiger', tint: { vest: '#474a30', pouch: '#4f5236', helmet: '#8b8f66', boots: '#3a3324', suit: '#c9cf94', fleck_vest: '#c9cf94', balaclava: '#26281b' } },
  harbour: { camo: 'navy', tint: { vest: '#1f2c3b', pouch: '#273647', helmet: '#7e93ab', boots: '#1a2027', suit: '#9fbbe0', fleck_vest: '#9fbbe0', balaclava: '#121a23' } },
  jungle: { camo: 'forest', tint: { vest: '#3a4229', pouch: '#424a2f', helmet: '#7f8b5b', boots: '#33301f', suit: '#a9bd84', fleck_vest: '#a9bd84', balaclava: '#23281a' } },
  city: { camo: 'urban', tint: { vest: '#4a4e53', pouch: '#53575c', helmet: '#a5abb1', boots: '#34363a', suit: '#c9ced4', fleck_vest: '#c9ced4', balaclava: '#2b2e32' } },
  signal: { camo: 'hivis', tint: { vest: '#3a2b22', pouch: '#4a3426', helmet: '#ff9a57', boots: '#2b2420', suit: '#ffab70', fleck_vest: '#ffab70', balaclava: '#241a14' } },
  blackout: { camo: 'night', tint: { vest: '#17181b', pouch: '#1c1d21', helmet: '#4b4e54', boots: '#101012', suit: '#6b6e76', fleck_vest: '#6b6e76', balaclava: '#0d0d0f' } },
  bloodline: { camo: 'crimson', tint: { vest: '#2a1416', pouch: '#351a1c', helmet: '#a2484a', boots: '#1d1012', suit: '#ff9a96', fleck_vest: '#ff9a96', balaclava: '#170b0c' } },
};
