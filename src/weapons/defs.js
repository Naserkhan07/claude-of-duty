import { DEG } from './mathx.js';

/**
 * Weapon data.
 *
 * Ballistics are real: 5.56x45 leaves a 14.5" barrel at ~880 m/s, 9x19 from a
 * 4.5" barrel at ~360 m/s, and both drop under gravity on the way to the
 * target. Rates of fire, magazine capacities and ADS times are the real ones
 * too (an M4A1 is 800 rpm and reaches the optic in about 220 ms).
 *
 * Recoil is split in two, exactly as a modern shooter does it:
 *   - `pattern`  a DETERMINISTIC per-shot camera climb a player can memorise
 *                and counter. Generated once from a fixed seed.
 *   - `spread`   a random cone that grows with sustained fire and shrinks when
 *                aiming, crouched or still. This is the part you cannot learn.
 */

export const WEAPON_DEFS = {
  rifle: {
    id: 'rifle',
    label: 'M4A1',
    class: 'carbine',
    caliber: '5.56x45',
    /* --- fire control --- */
    rpm: 800,
    modes: ['auto', 'burst', 'semi'],
    burstCount: 3,
    burstRpm: 950,
    burstDelay: 0.16,
    /* --- ammunition --- */
    magSize: 30,
    reserve: 210,
    /* --- terminal ballistics --- */
    muzzleVelocity: 880,
    damage: 33,
    penetration: 1.0,
    dropoff: 0.62,
    maxRange: 420,
    dragK: 0.28,
    tracerEvery: 3,
    /* --- accuracy (degrees) --- */
    spreadHip: 2.05,
    spreadAds: 0.24,
    spreadPerShot: 0.3,
    spreadMax: 3.4,
    spreadDecay: 3.6,
    /* --- recoil --- */
    recoil: {
      pitch: 0.0085, // radians of camera climb per shot
      yaw: 0.0022,
      kickBack: 0.019, // metres the viewmodel travels rearward
      kickUp: 0.0072,
      roll: 0.032,
      punch: 0.35,
      freq: 8.5,
      damping: 0.42,
      patternLength: 30,
      patternSeed: 0x4d34a1,
      climbShape: [1.45, 1.3, 1.15, 1.05, 1.0], // first-shots multiplier
      drift: 0.55, // how much the pattern wanders horizontally
    },
    /* --- handling (seconds) --- */
    adsTime: 0.22,
    adsFov: 0.74,
    viewFov: 0.86,
    reloadTac: 1.67,
    reloadEmpty: 2.22,
    inspectTime: 3.2,
    drawTime: 0.62,
    holsterTime: 0.4,
    /* --- pose ---
     * Weapon-local origin is the web of the shooting hand (top of the grip).
     * The butt pad is at z=+0.245, the muzzle crown at z=-0.502, the optic
     * ocular at (0, 0.142, +0.006) and the mag floorplate ~150 mm below origin.
     *
     * SOLVED FROM THE BORE AXIS, not from where the optic happens to land.
     *
     * The previous pose (hipPos [0.081,-0.192,-0.215], hipRot [-0.026,0.076,
     * 0.055]) was derived by putting the OPTIC at a chosen screen position, and
     * that is the wrong constraint: it left the bore 1.5 deg nose-down with the
     * weapon only 215 mm from the eye, so the whole barrel forward of the
     * receiver ran off the top-left of the frame and the muzzle crown — where
     * the flash spawns — projected onto empty street. What reads as "the gun
     * points at the crosshair" is the MUZZLE being visible, up-left of the
     * receiver, on the way to the centre of the screen.
     *
     * Constraints, in order:
     *   1. bore axis 4.0 deg LEFT of view-forward (converging on the crosshair)
     *      and 2.9 deg nose-down:  rx = -0.050, ry = +0.070
     *   2. rolled 7.7 deg so the LEFT flank of the receiver (the side that
     *      carries the rollmark, the bolt catch and the port) faces the camera
     *      and the rail deck turns edge-on instead of presenting its lit top
     *      face:  rz = -0.135
     *   3. muzzle crown inside x 1050-1300, y 620-780 at 1920x1080
     *   4. optic ocular below and right of screen centre
     *   5. magazine + pistol grip in the lower-right frame
     *
     * With the rotation above the muzzle offset is (-0.025, +0.049, -0.505) and
     * the ocular offset (+0.019, +0.141, -0.003), so at a 60 deg vertical view
     * FOV (half-height 0.5774|z|, half-width 1.0264|z|):
     *   muzzle -> (1064, 698)   ocular -> (1374, 677)   magwell mouth -> (1268, 870)
     * i.e. the muzzle is 300 px up-LEFT of the optic and heading for the middle
     * of the frame, which is the read that was missing.
     *
     * z = -0.30 (was -0.215) is what makes the weapon small enough for the mag
     * and grip to enter the frame at all: the gun's vertical extent from optic
     * to floorplate is 291 mm, and at 215 mm from the eye that is 93% of the
     * frame height. It is also the limit — the support hand is then 620 mm
     * downrange of a shoulder 200 mm off the eye, and a 572 mm arm has nothing
     * left. The butt pad ends up 60 mm in FRONT of the eye but 140 mm off axis,
     * so it is outside the frustum rather than clipped by the near plane. */
    hipPos: [0.118, -0.185, -0.3],
    hipRot: [-0.05, 0.081, -0.135],
    adsCant: [0, 0, 0.004],
    /* Eye to the rear lens.
     *
     * MEASURED FROM THE ADS FRAME, not chosen for realism. Two numbers have to
     * come out right and they pull in opposite directions:
     *
     *   housing size     the 31 mm tube's outer rim subtends rOuter/relief. At
     *                    0.078 that was 256 px of radius — a 512 px ring, HALF
     *                    the frame height, and every critic called the optic
     *                    oversized. 0.115 puts it at 168 px (336 px across,
     *                    31% of frame height), which is where a modern shooter
     *                    frames a tube sight.
     *   sight picture    is stopped by the objective bore at (relief + len), so a
     *                    LONGER relief improves the picture-to-housing ratio:
     *                    (relief)/(relief+len) goes from 0.53 to 0.69.
     *
     * So both wanted the same thing and the old value was simply too close. With
     * the 52 mm tube and the flared bore (see parts.js buildOptic) this lands the
     * clear aperture at 115 px against a 168 px housing. */
    eyeRelief: 0.115,
    /* Sprint: gun dropped and angled across the body, muzzle down-left.
     * Carried over by the same delta as the hip pose so the blend does not
     * translate the weapon 90 mm sideways on the way into a sprint. */
    sprintPos: [0.09, -0.262, -0.275],
    sprintRot: [-0.4, 0.6, 0.2],
    lowReadyPos: [0.112, -0.28, -0.289],
    lowReadyRot: [-0.46, 0.125, -0.09],
    swayScale: 1,
    bobScale: 1,
    magLen: 0.212,
  },

  smg: {
    id: 'smg',
    label: 'AKS-74U',
    class: 'smg',
    caliber: '9x19',
    rpm: 950,
    modes: ['auto', 'semi'],
    burstCount: 2,
    burstRpm: 1100,
    burstDelay: 0.14,
    magSize: 32,
    reserve: 224,
    muzzleVelocity: 400,
    damage: 24,
    penetration: 0.45,
    dropoff: 0.48,
    maxRange: 240,
    dragK: 0.42,
    tracerEvery: 4,
    spreadHip: 2.5,
    spreadAds: 0.4,
    spreadPerShot: 0.26,
    spreadMax: 3.9,
    spreadDecay: 4.4,
    recoil: {
      pitch: 0.0058,
      yaw: 0.0026,
      kickBack: 0.0135,
      kickUp: 0.0052,
      roll: 0.026,
      punch: 0.24,
      freq: 10.5,
      damping: 0.4,
      patternLength: 32,
      patternSeed: 0x9ac31f,
      climbShape: [1.3, 1.18, 1.08, 1.0],
      drift: 0.8,
    },
    adsTime: 0.185,
    adsFov: 0.78,
    viewFov: 0.88,
    reloadTac: 1.48,
    reloadEmpty: 1.94,
    inspectTime: 2.9,
    drawTime: 0.52,
    holsterTime: 0.34,
    /* Solved from the bore axis exactly as the rifle's is (see there): 4.1 deg of
     * convergence, 2.9 deg nose-down, 7.5 deg of outboard roll, and far enough
     * out that the muzzle of a 210 mm barrel is on screen up-left of the optic. */
    hipPos: [0.111, -0.163, -0.288],
    hipRot: [-0.05, 0.072, -0.131],
    adsCant: [0, 0, 0.005],
    /* Same aperture-budget derivation as the rifle (see there): the 27.6 mm tube's
     * outer rim wants to land near 165 px of radius and the 44 mm bore wants the
     * eye far enough back that the objective is not the stop. */
    eyeRelief: 0.104,
    sprintPos: [0.088, -0.24, -0.262],
    sprintRot: [-0.38, 0.58, 0.19],
    lowReadyPos: [0.108, -0.252, -0.276],
    lowReadyRot: [-0.44, 0.125, -0.085],
    swayScale: 0.92,
    bobScale: 0.95,
    magLen: 0.192,
  },

  pistol: {
    id: 'pistol',
    label: 'P-19',
    class: 'pistol',
    caliber: '9x19',
    rpm: 460,
    modes: ['semi'],
    burstCount: 1,
    burstRpm: 460,
    burstDelay: 0.1,
    magSize: 17,
    reserve: 68,
    muzzleVelocity: 360,
    damage: 28,
    penetration: 0.35,
    dropoff: 0.42,
    maxRange: 180,
    dragK: 0.46,
    tracerEvery: 5,
    spreadHip: 3.1,
    spreadAds: 0.5,
    spreadPerShot: 0.42,
    spreadMax: 4.6,
    spreadDecay: 5.2,
    recoil: {
      pitch: 0.0125,
      yaw: 0.0032,
      kickBack: 0.012,
      kickUp: 0.0105,
      roll: 0.018,
      punch: 0.3,
      freq: 9.0,
      damping: 0.45,
      patternLength: 17,
      patternSeed: 0x1f77bc,
      climbShape: [1.0],
      drift: 1.2,
    },
    adsTime: 0.16,
    adsFov: 0.86,
    viewFov: 0.92,
    reloadTac: 1.29,
    reloadEmpty: 1.7,
    inspectTime: 2.6,
    drawTime: 0.42,
    holsterTime: 0.3,
    /* A pistol is held out on the arms rather than braced on the shoulder, so
     * the hip pose is FURTHER from the eye than a carbine's and the ADS eye
     * relief is most of an arm's length. 0.34 m keeps both elbows visibly bent;
     * past ~0.40 m the two-bone solve hits full extension and they lock. */
    hipPos: [0.115, -0.15, -0.34],
    hipRot: [-0.05, 0.066, -0.115],
    adsCant: [0, 0, 0.003],
    eyeRelief: 0.34,
    sprintPos: [0.09, -0.25, -0.28],
    sprintRot: [-0.42, 0.5, 0.14],
    lowReadyPos: [0.1, -0.26, -0.32],
    lowReadyRot: [-0.44, 0.105, -0.07],
    swayScale: 1.15,
    bobScale: 1.1,
    magLen: 0.108,
  },

  ak: {
    id: 'ak',
    label: 'AK-12',
    class: 'rifle',
    caliber: '7.62x39',
    rpm: 600,
    modes: ['auto', 'semi'],
    burstCount: 2,
    burstRpm: 750,
    burstDelay: 0.16,
    magSize: 30,
    reserve: 180,
    muzzleVelocity: 715,
    damage: 42,
    penetration: 1.28,
    dropoff: 0.65,
    maxRange: 440,
    dragK: 0.3,
    tracerEvery: 3,
    spreadHip: 2.35,
    spreadAds: 0.28,
    spreadPerShot: 0.38,
    spreadMax: 4.1,
    spreadDecay: 3.3,
    recoil: {
      pitch: 0.0112,
      yaw: 0.0029,
      kickBack: 0.023,
      kickUp: 0.0094,
      roll: 0.038,
      punch: 0.44,
      freq: 7.8,
      damping: 0.4,
      patternLength: 30,
      patternSeed: 0x762a39,
      climbShape: [1.5, 1.35, 1.2, 1.08, 1.0],
      drift: 0.72,
    },
    adsTime: 0.25,
    adsFov: 0.74,
    viewFov: 0.86,
    reloadTac: 1.85,
    reloadEmpty: 2.41,
    inspectTime: 3.3,
    drawTime: 0.66,
    holsterTime: 0.42,
    hipPos: [0.118, -0.185, -0.305],
    hipRot: [-0.05, 0.081, -0.135],
    adsCant: [0, 0, 0.004],
    eyeRelief: 0.112,
    sprintPos: [0.09, -0.262, -0.278],
    sprintRot: [-0.4, 0.6, 0.2],
    lowReadyPos: [0.112, -0.28, -0.292],
    lowReadyRot: [-0.46, 0.125, -0.09],
    swayScale: 1.05,
    bobScale: 1.02,
    magLen: 0.228,
  },

  shotgun: {
    id: 'shotgun',
    label: 'M870 TAC',
    class: 'shotgun',
    caliber: '12ga',
    rpm: 72,
    modes: ['semi'],
    burstCount: 1,
    burstRpm: 72,
    burstDelay: 0.2,
    pellets: 8,
    pelletSpread: 2.1,
    magSize: 8,
    reserve: 48,
    muzzleVelocity: 410,
    damage: 19,
    penetration: 0.35,
    dropoff: 0.25,
    maxRange: 95,
    dragK: 0.95,
    tracerEvery: 1,
    spreadHip: 3.4,
    spreadAds: 1.6,
    spreadPerShot: 1.1,
    spreadMax: 5.5,
    spreadDecay: 3.8,
    recoil: {
      pitch: 0.028,
      yaw: 0.0055,
      kickBack: 0.042,
      kickUp: 0.018,
      roll: 0.045,
      punch: 0.68,
      freq: 6.5,
      damping: 0.44,
      patternLength: 8,
      patternSeed: 0x12870c,
      climbShape: [1.15, 1.05, 1.0],
      drift: 0.6,
    },
    adsTime: 0.24,
    adsFov: 0.78,
    viewFov: 0.88,
    reloadTac: 1.76,
    reloadEmpty: 2.31,
    inspectTime: 3.1,
    drawTime: 0.68,
    holsterTime: 0.44,
    hipPos: [0.118, -0.184, -0.305],
    hipRot: [-0.05, 0.08, -0.135],
    adsCant: [0, 0, 0.003],
    eyeRelief: 0.16,
    sprintPos: [0.09, -0.264, -0.28],
    sprintRot: [-0.42, 0.6, 0.2],
    lowReadyPos: [0.112, -0.282, -0.295],
    lowReadyRot: [-0.46, 0.125, -0.09],
    swayScale: 1.08,
    bobScale: 1.05,
    magLen: 0.145,
  },

  sniper: {
    id: 'sniper',
    label: 'AX-MC .338',
    class: 'sniper',
    caliber: '.338 Lapua',
    rpm: 46,
    modes: ['semi'],
    burstCount: 1,
    burstRpm: 46,
    burstDelay: 0.3,
    magSize: 7,
    reserve: 35,
    muzzleVelocity: 960,
    damage: 108,
    penetration: 2.3,
    dropoff: 0.85,
    maxRange: 800,
    dragK: 0.14,
    tracerEvery: 1,
    spreadHip: 4.5,
    spreadAds: 0.04,
    spreadPerShot: 1.4,
    spreadMax: 6.0,
    spreadDecay: 2.6,
    recoil: {
      pitch: 0.036,
      yaw: 0.0045,
      kickBack: 0.048,
      kickUp: 0.022,
      roll: 0.05,
      punch: 0.85,
      freq: 5.8,
      damping: 0.46,
      patternLength: 7,
      patternSeed: 0x338a01,
      climbShape: [1.1, 1.0],
      drift: 0.4,
    },
    adsTime: 0.36,
    adsFov: 0.45,
    viewFov: 0.74,
    reloadTac: 2.04,
    reloadEmpty: 2.59,
    inspectTime: 3.5,
    drawTime: 0.78,
    holsterTime: 0.5,
    hipPos: [0.122, -0.188, -0.315],
    hipRot: [-0.05, 0.082, -0.135],
    adsCant: [0, 0, 0.002],
    eyeRelief: 0.095,
    sprintPos: [0.094, -0.268, -0.285],
    sprintRot: [-0.42, 0.62, 0.2],
    lowReadyPos: [0.114, -0.286, -0.3],
    lowReadyRot: [-0.46, 0.125, -0.09],
    swayScale: 1.25,
    bobScale: 1.15,
    magLen: 0.135,
  },

  lmg: {
    id: 'lmg',
    label: 'RPK-12',
    class: 'lmg',
    caliber: '5.56x45',
    rpm: 750,
    modes: ['auto'],
    burstCount: 3,
    burstRpm: 750,
    burstDelay: 0.2,
    magSize: 100,
    reserve: 300,
    muzzleVelocity: 915,
    damage: 34,
    penetration: 1.18,
    dropoff: 0.68,
    maxRange: 480,
    dragK: 0.26,
    tracerEvery: 4,
    spreadHip: 2.9,
    spreadAds: 0.32,
    spreadPerShot: 0.24,
    spreadMax: 4.2,
    spreadDecay: 3.0,
    recoil: {
      pitch: 0.0082,
      yaw: 0.0028,
      kickBack: 0.018,
      kickUp: 0.007,
      roll: 0.028,
      punch: 0.34,
      freq: 8.2,
      damping: 0.44,
      patternLength: 50,
      patternSeed: 0x2495a1,
      climbShape: [1.35, 1.2, 1.1, 1.0],
      drift: 0.78,
    },
    adsTime: 0.34,
    adsFov: 0.74,
    viewFov: 0.86,
    reloadTac: 2.5,
    reloadEmpty: 3.24,
    inspectTime: 3.5,
    drawTime: 0.82,
    holsterTime: 0.54,
    hipPos: [0.122, -0.19, -0.312],
    hipRot: [-0.05, 0.082, -0.138],
    adsCant: [0, 0, 0.004],
    eyeRelief: 0.115,
    sprintPos: [0.095, -0.27, -0.285],
    sprintRot: [-0.42, 0.62, 0.22],
    lowReadyPos: [0.116, -0.288, -0.298],
    lowReadyRot: [-0.46, 0.125, -0.09],
    swayScale: 1.18,
    bobScale: 1.16,
    magLen: 0.145,
  },

  suppressed: {
    id: 'suppressed',
    label: 'M4-SD',
    class: 'suppressed',
    suppressed: true,
    caliber: '.300 BLK',
    rpm: 780,
    modes: ['auto', 'semi'],
    burstCount: 3,
    burstRpm: 900,
    burstDelay: 0.15,
    magSize: 30,
    reserve: 210,
    muzzleVelocity: 640,
    damage: 31,
    penetration: 0.85,
    dropoff: 0.56,
    maxRange: 340,
    dragK: 0.32,
    tracerEvery: 4,
    spreadHip: 1.85,
    spreadAds: 0.22,
    spreadPerShot: 0.25,
    spreadMax: 3.1,
    spreadDecay: 4.0,
    recoil: {
      pitch: 0.0068,
      yaw: 0.0019,
      kickBack: 0.015,
      kickUp: 0.0056,
      roll: 0.024,
      punch: 0.26,
      freq: 9.2,
      damping: 0.44,
      patternLength: 30,
      patternSeed: 0x300b1c,
      climbShape: [1.3, 1.18, 1.08, 1.0],
      drift: 0.45,
    },
    adsTime: 0.2,
    adsFov: 0.74,
    viewFov: 0.86,
    reloadTac: 1.57,
    reloadEmpty: 2.13,
    inspectTime: 3.1,
    drawTime: 0.58,
    holsterTime: 0.36,
    hipPos: [0.118, -0.185, -0.3],
    hipRot: [-0.05, 0.081, -0.135],
    adsCant: [0, 0, 0.004],
    eyeRelief: 0.115,
    sprintPos: [0.09, -0.262, -0.275],
    sprintRot: [-0.4, 0.6, 0.2],
    lowReadyPos: [0.112, -0.28, -0.289],
    lowReadyRot: [-0.46, 0.125, -0.09],
    swayScale: 0.94,
    bobScale: 0.96,
    magLen: 0.212,
  },
};

