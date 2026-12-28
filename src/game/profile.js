/** The player's lasting record: rank, CP, what they own, weapon levels, goals, history. Kept in this browser. */
import { PASS, TIERS, TIER_XP, KINDS, BUNDLES } from './catalog.js';
import { CAREER, SETS, careerPay } from './challenges.js';
import { UNLOCKS, levelFor } from '../weapons/attachments.js';
import { choices } from './loadouts.js';

const STORAGE_KEY = 'ow_profile_v1';

export const RANKS = [
  ['PRIVATE', 'PVT', 0], ['CORPORAL', 'CPL', 400], ['SERGEANT', 'SGT', 1000], ['LIEUTENANT', 'LT', 2000], ['CAPTAIN', 'CPT', 3400], ['MAJOR', 'MAJ', 5200], ['COLONEL', 'COL', 7500], ['GENERAL', 'GEN', 11000],
  ['WARDEN', 'WDN', 18000], ['VETERAN', 'VET', 28000], ['VANGUARD', 'VGD', 42000], ['PARAGON', 'PGN', 62000], ['LEGEND', 'LGD', 90000],
].map(([name, short, xp]) => ({ name, short, xp }));

/** Weapon class each gun counts towards. */
const FAMILY = { rifle: 'k_ar', ak: 'k_ar', suppressed: 'k_ar', smg: 'k_smg', shotgun: 'k_shotgun', lmg: 'k_lmg', sniper: 'k_sniper', pistol: 'k_pistol' };
const COUNTS = ['kills', 'heads', 'deaths', 'wins', 'matches', 'zones', 'contracts', 'crates', 'lethal', 'far', ...new Set(Object.values(FAMILY))];
const HISTORY = 20;
const BAD_WORDS = ['noob', 'idiot', 'stupid', 'trash', 'cheat'];
const need = (level) => Math.round(100 * ((level - 1) * 1.5 + (level - 1) ** 2 * 0.5)); // weapon XP to reach a level

const fresh = () => ({
  callsign: 'SPECTRE-01', region: 'NA-EAST', clan: { tag: '' }, xp: 0, cp: 500,
  count: Object.fromEntries(COUNTS.map((k) => [k, 0])),
  guns: {}, finish: {}, modes: {}, history: [], longest: 0, bestKills: 0, playtime: 0,
  owned: { skin: [], fit: [], card: [], emblem: [] }, card: 'yard', emblem: 'chevron',
  goals: { daily: null, weekly: null, career: {} }, profanityFilter: true,
});

/** Saves written before weapon levels existed. */
function upgrade(old) {
  const d = { ...fresh(), ...old };
  if (!old.count) {
    d.count = { ...fresh().count, kills: old.kills ?? 0, heads: old.headshots ?? 0, deaths: old.deaths ?? 0, wins: old.wins ?? 0, zones: old.captures ?? 0 };
    d.owned = { ...fresh().owned, skin: (old.ownedSkins ?? []).filter((s) => KINDS.skin[s]?.from === 'shop') };
    if (old.equippedSkin && old.equippedSkin !== 'default') for (const id of Object.keys(FAMILY)) d.finish[id] = old.equippedSkin;
    if (old.clan?.name === 'APEX VANGUARD') d.clan = { tag: '' }; // a made-up clan everyone was put in
  }
  for (const k of ['kills', 'headshots', 'deaths', 'captures', 'actions', 'social', 'wins', 'mmr', 'friends', 'blocked', 'muted', 'missions', 'ownedSkins', 'equippedSkin', 'battlePassOwned', 'linkedAccounts', 'platform', 'crossplay', 'ageVerified', 'parentalLock']) delete d[k];
  d.count = { ...fresh().count, ...d.count };
  d.owned = { ...fresh().owned, ...d.owned };
  d.goals = { ...fresh().goals, ...d.goals };
  return d;
}

