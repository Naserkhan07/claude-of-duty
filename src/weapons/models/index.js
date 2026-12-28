import { buildRifle } from './rifle.js';
import { buildSmg } from './smg.js';
import { buildPistol } from './pistol.js';
import { buildAk } from './ak.js';
import { buildShotgun } from './shotgun.js';
import { buildSniper } from './sniper.js';
import { buildLmg } from './lmg.js';
import { buildSuppressed } from './suppressed.js';

export { WEAPON_ORDER } from './order.js';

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