/**
 * Generate the deterministic recoil pattern for a weapon.
 *
 * The shape is what a player learns: a strong vertical climb for the first few
 * shots, then the vertical settles while the muzzle starts to wander sideways
 * in a smooth, repeatable S. Everything comes from one fixed seed so the same
 * weapon always kicks the same way — including in capture mode.
 *
 * @returns {Float32Array} pairs of [pitch, yaw] in radians, length n*2.
 */
export function buildRecoilPattern(def, Rng) {
  const r = def.recoil;
  const n = r.patternLength;
  const rng = new Rng(r.patternSeed);
  const out = new Float32Array(n * 2);
  // Two out-of-phase wanders make the horizontal read as a learnable snake
  // rather than as noise.
  const phase = rng.float() * Math.PI * 2;
  const phase2 = rng.float() * Math.PI * 2;
  const bias = rng.signed() * 0.35;
  for (let i = 0; i < n; i++) {
    const shot = i;
    const climb = r.climbShape[Math.min(shot, r.climbShape.length - 1)];
    // Vertical: strong early, tapering, with a per-shot signature bump.
    const sig = 0.88 + rng.float() * 0.24;
    out[i * 2] = r.pitch * climb * sig;
    // Horizontal: a smooth snake plus a fixed per-shot signature.
    const t = i / Math.max(1, n - 1);
    const snake =
      Math.sin(phase + t * Math.PI * 2.6) * 0.75 + Math.sin(phase2 + t * Math.PI * 5.1) * 0.35;
    out[i * 2 + 1] = r.yaw * (snake * r.drift * 3.2 + bias + rng.signed() * 0.25);
  }
  return out;
}

export const SPREAD_MODS = {
  crouch: 0.78,
  prone: 0.6,
  still: 0.82,
  walking: 1.15,
  sprinting: 2.2,
  airborne: 2.0,
  hipfire: 1,
};

export const DEG2RAD = DEG;
