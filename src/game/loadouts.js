/** Classes, perks and gear, and the player's saved choices for all menus. */
const KEY = 'neonrecon.v1';

export const PERKS = {
  double_time: { name: 'DOUBLE TIME', text: 'Sprint 10% faster', icon: 'M4 18l6-12M10 18l6-12M16 18l4-8' },
  scavenger: { name: 'SCAVENGER', text: 'Kills refill a magazine', icon: 'M5 8h14v11H5zM8 8V5h8v3M12 11v5M9.5 13.5h5' },
  quick_fix: { name: 'QUICK FIX', text: 'Kills heal 35 health', icon: 'M12 4v16M4 12h16' },
  blast_suit: { name: 'BLAST SUIT', text: 'Half damage from explosions', icon: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z' },
  cold_trail: { name: 'COLD TRAIL', text: 'Enemies take longer to spot you', icon: 'M3 12c3-5 15-5 18 0-3 5-15 5-18 0zM5 20L19 4' },
  plated: { name: 'PLATED', text: 'Start every life with a plate', icon: 'M7 4h10l2 5-2 11H7L5 9zM9 9h6' },
  bandolier: { name: 'BANDOLIER', text: 'Two extra grenades', icon: 'M4 6l16 12M7 5l3 4M11 8l3 4M15 11l3 4' },
};
export const LETHALS = {
  frag: { name: 'FRAG GRENADE', text: 'Bounces, goes off after 2 s', fuse: 2, radius: 8.5, damage: 185, speed: 17.5 },
  impact: { name: 'IMPACT GRENADE', text: 'Goes off on the first thing it hits', fuse: 4, impact: true, radius: 5.5, damage: 150, speed: 21 },
  charge: { name: 'DEMOLITION CHARGE', text: 'Heavy, slow, clears a whole room', fuse: 3.2, radius: 12, damage: 260, speed: 10, scale: 1.7 },
};
export const TACTICALS = {
  stim: { name: 'STIM', text: 'Press H: heal at once', count: 2 },
  sensor: { name: 'PULSE SENSOR', text: 'Press H: 8 s of enemy contacts', count: 1 },
  plate: { name: 'FIELD PLATE', text: 'Press H: a fresh armour plate', count: 2 },
};
export const GUNS = {
  rifle: { kind: 'Assault rifle', primary: true }, ak: { kind: 'Assault rifle', primary: true }, suppressed: { kind: 'Assault rifle', primary: true },
  smg: { kind: 'Submachine gun', primary: true }, shotgun: { kind: 'Shotgun', primary: true }, lmg: { kind: 'Light machine gun', primary: true },
  sniper: { kind: 'Sniper rifle', primary: true }, pistol: { kind: 'Sidearm' },
};
const CLASSES = [
  { name: 'ASSAULT', primary: 'rifle', secondary: 'pistol', tactical: 'stim', perks: ['double_time', 'scavenger', 'quick_fix'] },
  { name: 'STALKER', primary: 'suppressed', secondary: 'smg', tactical: 'sensor', perks: ['cold_trail', 'double_time', 'quick_fix'] },
  { name: 'BREACHER', primary: 'shotgun', secondary: 'pistol', tactical: 'stim', perks: ['plated', 'blast_suit', 'quick_fix'] },
  { name: 'DEMOLITION', primary: 'lmg', secondary: 'pistol', tactical: 'stim', lethal: 'charge', perks: ['bandolier', 'blast_suit', 'scavenger'] },
  { name: 'SNIPER', primary: 'sniper', secondary: 'pistol', tactical: 'sensor', perks: ['cold_trail', 'scavenger', 'double_time'] },
  { name: 'CUSTOM 1', primary: 'ak', secondary: 'pistol', tactical: 'plate', perks: ['plated', 'scavenger', 'quick_fix'] },
  { name: 'CUSTOM 2', primary: 'smg', secondary: 'pistol', tactical: 'stim', lethal: 'impact', perks: ['double_time', 'quick_fix', 'bandolier'] },
  { name: 'CUSTOM 3', primary: 'rifle', secondary: 'shotgun', tactical: 'sensor', perks: ['cold_trail', 'plated', 'scavenger'] },
].map((c) => ({ lethal: 'frag', builds: {}, ...c }));
/** Difficulty: how hard they hit, how quickly they notice you, what a kill is worth is the same. */
export const SKILL = {
  recruit: { name: 'RECRUIT', text: 'Slow to notice you, weaker hits', damage: 0.6, see: 0.6 },
  regular: { name: 'REGULAR', text: 'The normal fight', damage: 1, see: 1 },
  veteran: { name: 'VETERAN', text: 'Sharp eyes, hard hits', damage: 1.45, see: 1.6 },
};

/** Everything chosen in the menus. Shares its key with saves from earlier versions. */
class Choices {
  constructor() {
    let old = {};
    try { old = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { /* unreadable save */ }
    Object.assign(this, {
      mode: 'br', map: 'market', bots: 9, chara: 'rook', outfit: 'base', cls: 0, claimed: [], squad: ['marsh', 'bone', 'frost'], skill: 'regular', ...old,
      classes: CLASSES.map((c, i) => ({ ...structuredClone(c), ...(old.classes?.[i] ?? {}) })),
    });
  }

  get current() {
    return this.classes[this.cls] ?? this.classes[0];
  }

  /** Put class `i` back the way it was issued. */
  reset(i) {
    this.classes[i] = structuredClone(CLASSES[i]);
    this.save();
  }

  save() {
    try { localStorage.setItem(KEY, JSON.stringify(this)); } catch { /* private window */ }
  }
}
export const choices = new Choices();
