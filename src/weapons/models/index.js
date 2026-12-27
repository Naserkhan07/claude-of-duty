import { buildRifle } from './rifle.js';
import { buildSmg } from './smg.js';
import { buildPistol } from './pistol.js';
import { buildAk } from './ak.js';
import { buildShotgun } from './shotgun.js';
import { buildSniper } from './sniper.js';
import { buildLmg } from './lmg.js';
import { buildSuppressed } from './suppressed.js';

export const WEAPON_ORDER = [
  'rifle',
  'smg',
  'pistol',
  'ak',
  'shotgun',
  'sniper',
  'lmg',
  'suppressed',
];

export const WEAPON_BUILDERS = {
  rifle: buildRifle,
  smg: buildSmg,
  pistol: buildPistol,
  ak: buildAk,
  shotgun: buildShotgun,
  sniper: buildSniper,
  lmg: buildLmg,
  suppressed: buildSuppressed,
};
