/**
 * What can be fitted to each gun, and what it does. Every entry is a real model
 * (tools/blender/attach.py) on a real mount; its numbers multiply the gun's own.
 *
 *   ads      time to aim              hip, aim   size of the cone of fire
 *   climb    recoil upward            sway       recoil sideways
 *   speed    muzzle velocity          range      how far it keeps its damage
 *   zoom     view when aiming         reload     time to reload
 *   mag      rounds                   quiet      no flash, enemies hear it from close by only
 */
export const SLOTS = { optic: 'Optic', muzzle: 'Muzzle', under: 'Underbarrel', laser: 'Laser', mag: 'Magazine' };

export const ATTACH = {
  optic: {
    iron: { name: 'IRON SIGHTS', text: 'Nothing in the way', ads: 0.93, aim: 1.06 },
    tube: { name: 'TUBE RED DOT', text: 'The standard sight' },
    mini: { name: 'MINI REFLEX', text: 'Small and light', ads: 0.97 },
    dot: { name: 'OPEN RED DOT', text: 'Up fast, wide view', ads: 0.94 },
    holo: { name: 'HOLO SIGHT', text: 'Steadier aim', aim: 0.92 },
    holo3: { name: 'HOLO AND MAGNIFIER', text: 'More zoom, slower up', ads: 1.05, aim: 0.88, zoom: 0.9 },
    scope: { name: 'COMBAT SCOPE', text: 'Long range zoom', ads: 1.16, aim: 0.72, zoom: 0.62, sway: 0.94 },
  },
  muzzle: {
    none: { name: 'BARE MUZZLE', text: 'Fastest to aim', ads: 0.98 },
    flash: { name: 'FLASH HIDER', text: 'Less sideways kick', sway: 0.88 },
    brake: { name: 'MUZZLE BRAKE', text: 'Less climb', climb: 0.88, ads: 1.02 },
    comp: { name: 'COMPENSATOR', text: 'Least climb, wider hip fire', climb: 0.8, hip: 1.08, ads: 1.03 },
    silencer: { name: 'SUPPRESSOR', text: 'Quiet, no flash', quiet: true, speed: 1.05, range: 1.06, ads: 1.06 },
    can: { name: 'BUILT-IN SUPPRESSOR', text: 'Quiet, no flash', quiet: true },
  },
  under: {
    none: { name: 'NO GRIP', text: 'Lightest', ads: 0.98 },
    grip: { name: 'VERTICAL GRIP', text: 'Less climb', climb: 0.9, ads: 1.01 },
    angled: { name: 'ANGLED GRIP', text: 'Aims faster', ads: 0.9 },
    stubby: { name: 'STUBBY GRIP', text: 'Tighter hip fire', hip: 0.84, sway: 0.93 },
    bipod: { name: 'FOLDING BIPOD', text: 'Holds the gun down', climb: 0.7, sway: 0.85, ads: 1.12 },
  },
  laser: {
    none: { name: 'NO LASER', text: 'Nothing on the rail' },
    laser: { name: 'LASER BOX', text: 'Much tighter hip fire', hip: 0.72, ads: 0.97 },
  },
  mag: {
    std: { name: 'STANDARD MAGAZINE', text: 'As issued' },
    fast: { name: 'SHORT MAGAZINE', text: 'Fewer rounds, fast reload', mag: 0.7, reload: 0.76, ads: 0.96 },
    ext: { name: 'EXTENDED MAGAZINE', text: 'Half as many again', mag: 1.5, reload: 1.12, ads: 1.05 },
  },
};

