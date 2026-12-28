/**
 * The rules of one online room. The server keeps health, teams, score and the
 * clock; a player's game only says where it stands and whom it hit, and every
 * hit is checked against what that gun can do before it counts.
 */
import { WEAPON_DEFS } from '../src/weapons/defs.js';

export const ONLINE = {
  tdm: { teams: true, limit: 50, time: 600 },
  ffa: { teams: false, limit: 20, time: 600 },
  gungame: { teams: false, limit: 8, time: 600 },
};
const REGEN_DELAY = 1.35, REGEN_RATE = 58; // as in src/player/tuning.js
const HEAD = 4, RESPAWN = 1.2, PAUSE = 12;
const num = (v, lo, hi, or = 0) => { const n = Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : or; };
const word = (v, len) => (typeof v === 'string' ? v.slice(0, len).replace(/[^\w-]/g, '') : '');

/** Only what other games need to draw a player, each number in range. */
export function cleanState(s) {
  if (!s || typeof s !== 'object') return null;
  return {
    x: num(s.x, -4000, 4000), y: num(s.y, -400, 2000), z: num(s.z, -4000, 4000), yaw: num(s.yaw, -1e4, 1e4), pitch: num(s.pitch, -1.6, 1.6),
    speed: num(s.speed, 0, 40), stance: ['stand', 'crouch', 'prone'].includes(s.stance) ? s.stance : 'stand',
    slide: !!s.slide, air: !!s.air, ads: num(s.ads, 0, 1), reload: !!s.reload, lean: num(s.lean, -1, 1), swim: !!s.swim, dive: !!s.dive,
    weaponId: Object.hasOwn(WEAPON_DEFS, s.weaponId) ? s.weaponId : 'rifle', op: word(s.op, 24), fit: word(s.fit, 24),
  };
}

export class RoomMatch {
  /** @param send (id, message) to one player, @param all (message, exceptId) to the room */
  constructor(mode, send, all, now = () => Date.now() / 1000) {
    this.mode = Object.hasOwn(ONLINE, mode) ? mode : 'tdm';
    this.def = ONLINE[this.mode];
    this.send = send;
    this.all = all;
    this.now = now;
    this.players = new Map();
    this.reset();
  }

  reset() {
    this.phase = 'wait';
    this.left = this.def.time;
    this.score = [0, 0];
    this.last = this.now();
    this.said = 0;
  }

  get live() { return [...this.players.values()]; }

  /** Into the fight: a side, full health. */
  deploy(id, name, m = {}) {
    if (this.phase === 'end') return this.send(id, { type: 'round_over', wait: Math.ceil(this.resume - this.now()) });
    const old = this.players.get(id);
    let team = old?.team;
    if (team === undefined) {
      const n = [0, 0];
      for (const p of this.players.values()) n[p.team]++;
      team = this.def.teams ? (n[1] < n[0] ? 1 : 0) : 0;
    }
    const perks = Array.isArray(m.perks) ? m.perks.slice(0, 3) : [];
    const p = { id, name, team, k: old?.k ?? 0, d: old?.d ?? 0, rung: old?.rung ?? 0, perks, state: old?.state ?? null, budget: {}, stims: 0 };
    this.players.set(id, p);
    this.slot = ((this.slot ?? -1) + 1) % 1000;
    this._live(p, this.slot);
    this.tell();
  }

  leave(id) {
    if (!this.players.delete(id)) return;
    this.all({ type: 'undeployed', id });
    if (this.players.size < 1) this.reset();
    this.tell();
  }

  /** @param slot whose turn it is at the start points, on the way in */
  _live(p, slot) {
    p.hp = 100;
    p.armour = p.perks.includes('plated') ? 50 : 0;
    p.alive = true;
    p.hurtAt = -99;
    p.stims = 0;
    this.all({ type: 'spawned', id: p.id, team: p.team, slot });
  }

  spawn(id) {
    const p = this.players.get(id);
    if (!p || p.alive || this.phase === 'end') return;
    const wait = p.diedAt + RESPAWN - this.now();
    if (wait > 0) p.spawnAt = this.now() + wait;
    else this._live(p);
  }

  state(id, s) {
    const p = this.players.get(id);
    if (p) p.state = s;
  }

  heal(id) {
    const p = this.players.get(id);
    if (p?.alive && p.stims++ < 3) p.hp = 100;
  }

  /** Falls, and your own grenade. */
  self(id, m) {
    const p = this.players.get(id);
    if (p?.alive) this._hurt(p, num(m.amount, 0, 250), null, { w: word(m.kind, 12) || 'fall' });
  }

