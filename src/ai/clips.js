/**
 * AI — what a gunfight adds on top of the recorded movement (see motion.js).
 *
 * Deltas are local euler angles in degrees on top of the bind pose:
 *   x  flexion   — positive bends the bone forward (knee extends, spine bows)
 *   y  twist     — roll about the bone's own length
 *   z  lateral   — positive tips the bone toward the character's right
 */
import { play } from './motion.js';

/** Stock in the shoulder, head over the sights. */
export function aimAdd(P, w = 1) {
  P.d('Spine2', 2.0 * w, -5.0 * w, 0);
  P.d('Neck', 5.0 * w, 3.0 * w, 0);
  P.d('Head', -3.5 * w, 2.0 * w, -1.5 * w);
  P.d('ClavicleR', -6.0 * w, -2 * w, 5.0 * w);
  P.d('ClavicleL', -3.0 * w, 4 * w, -3.0 * w);
  P.d('UpperArmR', 10 * w, 0, 14 * w);
  P.d('ForearmR', -12 * w, 0, 0);
  P.d('UpperArmL', 8 * w, 0, -6 * w);
}

/**
 * Firing impulse. `t` is seconds since the shot; the shape is a fast spike and
 * a springy settle, which is what makes a burst read as recoil rather than as
 * a wobble.
 */
export function recoilAdd(P, t, strength = 1) {
  if (t > 0.26) return;
  const e = Math.exp(-t * 16);
  const osc = Math.sin(t * 92);
  const k = strength * e;
  P.d('ClavicleR', -7 * k, 0, 3 * k);
  P.d('UpperArmR', -9 * k + 2 * osc * k, 0, 5 * k);
  P.d('ForearmR', 7 * k, 0, 0);
  P.d('ClavicleL', -3 * k, 0, -2 * k);
  P.d('UpperArmL', -6 * k, 0, -3 * k);
  P.d('Spine2', -3.5 * k, 1.5 * k * osc, 0);
  P.d('Spine1', -2.0 * k, 0, 0);
  P.d('Neck', -2.5 * k, 0, 0);
  P.d('Head', 1.5 * k, 0.8 * k * osc, 0);
}

/** Struck: the recorded stagger for that side, over in under a second. */
export const HIT_TIME = 0.8;
export function hitAdd(P, region, t, side = 0, strength = 1) {
  P.w = Math.min(1.2, strength);
  play(P, /leg/i.test(region) ? 'hitLegs' : region === 'armL' ? 'hitLeft' : region === 'armR' ? 'hitRight' : region === 'head' || Math.abs(side) < 0.4 ? 'hitFront' : side > 0 ? 'hitRight' : 'hitLeft', t * 1.6, { from: 0 });
  P.w = 1;
}

/** Flinch/duck when rounds crack past. */
export function suppressAdd(P, w) {
  if (w <= 0) return;
  P.d('Hips', 7 * w, 0, 0);
  P.d('Spine', 9 * w, 0, 0);
  P.d('Spine1', 8 * w, 0, 0);
  P.d('Spine2', 6 * w, 0, 0);
  P.d('Neck', -6 * w, 0, 0);
  P.d('Head', -8 * w, 0, 0);
  P.d('UpLegR', 16 * w, 0, 0);
  P.d('LegR', -26 * w, 0, 0);
  P.d('UpLegL', 14 * w, 0, 0);
  P.d('LegL', -24 * w, 0, 0);
  P.hip(0, -0.10 * w, 0);
}
