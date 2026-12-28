/**
 * Full-body states of the player's own body and of other players: which
 * recording plays (ai/motion.js), whether the hands are empty, and how the
 * whole body is tipped for anything done lying down.
 *
 * `pose(P, t)` gets the seconds since the state began.
 */
import { clip, play } from '../ai/motion.js';

const { min } = Math;
/** One recording, start to end and then held at `hold` of it. */
const one = (name, o = {}) => ({
  ...o,
  pose(P, t) {
    const c = clip(name);
    play(P, name, c && !c.loop && o.hold ? min(t, c.dur * o.hold) : t, { arms: !!o.noGun, hip: o.hip ?? 1, travel: !!o.travel });
  },
});

export const SLIDE = one('slide', { skip: 0.2 });
export const AIR = one('air', { hold: 0.95, hip: 0 });
export const LAND = one('land');
export const PRONE = {
  pitch: 1.47, back: 1.0, lift: 0.16,
  pose(P, t, speed = 0) {
    const k = min(1, speed / 0.5);
    P.w = 1 - k; play(P, 'prone', t, { hip: 0 });
    P.w = k; play(P, 'crawl', t * min(1.8, 0.7 + speed * 0.6), { hip: 0 });
    P.w = 1;
  },
};
/** Out of a sprint, flat to the ground. */
export const DOLPHIN = one('dolphin', { pitch: 1.3, back: 0.7, lift: 0.3, hip: 0 });
/** A hard landing, carried over the shoulder. */
export const ROLL = one('roll', { noGun: true, skip: 0.3 });
export const SWIM = one('swim', { noGun: true, pitch: 1.28, back: 0.5, lift: 0.95, hip: 0 });
export const TREAD = one('tread', { noGun: true, hip: 0 });
/** Falling dead. `seed` picks one of the ways down that suit where the shot came from. */
const death = (name) => one(name, { noGun: true, keepGun: true, travel: true });
const DEATHS = { back: ['deathBack', 'deathFall', 'deathSpin'].map(death), fold: [death('deathKnees')] };
export const deathPose = (seed, fromFront = true) => { const set = fromFront ? DEATHS.back : DEATHS.fold; return set[Math.abs(Math.floor(seed)) % set.length]; };
export const FREEFALL = one('freefall', { noGun: true, pitch: 1.25, back: 0.95, lift: 0.9, hip: 0 });
export const DIVE = one('dive', { noGun: true, pitch: 2.35, back: 0.95, lift: 0.9, hip: 0 });
export const CHUTE = one('chute', { noGun: true, hip: 0 });
/** At the wheel, and astride a quad; hips at the height the seat puts them. */
export const DRIVE = one('drive', { noGun: true, hip: 0 });
export const RIDE = one('ride', { noGun: true, hip: 0 });
/** Lobby and end screens. */
export const STANCES = { ready: one('lobby', { hold: 0.2 }), crossed: one('crossed', { noGun: true }), victory: one('victory', { noGun: true }), defeat: one('defeat', { noGun: true }) };

/** `dur` 0 loops until the player moves. */
const emote = (id, name, dur = 0, o = {}) => ({ id, name, dur, ...one(id, { noGun: true, ...o }) });
export const EMOTES = [
  emote('salute', 'SALUTE', 2.6),
  emote('wave', 'WAVE', 3.2),
  emote('clap', 'APPLAUSE', 3.4),
  emote('groove', 'GROOVE'),
  emote('shuffle', 'HIP SWING'),
  emote('pushups', 'PUSH-UPS'),
  emote('flex', 'FLEX', 2.5),
  emote('bow', 'TAKE A BOW', 2.3),
  emote('dance', 'TWO STEP'),
  emote('robot', 'ROBOT'),
  emote('cheer', 'CHEER'),
  emote('sit', 'SIT DOWN', 0, { hold: 1 }),
];