  hit(id, m) {
    const a = this.players.get(id), t = this.players.get(m?.target);
    if (!a?.alive || !t?.alive || a === t || this.phase === 'end') return;
    if (this.def.teams && a.team === t.team) return;
    const kind = ['gun', 'melee', 'blast'].includes(m.kind) ? m.kind : 'gun';
    const gun = Object.hasOwn(WEAPON_DEFS, m.w) ? WEAPON_DEFS[m.w] : WEAPON_DEFS.rifle;
    if (!a.state || !t.state) return;
    const d = Math.hypot(a.state.x - t.state.x, a.state.y - t.state.y, a.state.z - t.state.z);
    if (d > (kind === 'melee' ? 5 : kind === 'blast' ? 120 : 400)) return;
    const head = kind === 'gun' && !!m.head;
    // parts can add a little to a gun; nothing adds a lot
    const cap = kind === 'melee' ? 135 : kind === 'blast' ? 230 : gun.damage * (head ? HEAD : 1) * 1.25;
    const amount = num(m.amount, 0, cap);
    if (!(amount > 0) || !this._afford(a, kind, gun, head ? amount / HEAD : amount)) return;
    this._hurt(t, amount, a, { w: kind === 'gun' ? gun.id : kind, head });
  }

  /** No more damage a second than the gun can fire. */
  _afford(a, kind, gun, cost) {
    const key = kind === 'gun' ? gun.id : kind;
    const shot = kind === 'melee' ? 135 : kind === 'blast' ? 230 * 6 : gun.damage * 1.25 * (gun.pellets ?? 1);
    const rate = kind === 'melee' ? 135 / 0.7 : kind === 'blast' ? 230 * 3 : (shot * gun.rpm) / 60 * 1.25;
    const t = this.now(), b = a.budget[key] ?? (a.budget[key] = { v: shot * 4, t });
    b.v = Math.min(shot * 4, b.v + (t - b.t) * rate);
    b.t = t;
    if (b.v < cost) return false;
    b.v -= cost;
    return true;
  }

  _hurt(t, amount, by, { w, head = false }) {
    const soak = w === 'fall' ? 0 : Math.min(t.armour, amount);
    t.armour -= soak;
    const was = t.hp;
    t.hp = Math.max(0, t.hp - (amount - soak));
    t.hurtAt = this.now();
    const s = by?.state;
    this.send(t.id, { type: 'hurt', by: by?.id ?? null, amount: +(was - t.hp).toFixed(2), hp: +t.hp.toFixed(2), armour: +t.armour.toFixed(1), from: s ? [s.x, s.y + 1.5, s.z] : null });
    if (t.hp > 0) return;
    t.alive = false;
    t.diedAt = this.now();
    t.spawnAt = null;
    t.d++;
    if (by) {
      by.k++;
      if (by.perks.includes('quick_fix')) by.hp = Math.min(100, by.hp + 35);
      if (this.phase === 'live') {
        if (this.def.teams) this.score[by.team]++;
        else by.rung++;
      }
    }
    this.all({ type: 'died', id: t.id, by: by?.id ?? null, w, head, rung: by?.rung ?? 0 });
    if (this.phase === 'live' && (this.def.teams ? Math.max(...this.score) : by?.rung ?? 0) >= this.def.limit) this.end();
    else this.tell();
  }

  end() {
    this.phase = 'end';
    this.resume = this.now() + PAUSE;
    this.tell();
    this.players.clear();
  }

  tell() {
    this.said = this.now();
    this.all({
      type: 'match', mode: this.mode, phase: this.phase, left: Math.max(0, Math.round(this.left)), score: this.score, limit: this.def.limit,
      players: this.live.map((p) => ({ id: p.id, name: p.name, team: p.team, k: p.k, d: p.d, rung: p.rung, alive: p.alive })),
    });
  }

  tick() {
    const t = this.now(), dt = Math.min(1, t - this.last);
    this.last = t;
    if (this.phase === 'end') {
      if (t >= this.resume) { this.reset(); this.tell(); }
      return;
    }
    for (const p of this.players.values()) {
      if (p.alive && p.hp < 100 && t - p.hurtAt > REGEN_DELAY) p.hp = Math.min(100, p.hp + REGEN_RATE * dt);
      if (!p.alive && p.spawnAt && t >= p.spawnAt) this._live(p);
    }
    if (this.phase === 'wait' && this.players.size >= 2) {
      this.phase = 'live';
      this.left = this.def.time;
      for (const p of this.players.values()) p.k = p.d = p.rung = 0;
      this.tell();
    } else if (this.phase === 'live') {
      this.left -= dt;
      if (this.left <= 0) return this.end();
    }
    if (this.players.size && t - this.said >= 1) this.tell();
  }
}
