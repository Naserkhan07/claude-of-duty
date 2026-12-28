/** The player's settings, kept between launches. main.js reads `quality` before the engine starts. */
const KEY = 'cod.settings.v1';
export const SETTING_DEFAULTS = { quality: null, sens: 1, fov: 80, invertY: false, master: 100, effects: 100, voices: 100, ambience: 100, fps: false };
/** Volume sliders, and the mixer buses each one moves. */
const BUSES = { effects: ['weapons', 'foley'], voices: ['voice'], ambience: ['ambience'] };

export const settings = { ...SETTING_DEFAULTS };
try { Object.assign(settings, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* unreadable save */ }

const save = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private window */ } };

/** Remember what the pause menu changes too. */
export function watchSettings(ctx) {
  const on = (event, fn) => ctx.events.on(event, (e) => { fn(e); save(); });
  on('ui:quality', (e) => { settings.quality = e.quality; });
  on('ui:sensitivity', (e) => { settings.sens = e.multiplier; });
  on('ui:fov', (e) => { settings.fov = e.value; });
  on('ui:setting', (e) => { if (e.key === 'invertY') settings.invertY = e.value; });
}

/** Push the saved values into the running game. */
export function applySettings(ctx) {
  const c = ctx.config;
  c.sensitivity = 0.0022 * settings.sens;
  c.fov = settings.fov;
  c.invertY = settings.invertY;
  applyVolume(ctx);
}

export function applyVolume(ctx) {
  const mix = ctx.peek('audio')?.mixer;
  if (!mix?.buses) return false;
  mix.setMasterVolume(settings.master / 100);
  for (const [k, names] of Object.entries(BUSES)) for (const n of names) mix.setBusVolume(n, settings[k] / 100);
  return true;
}

export function changeSetting(ctx, key, value) {
  settings[key] = value;
  save();
  if (key === 'quality') {
    ctx.config.setQuality(value);
    ctx.events.emit('ui:quality', { quality: value });
  } else applySettings(ctx);
}

export function resetSettings(ctx) {
  const q = settings.quality;
  Object.assign(settings, SETTING_DEFAULTS, { quality: q });
  save();
  applySettings(ctx);
}
