/**
 * Central tuning + quality configuration.
 * Subsystems read from here rather than hardcoding magic numbers, so the
 * quality scaler and the capture harness can drive everything from one place.
 */

export const PHYSICS_HZ = 120;
export const FIXED_DT = 1 / PHYSICS_HZ;
/** Never simulate more than this many physics steps in one frame (spiral-of-death guard). */
export const MAX_SUBSTEPS = 4;

/** Real-world units are metres, seconds, kilograms. */
export const UNITS = {
  gravity: -9.81 * 2.1, // Games use exaggerated gravity; CoD-like feel.
  playerHeight: 1.78,
  playerCrouchHeight: 1.12,
  playerRadius: 0.32,
  eyeOffset: 0.12, // below top of capsule
};

export const QUALITY_PRESETS = {
  low: {
    mirror: null,
    worldLod: 0.6,
    grassReach: 3,
    grassPerCell: 10,
    renderScale: 0.65,
    maxPixelRatio: 1.0,
    shadows: false,
    shadowMapSize: 0,
    cascades: 0,
    shadowDistance: 0,
    taa: false,
    fxaa: false,
    gtao: false,
    ssr: false,
    volumetrics: false,
    motionBlur: false,
    dof: false,
    bloom: false,
    parallax: false,
    detile: false,
    triplanar: false,
    fastShading: true,
    fastIbl: true,
    viewSamples: 0,
    maxPointLights: 4,
    anisotropy: 4,
    particleBudget: 1500,
    decalBudget: 48,
  },
  medium: {
    mirror: { scale: 0.34, every: 3, reach: 90 },
    worldLod: 0.8,
    grassReach: 4,
    grassPerCell: 18,
    renderScale: 1.0,
    maxPixelRatio: 1.5,
    shadows: false,
    shadowMapSize: 0,
    cascades: 0,
    shadowDistance: 0,
    taa: false,
    fxaa: false,
    gtao: false,
    ssr: false,
    volumetrics: false,
    motionBlur: false,
    dof: false,
    bloom: false,
    parallax: false,
    detile: false,
    triplanar: false,
    fastShading: true,
    fastIbl: true,
    viewSamples: 0,
    maxPointLights: 2,
    anisotropy: 2,
    particleBudget: 3000,
    decalBudget: 96,
  },
  high: {
    mirror: { scale: 0.5, every: 2, reach: 150 },
    renderScale: 1.0,
    maxPixelRatio: 1.5,
    shadows: false,
    shadowMapSize: 0,
    cascades: 0,
    shadowDistance: 0,
    taa: true,
    fxaa: false,
    gtao: false,
    ssr: false,
    volumetrics: false,
    motionBlur: false,
    dof: true,
    bloom: true,
    parallax: false,
    detile: false,
    triplanar: true,
    fastShading: false,
    fastIbl: false,
    viewSamples: 2,
    maxPointLights: 10,
    anisotropy: 16,
    particleBudget: 8000,
    decalBudget: 256,
  },
  ultra: {
    mirror: { scale: 0.65, every: 1, reach: 220 },
    renderScale: 1.0,
    maxPixelRatio: 1.5,
    shadows: false,
    shadowMapSize: 0,
    cascades: 0,
    shadowDistance: 0,
    taa: true,
    fxaa: false,
    gtao: true,
    ssr: true,
    volumetrics: false,
    motionBlur: true,
    dof: true,
    bloom: true,
    parallax: true,
    detile: true,
    triplanar: true,
    fastShading: false,
    fastIbl: false,
    viewSamples: 4,
    maxPointLights: 12,
    anisotropy: 16,
    particleBudget: 16000,
    decalBudget: 512,
  },
};

export const DEFAULTS = {
  quality: 'medium',
  map: 'market',
  fov: 80, // horizontal-ish vertical FOV, CoD default feel
  adsFovScale: 0.72,
  sensitivity: 0.0022,
  adsSensScale: 0.65,
  invertY: false,
  exposure: 1.0,
  /** Capture mode disables anything nondeterministic so screenshots are stable. */
  deterministic: false,
};

export function createConfig(overrides = {}) {
  const cfg = { ...DEFAULTS, ...overrides };
  cfg.q = { ...QUALITY_PRESETS[cfg.quality] };
  cfg.setQuality = (name) => {
    if (!QUALITY_PRESETS[name]) throw new Error(`unknown quality preset "${name}"`);
    cfg.quality = name;
    Object.assign(cfg.q, QUALITY_PRESETS[name]);
  };
  return cfg;
}
