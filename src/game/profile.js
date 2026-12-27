/**
 * Persistent player progression, economy, store, inventory, missions, clans,
 * ranks, friends, moderation & cross-save code (persisted to localStorage).
 */

const STORAGE_KEY = 'ow_profile_v1';

export const RANKS = [
  { name: 'PRIVATE', short: 'PVT', xp: 0 },
  { name: 'CORPORAL', short: 'CPL', xp: 400 },
  { name: 'SERGEANT', short: 'SGT', xp: 1000 },
  { name: 'LIEUTENANT', short: 'LT', xp: 2000 },
  { name: 'CAPTAIN', short: 'CPT', xp: 3400 },
  { name: 'MAJOR', short: 'MAJ', xp: 5200 },
  { name: 'COLONEL', short: 'COL', xp: 7500 },
  { name: 'GENERAL', short: 'GEN', xp: 11000 },
];

export const STORE_CATALOG = [
  { id: 'gold_ops', kind: 'skin', name: 'ROYAL GOLD', price: 300, rarity: 'LEGENDARY', desc: '24k brushed gold & bronze upper receiver finish' },
  { id: 'crimson_carbon', kind: 'skin', name: 'CRIMSON CARBON', price: 200, rarity: 'EPIC', desc: 'Matte anodized crimson & carbon rail finish' },
  { id: 'arctic_digital', kind: 'skin', name: 'ARCTIC FROST', price: 150, rarity: 'RARE', desc: 'Sub-zero titanium alloy snow camo finish' },
  { id: 'emerald_viper', kind: 'skin', name: 'EMERALD VIPER', price: 150, rarity: 'RARE', desc: 'Tactical emerald olive oxide coating' },
  { id: 'obsidian_chrome', kind: 'skin', name: 'OBSIDIAN CHROME', price: 250, rarity: 'EPIC', desc: 'Mirror-fluted dark chrome stealth barrel & shroud' },
  { id: 'bp_season1', kind: 'pass', name: 'SEASON 01 BATTLE PASS', price: 450, rarity: 'SEASON', desc: 'Unlocks instant +500 XP boost & premium tier track' },
];

export const DEFAULT_MISSIONS = [
  { id: 'm_kills', title: 'FRONT-LINE ELIMINATIONS', desc: 'Eliminate 5 hostile operators', stat: 'kills', goal: 5, rewardCp: 200, rewardXp: 350, claimed: false },
  { id: 'm_hs', title: 'PRECISION MARKSMAN', desc: 'Land 2 headshots on hostiles', stat: 'headshots', goal: 2, rewardCp: 250, rewardXp: 400, claimed: false },
  { id: 'm_sprint', title: 'RAPID ASSAULT', desc: 'Complete 3 redeployments or captures', stat: 'actions', goal: 3, rewardCp: 150, rewardXp: 250, claimed: false },
  { id: 'm_social', title: 'SQUAD COMMS', desc: 'Send a team ping or join a MP lobby', stat: 'social', goal: 1, rewardCp: 120, rewardXp: 200, claimed: false },
];

const BAD_WORDS = ['noob', 'idiot', 'stupid', 'trash', 'cheat'];

export function createInitialProfile() {
  return {
    callsign: 'SPECTRE-01',
    region: 'NA-EAST',
    platform: 'PC · CROSSPLAY ON',
    linkedAccounts: { steam: 'steam_76561198', psn: false, xbox: false },
    clan: { tag: 'APEX', name: 'APEX VANGUARD', members: 14, perk: '+10% MATCH XP' },
    xp: 250,
    cp: 500,
    mmr: 1240,
    kills: 0,
    deaths: 0,
    headshots: 0,
    captures: 0,
    actions: 0,
    social: 0,
    battlePassOwned: false,
    ownedSkins: ['default'],
    equippedSkin: 'default',
    friends: [
      { id: 'fr_ghost', name: 'GHOST-141', status: 'ONLINE · LOBBY', clan: 'TF141', online: true },
      { id: 'fr_price', name: 'CAPT. PRICE', status: 'IN-GAME · RUST', clan: 'TF141', online: true },
      { id: 'fr_nova', name: 'NOVA-7', status: 'OFFLINE', clan: 'APEX', online: false },
    ],
    blocked: [],
    muted: [],
    profanityFilter: true,
    crossplay: true,
    ageVerified: true,
    parentalLock: false,
    missions: DEFAULT_MISSIONS.map((m) => ({ ...m })),
  };
}

export class ProfileStore {
  constructor() {
    this.data = this._load();
    this._listeners = new Set();
  }