export class ProfileStore {
  constructor() {
    this._listeners = new Set();
    let old = null;
    try { old = JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch { /* unreadable save */ }
    this.data = old && typeof old === 'object' ? upgrade(old) : fresh();
    this.begin();
  }

  save() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data)); } catch { /* private window */ }
    for (const fn of this._listeners) fn(this.data);
  }

  onChange(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  /* ---------------------------------------------------------------- rank -- */

  getRank(xp = this.data.xp) {
    let i = 0;
    while (RANKS[i + 1] && xp >= RANKS[i + 1].xp) i++;
    const cur = RANKS[i], next = RANKS[i + 1] ?? null;
    return { i, cur, next, pct: next ? (xp - cur.xp) / (next.xp - cur.xp) : 1, bpTier: Math.min(TIERS, 1 + Math.floor(xp / TIER_XP)) };
  }

  /* ------------------------------------------------------------- playing -- */

  /** A match starts: remember where everything stood, for the results screen. */
  begin() {
    this.run = { xp: this.data.xp, cp: this.data.cp, at: Date.now(), kills: 0, heads: 0, deaths: 0, levels: {}, ready: new Set(this.ready().map((g) => g.key)) };
  }

  addProgress({ kills = 0, headshots = 0, deaths = 0, captures = 0, wins = 0, contracts = 0, crates = 0, xp = 0, cp = 0 }) {
    const n = this.data.count;
    n.kills += kills; n.heads += headshots; n.deaths += deaths; n.zones += captures; n.wins += wins; n.contracts += contracts; n.crates += crates;
    this.run.kills += kills; this.run.heads += headshots; this.run.deaths += deaths;
    this.data.xp += xp;
    this.data.cp += cp;
    this.save();
  }

  /** One enemy down. `gun` is null for explosives and close-range strikes. Returns the gun's new level, if it gained one. */
  kill({ gun, blast = false, headshot, distance = 0 }) {
    const d = this.data;
    let gained = 0;
    if (gun) {
      const g = (d.guns[gun] ??= { kills: 0, heads: 0, xp: 0 });
      const was = this.gunLevel(gun).level;
      g.kills++;
      if (headshot) g.heads++;
      g.xp += headshot ? 150 : 100;
      const now = this.gunLevel(gun).level;
      if (now > was) gained = this.run.levels[gun] = now;
      d.count[FAMILY[gun]]++;
      if (distance > 40) d.count.far++;
      d.longest = Math.max(d.longest, Math.round(distance));
    } else if (blast) d.count.lethal++;
    this.addProgress({ kills: 1, headshots: headshot ? 1 : 0, xp: headshot ? 175 : 125, cp: headshot ? 90 : 60 });
    return gained;
  }

  /** A match ends. Gives back what it earned, for the results screen. */
  finish({ mode, map, win, title, place = null }) {
    const d = this.data, r = this.run;
    const time = Math.round((Date.now() - r.at) / 1000);
    d.count.matches++;
    d.playtime += time;
    d.bestKills = Math.max(d.bestKills, r.kills);
    const m = (d.modes[mode] ??= { played: 0, wins: 0, kills: 0, deaths: 0, best: 0 });
    m.played++; m.wins += win ? 1 : 0; m.kills += r.kills; m.deaths += r.deaths; m.best = Math.max(m.best, r.kills);
    d.xp += 200;
    const a = this.getRank(r.xp), b = this.getRank();
    const out = {
      xp: d.xp - r.xp, cp: d.cp - r.cp, rank: b, up: b.i > a.i ? b.cur.name : null, tiers: b.bpTier - a.bpTier,
      guns: Object.entries(r.levels), goals: this.ready().filter((g) => !r.ready.has(g.key)).map((g) => g.text),
    };
    d.history.unshift({ mode, map, win, title, place, kills: r.kills, deaths: r.deaths, xp: out.xp, cp: out.cp, time, at: Date.now() });
    d.history.length = Math.min(d.history.length, HISTORY);
    this.save();
    return out;
  }

  /* ---------------------------------------------------------------- guns -- */

  gunLevel(id) {
    const g = this.data.guns[id] ?? { kills: 0, heads: 0, xp: 0 };
    const max = UNLOCKS[id].length + 1;
    let level = 1;
    while (level < max && g.xp >= need(level + 1)) level++;
    return { ...g, level, max, pct: level >= max ? 1 : (g.xp - need(level)) / (need(level + 1) - need(level)), left: level >= max ? 0 : need(level + 1) - g.xp };
  }

  hasPart(id, slot, part) { return this.gunLevel(id).level >= levelFor(id, slot, part); }
  finishOf(id) { const f = this.data.finish[id]; return f && this.owns('skin', f, id) ? f : 'default'; }

  setFinish(id, finish, everywhere = false) {
    for (const g of everywhere ? Object.keys(FAMILY) : [id]) if (this.owns('skin', finish, g)) this.data.finish[g] = finish;
    this.save();
  }

  /* -------------------------------------------------------------- owning -- */

  owns(kind, id, gun = null) {
    const it = KINDS[kind]?.[id];
    if (!it) return false;
    if (it.from === 'free') return true;
    if (it.from === 'pass') return choices.claimed.includes(it.tier);
    if (it.from === 'gun') return !!gun && (this.data.guns[gun]?.kills ?? 0) >= it.kills;
    return this.data.owned[kind].includes(id);
  }

  buy(kind, id) {
    const it = KINDS[kind]?.[id];
    if (it?.from !== 'shop') return { ok: false, reason: 'That is not for sale' };
    if (this.owns(kind, id)) return { ok: false, reason: 'You already own it' };
    if (this.data.cp < it.price) return { ok: false, reason: `You need ${it.price - this.data.cp} more CP` };
    this.data.cp -= it.price;
    this.data.owned[kind].push(id);
    this.save();
    return { ok: true, name: it.name };
  }

  bundlePrice(b) {
    return Math.round((b.items.filter(([k, id]) => !this.owns(k, id)).reduce((n, [k, id]) => n + KINDS[k][id].price, 0) * 0.75) / 10) * 10;
  }

  buyBundle(id) {
    const b = BUNDLES.find((x) => x.id === id);
    const left = b?.items.filter(([k, i]) => !this.owns(k, i)) ?? [];
    if (!left.length) return { ok: false, reason: 'You already own it' };
    const price = this.bundlePrice(b);
    if (this.data.cp < price) return { ok: false, reason: `You need ${price - this.data.cp} more CP` };
    this.data.cp -= price;
    for (const [k, i] of left) this.data.owned[k].push(i);
    this.save();
    return { ok: true, name: b.name };
  }

  /** Take every reward the pass has reached, or just one tier. */
  claimTiers(only = null) {
    const { bpTier } = this.getRank();
    const got = PASS.filter((p) => p.t <= bpTier && (only === null || p.t === only) && !choices.claimed.includes(p.t));
    for (const p of got) { choices.claimed.push(p.t); if (p.cp) this.data.cp += p.cp; }
    if (got.length) { choices.save(); this.save(); }
    return got;
  }

  /* --------------------------------------------------------------- goals -- */

  /** The open daily or weekly set; starts a new one when the date has moved on. */
  goalSet(kind) {
    const key = SETS[kind].now();
    let s = this.data.goals[kind];
    if (s?.key !== key) s = this.data.goals[kind] = { key, base: { ...this.data.count }, done: [] };
    return SETS[kind].pick(key).map((c) => {
      const done = s.done.includes(c.id);
      return { ...c, key: `${kind}:${c.id}`, have: done ? c.goal : Math.min(c.goal, Math.max(0, (this.data.count[c.stat] ?? 0) - (s.base[c.stat] ?? 0))), done };
    });
  }

  career() {
    return CAREER.map((c) => {
      const step = this.data.goals.career[c.id] ?? 0;
      const done = step >= c.goals.length;
      const goal = c.goals[Math.min(step, c.goals.length - 1)];
      return { id: c.id, key: `career:${c.id}`, name: c.name, step, steps: c.goals.length, goal, text: c.text(goal), have: Math.min(goal, this.data.count[c.stat] ?? 0), done, ...careerPay(step) };
    });
  }

  /** Everything finished but not collected. */
  ready() {
    return [...this.goalSet('daily'), ...this.goalSet('weekly'), ...this.career()].filter((g) => !g.done && g.have >= g.goal);
  }

  claimGoal(key) {
    const g = this.ready().find((x) => x.key === key);
    if (!g) return null;
    const [kind, id] = key.split(':');
    if (kind === 'career') this.data.goals.career[id] = g.step + 1;
    else this.data.goals[kind].done.push(id);
    this.data.cp += g.cp;
    this.data.xp += g.xp;
    this.save();
    return g;
  }

  /* ---------------------------------------------------------------- misc -- */

  setClan(tag) {
    this.data.clan = { tag: String(tag || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) };
    this.save();
  }

  filterChat(text) {
    let out = String(text || '');
    if (this.data.profanityFilter) for (const w of BAD_WORDS) out = out.replace(new RegExp(`\\b${w}\\b`, 'gi'), '***');
    return out;
  }

  exportCode() {
    return btoa(unescape(encodeURIComponent(JSON.stringify({ ...this.data, claimed: choices.claimed }))));
  }

  /** Read a backup back in. Only the shapes we know are taken from it. */
  importCode(code) {
    try {
      const { claimed, ...p } = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
      if (typeof p.xp !== 'number' || typeof p.cp !== 'number') return false;
      const base = fresh();
      for (const k of Object.keys(p)) if (k in base && typeof p[k] !== typeof base[k]) return false;
      this.data = upgrade(p);
      choices.claimed = Array.isArray(claimed) ? claimed.filter(Number.isInteger) : [];
      choices.save();
      this.save();
      return true;
    } catch { return false; }
  }
}