/** What fits, the issued part first. Order is also the order of unlocking. */
export const FITS = {
  rifle: { optic: ['holo3', 'tube', 'dot', 'holo', 'scope'], muzzle: ['brake', 'none', 'flash', 'silencer', 'comp'], under: ['grip', 'none', 'angled', 'stubby', 'bipod'], laser: ['laser', 'none'], mag: ['std', 'fast', 'ext'] },
  suppressed: { optic: ['tube', 'dot', 'holo', 'holo3', 'scope'], muzzle: ['can'], under: ['angled', 'none', 'grip', 'stubby', 'bipod'], laser: ['laser', 'none'], mag: ['std', 'fast', 'ext'] },
  ak: { optic: ['tube', 'dot', 'holo', 'holo3', 'scope'], muzzle: ['none', 'flash', 'brake', 'silencer', 'comp'], under: ['grip', 'none', 'angled', 'stubby', 'bipod'], laser: ['none', 'laser'], mag: ['std', 'fast', 'ext'] },
  smg: { optic: ['tube', 'dot', 'holo'], muzzle: ['none', 'flash', 'silencer', 'comp'], under: ['none', 'stubby'], laser: ['none', 'laser'], mag: ['std', 'fast', 'ext'] },
  lmg: { optic: ['holo3', 'tube', 'dot', 'holo', 'scope'], muzzle: ['none', 'flash', 'brake', 'silencer', 'comp'], under: ['grip', 'none', 'angled', 'stubby', 'bipod'], laser: ['none', 'laser'], mag: ['std', 'fast'] },
  shotgun: { optic: ['mini', 'iron', 'dot', 'holo'], muzzle: ['none'], under: [], laser: ['none', 'laser'], mag: ['std', 'fast', 'ext'] },
  sniper: { optic: ['scope', 'holo', 'holo3'], muzzle: ['brake', 'none', 'silencer'], under: ['bipod', 'none', 'angled'], laser: ['none', 'laser'], mag: ['std', 'fast', 'ext'] },
  pistol: { optic: ['mini', 'iron'], muzzle: ['none', 'comp', 'silencer'], under: [], laser: ['none', 'laser'], mag: ['std', 'ext'] },
};
export const issued = (id) => Object.fromEntries(Object.entries(FITS[id]).filter(([, l]) => l.length).map(([k, l]) => [k, l[0]]));

/** Extra parts in the order they unlock: one at each weapon level from 2. */
export const UNLOCKS = Object.fromEntries(Object.entries(FITS).map(([id, slots]) => {
  const lists = Object.entries(slots).map(([k, l]) => l.slice(1).map((v) => [k, v]));
  const out = [];
  for (let i = 0; lists.some((l) => l[i]); i++) for (const l of lists) if (l[i]) out.push(l[i]);
  return [id, out];
}));
export const levelFor = (id, slot, part) => {
  const i = UNLOCKS[id].findIndex(([s, p]) => s === slot && p === part);
  return i < 0 ? 1 : i + 2;
};

/** A saved build with anything unknown replaced by the issued part. */
export function cleanBuild(id, build) {
  const out = issued(id);
  for (const k of Object.keys(out)) if (FITS[id][k].includes(build?.[k])) out[k] = build[k];
  return out;
}
export const buildKey = (b) => Object.values(b).join('.');

const product = (build, stat) => Object.entries(build).reduce((v, [k, p]) => v * (ATTACH[k][p]?.[stat] ?? 1), 1);

/** The gun's numbers with `build` on it. `base` already describes the issued gun. */
export function statsWith(base, id, build) {
  const was = issued(id);
  const m = (s) => product(build, s) / product(was, s);
  const quiet = ATTACH.muzzle[build.muzzle]?.quiet;
  return {
    ...base,
    recoil: { ...base.recoil, pitch: base.recoil.pitch * m('climb'), yaw: base.recoil.yaw * m('sway') },
    adsTime: base.adsTime * m('ads'),
    spreadHip: base.spreadHip * m('hip'),
    spreadAds: base.spreadAds * m('aim'),
    muzzleVelocity: base.muzzleVelocity * m('speed'),
    maxRange: base.maxRange * m('range'),
    adsFov: (base.adsFov ?? 0.75) * m('zoom'),
    reloadTac: base.reloadTac * m('reload'),
    reloadEmpty: base.reloadEmpty * m('reload'),
    magSize: Math.round(base.magSize * m('mag')),
    class: quiet ? 'suppressed' : base.class === 'suppressed' ? 'carbine' : base.class,
    suppressed: !!quiet,
    cycleTime: 60 / base.rpm,
  };
}

/** How fast each gun lets its owner run. */
export const CARRY = { pistol: 1.06, smg: 1.04, shotgun: 1, rifle: 1, suppressed: 1, ak: 0.98, sniper: 0.95, lmg: 0.92 };

const bar = (v, lo, hi) => Math.round(100 * Math.min(1, Math.max(0.04, (v - lo) / (hi - lo))));
/** 0..100 for the menus, worked out from the numbers the gun really uses. */
export function gauges(d, id) {
  const hit = d.damage * (id === 'shotgun' ? d.pellets ?? 8 : 1);
  return {
    Damage: bar(hit, 5, 125),
    'Fire rate': bar(d.rpm, 0, 1000),
    Range: bar(d.maxRange * (0.4 + d.dropoff), 30, 620),
    Accuracy: bar(4.2 - d.spreadHip * 0.8 - d.spreadAds * 2.2, 0, 2.6),
    Control: bar(1 - (d.recoil.pitch + d.recoil.yaw) * 34, 0, 0.8),
    Handling: bar(0.5 - d.adsTime, 0.05, 0.36),
    Mobility: bar(CARRY[id], 0.86, 1.08),
  };
}