  _load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createInitialProfile();
      const parsed = JSON.parse(raw);
      return { ...createInitialProfile(), ...parsed };
    } catch {
      return createInitialProfile();
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      /* ignore quota errors */
    }
    for (const fn of this._listeners) fn(this.data);
  }

  onChange(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  getRank() {
    let cur = RANKS[0];
    let next = RANKS[1];
    for (let i = 0; i < RANKS.length; i++) {
      if (this.data.xp >= RANKS[i].xp) {
        cur = RANKS[i];
        next = RANKS[i + 1] ?? null;
      }
    }
    const base = cur.xp;
    const span = next ? next.xp - base : 1;
    const pct = next ? Math.min(1, (this.data.xp - base) / span) : 1;
    const bpTier = Math.min(30, 1 + Math.floor(this.data.xp / 350));
    return { cur, next, pct, bpTier };
  }

  addProgress({ kills = 0, headshots = 0, deaths = 0, captures = 0, actions = 0, social = 0, xp = 0, cp = 0 }) {
    const clanMult = this.data.clan?.tag ? 1.1 : 1.0;
    this.data.kills += kills;
    this.data.headshots += headshots;
    this.data.deaths += deaths;
    this.data.captures += captures;
    this.data.actions += actions;
    this.data.social += social;
    this.data.xp += Math.round(xp * clanMult);
    this.data.cp += cp;
    this.data.mmr = Math.max(800, this.data.mmr + kills * 8 + captures * 10 - deaths * 5);
    this.save();
  }

  buyItem(id) {
    const item = STORE_CATALOG.find((x) => x.id === id);
    if (!item || this.data.parentalLock) return { ok: false, reason: this.data.parentalLock ? 'Parental lock enabled' : 'Unknown item' };
    if (item.kind === 'skin' && this.data.ownedSkins.includes(id)) return { ok: false, reason: 'Already owned' };
    if (item.kind === 'pass' && this.data.battlePassOwned) return { ok: false, reason: 'Already unlocked' };
    if (this.data.cp < item.price) return { ok: false, reason: `Need ${item.price} CP` };

    this.data.cp -= item.price;
    if (item.kind === 'skin') {
      this.data.ownedSkins.push(id);
      this.data.equippedSkin = id;
    } else if (item.kind === 'pass') {
      this.data.battlePassOwned = true;
      this.data.xp += 500;
    }
    this.save();
    return { ok: true, item };
  }

  equipSkin(id) {
    if (!this.data.ownedSkins.includes(id)) return false;
    this.data.equippedSkin = id;
    this.save();
    return true;
  }

  claimMission(id) {
    const m = this.data.missions.find((x) => x.id === id);
    if (!m || m.claimed) return false;
    const val = this.data[m.stat] ?? 0;
    if (val < m.goal) return false;
    m.claimed = true;
    this.data.cp += m.rewardCp;
    this.data.xp += m.rewardXp;
    this.save();
    return true;
  }

  setClan(tag, name) {
    const cleanTag = String(tag || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
    const cleanName = String(name || 'CLAN').toUpperCase().slice(0, 22);
    if (!cleanTag) return false;
    this.data.clan = { tag: cleanTag, name: cleanName, members: Math.max(1, this.data.clan?.members ?? 12), perk: '+10% MATCH XP' };
    this.save();
    return true;
  }

  addFriend(name) {
    const n = String(name || '').trim().toUpperCase().slice(0, 18);
    if (!n || this.data.friends.some((f) => f.name === n)) return false;
    this.data.friends.push({ id: `fr_${Date.now()}`, name: n, status: 'ONLINE · LOBBY', clan: 'SQUAD', online: true });
    this.data.social++;
    this.save();
    return true;
  }

  removeFriend(id) {
    this.data.friends = this.data.friends.filter((f) => f.id !== id);
    this.save();
  }

  toggleMute(id) {
    const idx = this.data.muted.indexOf(id);
    if (idx >= 0) this.data.muted.splice(idx, 1);
    else this.data.muted.push(id);
    this.save();
  }

  filterChat(text) {
    if (!this.data.profanityFilter) return text;
    let out = String(text || '');
    for (const w of BAD_WORDS) {
      out = out.replace(new RegExp(`\\b${w}\\b`, 'gi'), '***');
    }
    return out;
  }

  getLeaderboard() {
    const base = [
      { name: 'GHOST-141', clan: 'TF141', mmr: 1840, kills: 142, rank: 'COLONEL' },
      { name: 'CAPT. PRICE', clan: 'TF141', mmr: 1710, kills: 118, rank: 'MAJOR' },
      { name: 'SOAP-MC', clan: 'APEX', mmr: 1580, kills: 94, rank: 'CAPTAIN' },
      { name: 'KRAUSE', clan: 'VEX', mmr: 1390, kills: 67, rank: 'SERGEANT' },
      { name: this.data.callsign, clan: this.data.clan?.tag || '-', mmr: this.data.mmr, kills: this.data.kills, rank: this.getRank().cur.name, self: true },
    ];
    return base.sort((a, b) => b.mmr - a.mmr || b.kills - a.kills);
  }

  exportCode() {
    return btoa(unescape(encodeURIComponent(JSON.stringify(this.data))));
  }

  importCode(code) {
    try {
      const parsed = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
      this.data = { ...createInitialProfile(), ...parsed };
      this.save();
      return true;
    } catch {
      return false;
    }
  }
}
